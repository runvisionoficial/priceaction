const fs = require('fs'), path = require('path'), crypto = require('crypto');
const DIR = path.join(__dirname, '..', 'data'), UP = path.join(DIR, 'uploads'), FILE = path.join(DIR, 'history.json');
const OUTCOMES = ['acertou', 'errou', 'nao_executada', 'em_andamento'];
fs.mkdirSync(UP, { recursive: true });

const load = () => { try { return JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch { return []; } };
const save = d => { fs.writeFileSync(FILE + '.tmp', JSON.stringify(d, null, 1)); fs.renameSync(FILE + '.tmp', FILE); };

function add(record, buffer, ext) {
  const id = crypto.randomUUID(), image = `${id}.${ext}`;
  fs.writeFileSync(path.join(UP, image), buffer);
  const rec = { id, image, createdAt: new Date().toISOString(), outcome: null, ...record };
  const all = load(); all.unshift(rec); save(all); return rec;
}
const list = () => load();
function setOutcome(id, outcome) {
  if (outcome !== null && !OUTCOMES.includes(outcome)) throw new Error('Resultado inválido');
  const all = load(), r = all.find(x => x.id === id); if (!r) return null;
  r.outcome = outcome; save(all); return r;
}
function remove(id) {
  const all = load(), r = all.find(x => x.id === id); if (!r) return false;
  try { fs.unlinkSync(path.join(UP, r.image)); } catch {}
  save(all.filter(x => x.id !== id)); return true;
}

// Estatísticas: só análises com COMPRA/VENDA e resultado acertou/errou informado pelo usuário.
function stats() {
  const all = load();
  const done = all.filter(r => r.result?.direction !== 'AGUARDAR' && ['acertou', 'errou'].includes(r.outcome));
  const rate = rows => { const w = rows.filter(r => r.outcome === 'acertou').length; return { n: rows.length, wins: w, rate: rows.length ? +(100 * w / rows.length).toFixed(1) : null }; };
  const byConf = {}, byPattern = {}, byBand = {};
  for (const r of done) {
    for (const b of r.result.scoring?.breakdown || []) if (b.status === 'confirmed') (byConf[b.label] ||= []).push(r);
    for (const p of r.result.patterns || []) if (p.status === 'confirmed') (byPattern[p.name] ||= []).push(r);
    (byBand[r.result.scoring?.band || '?'] ||= []).push(r);
  }
  const map = o => Object.entries(o).map(([k, v]) => ({ name: k, ...rate(v) })).sort((a, b) => b.n - a.n);
  return { total: all.length, evaluated: done.length, overall: rate(done), byConfluence: map(byConf), byPattern: map(byPattern), byBand: map(byBand),
    note: done.length < 30 ? 'Amostra pequena (menos de 30 operações avaliadas): ainda não é estatisticamente significativa.' : null };
}
module.exports = { add, list, setOutcome, remove, stats, UP, OUTCOMES };
