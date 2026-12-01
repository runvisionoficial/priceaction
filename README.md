# PA Analyzer — Price Action M5

Terminal de análise de Price Action para M5. Você envia um print; um modelo multimodal (Claude, via API) lê o gráfico; o servidor calcula a pontuação de confluências de forma determinística e aplica as regras inegociáveis.

## Arquitetura
```
server.js            Express: upload, API, histórico
src/prompt.js        Instruções do Image Analyzer (biblioteca de PA, regras, formato JSON)
src/analyzer.js      Chamada à IA + regras finais (M5, filtros, R/R só com preços reais)
src/scoring.js       Confluence Scoring + Entry Analysis (12 critérios, pesos, anti dupla contagem)
src/history.js       Histórico, resultados (acertou/errou/não executada/em andamento) e estatísticas
public/index.html    Dashboard escuro, overlay em canvas separado
test/                Testes do motor de pontuação
```
A chave da API fica só no servidor (`.env`). O frontend nunca a recebe.

## Instalação
```bash
npm install
cp .env.example .env     # edite e coloque sua ANTHROPIC_API_KEY
npm test                 # opcional
npm start                # http://localhost:3000
```
Requer Node 18+.

## Como funciona a decisão
- A IA classifica cada critério como confirmado / hipótese / ausente. Ela não define a nota.
- A nota (0–100) usa pesos por critério. Candle+rejeição, estrutura+BOS/CHoCH, OB+S/R e FVG+OB não pontuam duas vezes.
- Entrada antecipada ×0,9, atrasada ×0,75, sem contexto limita a 49.
- Resultado vira AGUARDAR se: imagem insuficiente, timeframe ≠ M5, nota abaixo do mínimo, ou confirmações abaixo do mínimo (padrão 3, configurável na tela).
- Preços e R/R só aparecem quando legíveis na imagem; senão, zonas relativas.

## Histórico e aprendizado
Marque cada análise como Acertou / Errou / Não executada / Em andamento. As estatísticas (por faixa de nota, confluência e padrão) são calculadas só sobre operações marcadas Acertou/Errou. O sistema **não** se reajusta sozinho: as estatísticas servem para você decidir ajustar pesos em `src/scoring.js` e filtros na tela.

## Limites
- Coordenadas das marcações são estimadas pela IA sobre a imagem; podem ter imprecisão. Confira visualmente.
- Dados em `data/` (JSON local). Para produção, troque por banco de dados e adicione autenticação.
- Não é recomendação financeira. Nota alta não garante resultado.
