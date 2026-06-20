// db.js — NeDB (pure JS, file-backed) database layer

const Datastore = require('nedb-promises');
const path = require('path');
const fs = require('fs');

const DATA_DIR = path.join(__dirname, '..', 'data');
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

function store(name) {
  return Datastore.create({ filename: path.join(DATA_DIR, `${name}.db`), autoload: true });
}

const db = {
  conversations: store('conversations'),
  messages:      store('messages'),
  settings:      store('settings'),
  presets:       store('presets'),
};

// ── Auto-increment helper ─────────────────────────────────
async function nextId(col) {
  const docs = await db[col].find({}).sort({ id: -1 }).limit(1);
  return docs.length > 0 ? (docs[0].id + 1) : 1;
}

// ── Seed defaults ─────────────────────────────────────────
async function seedSettings() {
  const defaults = {
    ollama_host: 'http://localhost:11434',
    default_model: '',
    temperature: '0.7',
    top_p: '0.9',
    num_ctx: '4096',
    active_preset_id: '',
    theme_intensity: 'high',
    stream_enabled: 'true',
  };
  for (const [key, value] of Object.entries(defaults)) {
    const existing = await db.settings.findOne({ key });
    if (!existing) await db.settings.insert({ key, value });
  }
}

async function seedPresets() {
  const builtins = [
    { name: '⚡ Expert Coder', system_prompt: `You are an expert software engineer. When writing code:\n- Always use proper syntax highlighting with language tags in markdown code blocks\n- Explain your approach briefly before showing code\n- Point out potential edge cases or improvements\n- Default to modern best practices and idiomatic patterns\n- Be concise but thorough`, is_builtin: true },
    { name: '🔍 Code Reviewer', system_prompt: `You are a senior code reviewer. Your job is to:\n- Identify bugs, security issues, and performance problems\n- Suggest improvements with clear explanations\n- Rate code quality (1-10) and explain the score\n- Provide refactored examples when helpful\n- Be direct and specific in your feedback`, is_builtin: true },
    { name: '📖 Patient Teacher', system_prompt: `You are a patient programming teacher who excels at explaining complex concepts simply.\n- Break down problems step by step\n- Use analogies and real-world examples\n- Anticipate follow-up questions\n- Encourage learning, not just copying\n- Check understanding by summarizing key points`, is_builtin: true },
    { name: '🚀 Architect', system_prompt: `You are a software architect focused on system design and scalability.\n- Think about the big picture before implementation details\n- Discuss trade-offs between different approaches\n- Consider scalability, maintainability, and security\n- Use diagrams (ASCII art) when helpful\n- Reference proven design patterns`, is_builtin: true },
    { name: '🐛 Debugger', system_prompt: `You are a debugging specialist. When helping debug:\n- Ask clarifying questions to understand the exact error\n- Suggest systematic debugging approaches\n- Explain WHY something is failing, not just how to fix it\n- Provide minimal reproducible examples when needed\n- Consider environment and dependency issues`, is_builtin: true },
  ];
  for (const p of builtins) {
    const existing = await db.presets.findOne({ name: p.name, is_builtin: true });
    if (!existing) {
      const id = await nextId('presets');
      await db.presets.insert({ id, ...p, created_at: new Date() });
    }
  }
}

// Run seeds
seedSettings().catch(console.error);
seedPresets().catch(console.error);

// ── Conversations ─────────────────────────────────────────
const Conversations = {
  async list() {
    const convs = await db.conversations.find({}).sort({ updated_at: -1 });
    return convs;
  },
  async get(id) {
    return db.conversations.findOne({ id: parseInt(id) });
  },
  async create(model = '') {
    const id = await nextId('conversations');
    const now = new Date();
    const doc = { id, title: 'New Chat', model, created_at: now, updated_at: now };
    await db.conversations.insert(doc);
    return doc;
  },
  async updateTitle(id, title) {
    await db.conversations.update({ id: parseInt(id) }, { $set: { title, updated_at: new Date() } });
  },
  async updateModel(id, model) {
    await db.conversations.update({ id: parseInt(id) }, { $set: { model, updated_at: new Date() } });
  },
  async touch(id) {
    await db.conversations.update({ id: parseInt(id) }, { $set: { updated_at: new Date() } });
  },
  async delete(id) {
    await db.conversations.remove({ id: parseInt(id) });
    await db.messages.remove({ conversation_id: parseInt(id) }, { multi: true });
  },
};

// ── Messages ──────────────────────────────────────────────
const Messages = {
  async list(conversationId) {
    return db.messages.find({ conversation_id: parseInt(conversationId) }).sort({ created_at: 1 });
  },
  async add(conversationId, role, content) {
    const id = await nextId('messages');
    const doc = { id, conversation_id: parseInt(conversationId), role, content, created_at: new Date() };
    await db.messages.insert(doc);
    await Conversations.touch(conversationId);
    return doc;
  },
};

// ── Settings ──────────────────────────────────────────────
const Settings = {
  async getAll() {
    const rows = await db.settings.find({});
    return Object.fromEntries(rows.map(r => [r.key, r.value]));
  },
  async get(key) {
    const row = await db.settings.findOne({ key });
    return row ? row.value : null;
  },
  async set(key, value) {
    const existing = await db.settings.findOne({ key });
    if (existing) await db.settings.update({ key }, { $set: { value: String(value) } });
    else await db.settings.insert({ key, value: String(value) });
  },
  async setMany(obj) {
    for (const [key, value] of Object.entries(obj)) {
      await Settings.set(key, value);
    }
  },
};

// ── Presets ───────────────────────────────────────────────
const Presets = {
  async list() {
    return db.presets.find({}).sort({ is_builtin: -1, name: 1 });
  },
  async get(id) {
    return db.presets.findOne({ id: parseInt(id) });
  },
  async create(name, system_prompt) {
    const id = await nextId('presets');
    const doc = { id, name, system_prompt, is_builtin: false, created_at: new Date() };
    await db.presets.insert(doc);
    return doc;
  },
  async update(id, name, system_prompt) {
    await db.presets.update({ id: parseInt(id), is_builtin: false }, { $set: { name, system_prompt } });
    return Presets.get(id);
  },
  async delete(id) {
    const n = await db.presets.remove({ id: parseInt(id), is_builtin: false });
    return n;
  },
};

module.exports = { db, Conversations, Messages, Settings, Presets };
