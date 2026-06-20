const express = require('express');
const router = express.Router();
const ollama = require('../ollama');

router.get('/', async (req, res) => {
  try {
    const models = await ollama.listModels();
    res.json({ models });
  } catch (err) {
    res.status(503).json({ error: err.message });
  }
});

router.get('/health', async (req, res) => {
  const ok = await ollama.checkHealth();
  res.json({ ok });
});

router.delete('/:name', async (req, res) => {
  try {
    await ollama.deleteModel(req.params.name);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/show/:name', async (req, res) => {
  try {
    const info = await ollama.showModel(decodeURIComponent(req.params.name));
    res.json(info);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
