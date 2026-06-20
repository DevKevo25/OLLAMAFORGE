const express = require('express');
const router = express.Router();
const { Conversations, Messages } = require('../db');

router.get('/', async (req, res) => {
  try { res.json(await Conversations.list()); }
  catch (e) { res.status(500).json({ error: e.message }); }
});

router.post('/', async (req, res) => {
  try { res.json(await Conversations.create(req.body.model || '')); }
  catch (e) { res.status(500).json({ error: e.message }); }
});

router.get('/:id/messages', async (req, res) => {
  try { res.json(await Messages.list(parseInt(req.params.id))); }
  catch (e) { res.status(500).json({ error: e.message }); }
});

router.patch('/:id', async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const { title, model } = req.body;
    if (title) await Conversations.updateTitle(id, title);
    if (model) await Conversations.updateModel(id, model);
    res.json(await Conversations.get(id));
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.delete('/:id', async (req, res) => {
  try { await Conversations.delete(parseInt(req.params.id)); res.json({ success: true }); }
  catch (e) { res.status(500).json({ error: e.message }); }
});

module.exports = router;
