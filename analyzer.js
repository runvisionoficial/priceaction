const Anthropic = require('@anthropic-ai/sdk');
const { SYSTEM } = require('./prompt');
const { score, riskReward } = require('./scoring');

let client;
const getClient = () => (client ||= new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY }));

function parseJSON(text) {
  const a = text.indexOf('{'), b = text.lastIndexOf('}');
  if (a < 0 || b < 0) throw new Error('A IA não retornou JSON válido.');
  return JSON.parse(text.slice(a, b + 1));
}

async function analyzeImage(buffer, mediaType, filters, hint = {}) {
  if (!process.env.ANTHROPIC_API_KEY) throw Object.assign(new Error('ANTHROPIC_API_KEY não configurada no servidor (.env).'), { status: 500 });
  const res = await getClient().messages.create({
    model: process.env.PA_MODEL || 'claude-sonnet-5-5',
    max_tokens: 4000, system: SYSTEM,
    messages: [{ role: 'user', content: [
      { type: 'image', source: { type: 'base64', media_type: mediaType, data: buffer.toString('base64') } },
      { type: 'text', text: 'Analise este gráfico M5.' + (hint.asset ? ` Ativo informado pelo usuário: ${hint.asset}.` : '') }] }],
  });
  const ai = parseJSON(res.content.filter(b => b.type === 'text').map(b => b.text).join('\n'));
  return finalize(ai, filters, hint);
}

// Aplica regras inegociáveis no servidor, independentemente do que o modelo sugeriu.
function finalize(ai, filters, hint = {}) {
  if (hint.asset && !ai.asset) ai.asset = hint.asset;
  if (ai.timeframe && !/^(M5|5\s?m|5\s?min)/i.test(String(ai.timeframe))) {
    ai.image_quality = { ...(ai.image_quality || {}), sufficient: false,
      issues: [...(ai.image_quality?.issues || []), `Timeframe detectado (${ai.timeframe}) não é M5.`] };
  }
  const scoring = score(ai, filters);
  const keepPlan = scoring.direction !== 'AGUARDAR';
  const rr = keepPlan ? (ai.targets || []).map(t => riskReward(ai.entry?.price, ai.stop?.price, t.price)) : [];
  ai.overlay = (ai.overlay || []).filter(o => keepPlan || !['entry', 'stop', 'target'].includes(o.type));
  return { ...ai, aiDirection: ai.direction, direction: scoring.direction, scoring, riskReward: rr };
}
module.exports = { analyzeImage, finalize, parseJSON };
