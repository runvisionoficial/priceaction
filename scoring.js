// Confluence Scoring + Entry Analysis. Determinístico e auditável: a IA de visão só
// reporta o que vê (status por critério); a nota é calculada aqui, não pelo modelo.
const CRITERIA = {
  trend:      { label: 'Alinhamento com a tendência', w: 12 },
  structure:  { label: 'Estrutura de mercado (HH/HL/LH/LL)', w: 8 },
  bos_choch:  { label: 'BOS / CHoCH / MSS', w: 10 },
  sr_zone:    { label: 'Suporte/Resistência ou Oferta/Demanda', w: 12 },
  sweep:      { label: 'Liquidity Sweep / Stop Hunt', w: 10 },
  order_block:{ label: 'Order Block / Breaker', w: 8 },
  fvg:        { label: 'Fair Value Gap / Imbalance', w: 6 },
  candle:     { label: 'Padrão de candlestick', w: 6 },
  pullback:   { label: 'Pullback / Reteste', w: 8 },
  rejection:  { label: 'Confirmação de rejeição', w: 8 },
  volatility: { label: 'Contexto de volatilidade', w: 4 },
  space:      { label: 'Espaço até a próxima zona', w: 8 },
};
const STATUS_VALUE = { confirmed: 1, hypothesis: 0.4, absent: 0 };
const ENTRY_FACTOR = { confirmed: 1, anticipated: 0.9, late: 0.75, none: 0.5 };

function classify(score) {
  if (score >= 90) return 'confluência excepcional';
  if (score >= 80) return 'oportunidade muito boa';
  if (score >= 65) return 'oportunidade boa';
  if (score >= 50) return 'oportunidade moderada';
  return 'oportunidade fraca';
}

function score(analysis, filters = {}) {
  const minScore = Number(filters.minScore ?? 65);
  const minConfirmed = Number(filters.minConfirmed ?? 3);
  const c = analysis.confluences || {};
  const st = k => (STATUS_VALUE[c[k]?.status] !== undefined ? c[k].status : 'absent');

  // Pesos efetivos, com regras anti dupla contagem (mesma informação não pontua duas vezes)
  const eff = Object.fromEntries(Object.keys(CRITERIA).map(k => [k, CRITERIA[k].w]));
  const dedupe = [];
  if (st('candle') !== 'absent' && st('rejection') === 'confirmed') { eff.candle *= 0.5; dedupe.push('candle ≈ rejeição: peso do candle reduzido em 50%'); }
  if (st('bos_choch') === 'confirmed' && st('structure') !== 'absent') { eff.structure *= 0.6; dedupe.push('estrutura ≈ BOS/CHoCH: peso da estrutura reduzido em 40%'); }
  if (st('order_block') !== 'absent' && st('sr_zone') === 'confirmed' && c.order_block?.same_zone_as_sr) { eff.order_block *= 0.5; dedupe.push('Order Block na mesma zona do S/R: peso reduzido em 50%'); }
  if (st('fvg') !== 'absent' && st('order_block') !== 'absent' && c.fvg?.same_zone_as_ob) { eff.fvg *= 0.5; dedupe.push('FVG na mesma zona do OB: peso reduzido em 50%'); }

  const maxPossible = Object.values(eff).reduce((a, b) => a + b, 0);
  let raw = 0;
  const breakdown = Object.keys(CRITERIA).map(k => {
    const s = st(k), pts = eff[k] * STATUS_VALUE[s];
    raw += pts;
    return { key: k, label: CRITERIA[k].label, status: s, weight: +eff[k].toFixed(2), points: +pts.toFixed(2), note: c[k]?.note || '' };
  });
  let total = (raw / maxPossible) * 100;
  const entryType = ENTRY_FACTOR[analysis.entry_type] !== undefined ? analysis.entry_type : 'none';
  total *= ENTRY_FACTOR[entryType];
  if (entryType === 'none') total = Math.min(total, 49);
  total = Math.round(Math.max(0, Math.min(100, total)));

  const confirmed = breakdown.filter(b => b.status === 'confirmed').length;
  const hypotheses = breakdown.filter(b => b.status === 'hypothesis').length;

  const reasons = [];
  const dirAI = analysis.direction;
  if (analysis.image_quality?.sufficient === false) reasons.push('Imagem insuficiente para análise confiável.');
  if (!['COMPRA', 'VENDA'].includes(dirAI)) reasons.push('Sem direção com contexto favorável.');
  if (confirmed < minConfirmed) reasons.push(`Apenas ${confirmed} confluência(s) confirmada(s); o filtro exige ${minConfirmed}.`);
  if (total < minScore) reasons.push(`Pontuação ${total} abaixo do mínimo configurado (${minScore}).`);
  if (entryType === 'none') reasons.push('Sem contexto favorável para entrada.');
  const direction = reasons.length ? 'AGUARDAR' : dirAI;

  return { score: total, band: classify(total), confirmed, hypotheses, entryType, direction, blocked: reasons, dedupe, breakdown, filters: { minScore, minConfirmed } };
}

// Risco/retorno só se entrada, stop e alvo forem numéricos (preços legíveis na imagem)
function riskReward(entry, stop, target) {
  if ([entry, stop, target].some(v => v === null || v === undefined || v === '')) return null;
  const [e, s, t] = [entry, stop, target].map(Number);
  if (![e, s, t].every(Number.isFinite) || e === s) return null;
  return +(Math.abs(t - e) / Math.abs(e - s)).toFixed(2);
}

module.exports = { CRITERIA, score, classify, riskReward };
