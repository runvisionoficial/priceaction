require('dotenv').config();
const express = require('express'), multer = require('multer'), path = require('path');
const history = require('./src/history'), { analyzeImage } = require('./src/analyzer');

const app = express();
const MIME = { 'image/png': 'png', 'image/jpeg': 'jpg' };
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 8 * 1024 * 1024 },
  fileFilter: (_, f, cb) => MIME[f.mimetype] ? cb(null, true) : cb(new Error('Envie PNG, JPG ou JPEG.')) });

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));
app.use('/uploads', express.static(history.UP));

app.get('/api/health', (_, res) => res.json({ ok: true, aiConfigured: !!process.env.ANTHROPIC_API_KEY, model: process.env.PA_MODEL || 'claude-sonnet-5-5' }));

app.post('/api/analyze', upload.single('image'), async (req, res, next) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'Nenhuma imagem enviada.' });
    const filters = { minScore: +req.body.minScore || 65, minConfirmed: +req.body.minConfirmed || 3 };
    const asset = (req.body.asset || '').trim().slice(0, 30) || null;
    const result = await analyzeImage(req.file.buffer, req.file.mimetype, filters, { asset });
    const rec = history.add({ asset: result.asset || asset, timeframe: result.timeframe || 'M5', result }, req.file.buffer, MIME[req.file.mimetype]);
    res.json(rec);
  } catch (e) { next(e); }
});

app.get('/api/history', (_, res) => res.json(history.list()));
app.get('/api/stats', (_, res) => res.json(history.stats()));
app.patch('/api/history/:id', (req, res, next) => {
  try { const r = history.setOutcome(req.params.id, req.body.outcome ?? null); r ? res.json(r) : res.status(404).json({ error: 'Não encontrado' }); }
  catch (e) { e.status = 400; next(e); }
});
app.delete('/api/history/:id', (req, res) => history.remove(req.params.id) ? res.json({ ok: true }) : res.status(404).json({ error: 'Não encontrado' }));

app.use((e, _req, res, _next) => {
  const status = e.status || (e.name === 'MulterError' ? 400 : 500);
  console.error('[erro]', e.message);
  res.status(status).json({ error: e.message || 'Erro interno' });
});

const port = process.env.PORT || 3000;
if (require.main === module) app.listen(port, () => console.log(`PA Analyzer em http://localhost:${port}`));
module.exports = app;
