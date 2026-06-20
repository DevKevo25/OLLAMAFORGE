const express = require('express');
const http = require('http');
const WebSocket = require('ws');
const path = require('path');

const { Settings, Messages, Conversations, Presets } = require('./db');
const ollama = require('./ollama');
const modelsRouter = require('./routes/models');
const conversationsRouter = require('./routes/conversations');
const settingsRouter = require('./routes/settings');

const app = express();
const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

app.use(express.json());
app.use(express.static(path.join(__dirname, '..', 'public')));

app.use('/api/models', modelsRouter);
app.use('/api/conversations', conversationsRouter);
app.use('/api/settings', settingsRouter);

// ─── WebSocket ───────────────────────────────────────────────────────────────

function send(ws, type, payload) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({ type, ...payload }));
  }
}

wss.on('connection', (ws) => {
  console.log('[WS] Client connected');

  ws.on('message', async (raw) => {
    let msg;
    try { msg = JSON.parse(raw); } catch { return; }

    // ── CHAT ─────────────────────────────────────────────────────────────
    if (msg.type === 'chat') {
      const { conversationId, content, model } = msg;
      if (!content?.trim()) return;

      const userMsg = await Messages.add(conversationId, 'user', content);
      send(ws, 'message_saved', { message: userMsg });

      // Auto-title
      const conv = await Conversations.get(conversationId);
      if (conv && conv.title === 'New Chat') {
        const title = content.slice(0, 60).trim() + (content.length > 60 ? '…' : '');
        await Conversations.updateTitle(conversationId, title);
        send(ws, 'conversation_titled', { conversationId, title });
      }

      if (model && conv?.model !== model) {
        await Conversations.updateModel(conversationId, model);
      }

      // Build message history
      const history = await Messages.list(conversationId);
      const ollamaMessages = [];

      const settings = await Settings.getAll();
      if (settings.active_preset_id) {
        const preset = await Presets.get(parseInt(settings.active_preset_id));
        if (preset) ollamaMessages.push({ role: 'system', content: preset.system_prompt });
      }

      for (const m of history) {
        if (m.role === 'system') continue;
        ollamaMessages.push({ role: m.role, content: m.content });
      }

      send(ws, 'stream_start', { conversationId });

      try {
        let fullContent = '';
        await ollama.chatStream(
          ollamaMessages,
          model || settings.default_model,
          { temperature: settings.temperature, top_p: settings.top_p, num_ctx: settings.num_ctx },
          (token) => {
            fullContent += token;
            send(ws, 'stream_token', { token });
          }
        );
        const assistantMsg = await Messages.add(conversationId, 'assistant', fullContent);
        send(ws, 'stream_end', { message: assistantMsg });
      } catch (err) {
        send(ws, 'stream_error', { error: err.message });
      }
    }

    // ── PULL MODEL ───────────────────────────────────────────────────────
    if (msg.type === 'pull_model') {
      const { name } = msg;
      send(ws, 'pull_start', { name });
      try {
        await ollama.pullModel(name, (data) => {
          send(ws, 'pull_progress', {
            name,
            status: data.status,
            completed: data.completed || 0,
            total: data.total || 0,
          });
        });
        send(ws, 'pull_complete', { name });
      } catch (err) {
        send(ws, 'pull_error', { name, error: err.message });
      }
    }

    // ── PING ─────────────────────────────────────────────────────────────
    if (msg.type === 'ping') {
      const ok = await ollama.checkHealth();
      send(ws, 'pong', { ok });
    }
  });

  ws.on('close', () => console.log('[WS] Client disconnected'));
  ws.on('error', (err) => console.error('[WS] Error:', err.message));

  ollama.checkHealth().then(ok => send(ws, 'health', { ok }));
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`\n⚡ OllamaForge → http://localhost:${PORT}\n`);
});
