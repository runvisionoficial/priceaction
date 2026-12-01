const test = require('node:test'), assert = require('node:assert');
const { score, riskReward } = require('../src/scoring');
const { finalize } = require('../src/analyzer');
const all = s => Object.fromEntries(['trend','structure','bos_choch','sr_zone','sweep','order_block','fvg','candle','pullback','rejection','volatility','space'].map(k => [k, { status: s }]));

test('tudo confirmado => nota alta e dedupe ativo', () => {
  const r = score({ direction: 'COMPRA', entry_type: 'confirmed', confluences: all('confirmed') });
  assert.ok(r.score >= 90 && r.direction === 'COMPRA' && r.dedupe.length >= 1);
});
test('uma única confluência nunca gera entrada', () => {
  const c = all('absent'); c.sr_zone = { status: 'confirmed' };
  assert.strictEqual(score({ direction: 'COMPRA', entry_type: 'confirmed', confluences: c }).direction, 'AGUARDAR');
});
test('imagem insuficiente bloqueia', () => {
  const r = score({ direction: 'VENDA', entry_type: 'confirmed', confluences: all('confirmed'), image_quality: { sufficient: false } });
  assert.strictEqual(r.direction, 'AGUARDAR');
});
test('entrada tardia reduz nota; sem contexto limita a 49', () => {
  const f = t => score({ direction: 'COMPRA', entry_type: t, confluences: all('confirmed') }).score;
  assert.ok(f('confirmed') > f('late') && f('none') <= 49);
});
test('R/R só com preços numéricos', () => {
  assert.strictEqual(riskReward(100, 99, 103), 3); assert.strictEqual(riskReward(null, 99, 103), null);
});
test('timeframe diferente de M5 bloqueia', () => {
  assert.strictEqual(finalize({ timeframe: 'M1', direction: 'COMPRA', entry_type: 'confirmed', confluences: all('confirmed') }, {}).direction, 'AGUARDAR');
});
