const express = require('express');
const router = express.Router();
const { Settings, Presets } = require('../db');

router.get('/', async (req, res) => {
  try { res.json(await Settings.getAll()); }
  catch (e) { res.status(500).json({ error: e.message }); }
});

router.patch('/', async (req, res) => {
  try {
    const allowed = ['ollama_host','default_model','temperature','top_p','num_ctx','active_preset_id','theme_intensity','stream_enabled'];
    const updates = {};
    for (const key of allowed) if (req.body[key] !== undefined) updates[key] = req.body[key];
    await Settings.setMany(updates);
    res.json(await Settings.getAll());
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.get('/presets', async (req, res) => {
  try { res.json(await Presets.list()); }
  catch (e) { res.status(500).json({ error: e.message }); }
});

router.post('/presets', async (req, res) => {
  try {
    const { name, system_prompt } = req.body;
    if (!name || !system_prompt) return res.status(400).json({ error: 'name and system_prompt required' });
    res.json(await Presets.create(name, system_prompt));
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.patch('/presets/:id', async (req, res) => {
  try {
    const { name, system_prompt } = req.body;
    res.json(await Presets.update(parseInt(req.params.id), name, system_prompt));
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.delete('/presets/:id', async (req, res) => {
  try {
    const n = await Presets.delete(parseInt(req.params.id));
    if (!n) return res.status(403).json({ error: 'Cannot delete built-in preset' });
    res.json({ success: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

module.exports = router;
