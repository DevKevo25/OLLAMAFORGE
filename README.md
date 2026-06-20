# ⚡ OllamaForge

A local AI coding environment powered by Ollama. Cyber-themed, fast, and built for developers.

## Features

- **Streaming chat** — tokens print as they arrive, no waiting
- **Code blocks** — syntax highlighted with language tag + one-click copy
- **Model manager** — list, pull (with live progress bar), and delete models
- **Behavior presets** — built-in personas (Expert Coder, Code Reviewer, Debugger, etc.) + custom
- **Persistent conversations** — SQLite-backed chat history with sidebar
- **Settings panel** — temperature, top_p, context length, Ollama host
- **WebSocket** — real-time streaming and pull progress
- **Zero auth** — local only, no accounts, no rate limits

## Requirements

- [Node.js](https://nodejs.org/) v18+
- [Ollama](https://ollama.com/) running locally

## Setup

```bash
# 1. Install dependencies
npm install

# 2. Make sure Ollama is running
ollama serve

# 3. Start OllamaForge
npm start
# or for development with auto-reload:
npm run dev

# 4. Open in browser
open http://localhost:3000
```

## Project Structure

```
ollamaforge/
├── server/
│   ├── index.js          # Express + WebSocket server
│   ├── db.js             # SQLite schema + query helpers
│   ├── ollama.js         # Ollama API wrapper (streaming)
│   └── routes/
│       ├── models.js     # GET/DELETE models
│       ├── conversations.js
│       └── settings.js   # Settings + presets CRUD
├── public/
│   ├── index.html
│   ├── css/style.css     # Cyber gaming aesthetic
│   └── js/
│       ├── ws.js         # WebSocket client (auto-reconnect)
│       ├── chat.js       # Chat + streaming UI
│       ├── models.js     # Model manager UI
│       ├── settings.js   # Settings + presets UI
│       └── app.js        # Bootstrap, router, sidebar
├── data/
│   └── ollamaforge.db    # SQLite (auto-created)
└── package.json
```

## Built-in Behavior Presets

| Preset | Purpose |
|---|---|
| ⚡ Expert Coder | Best practices, concise, idiomatic code |
| 🔍 Code Reviewer | Bugs, security, performance analysis |
| 📖 Patient Teacher | Step-by-step explanations with analogies |
| 🚀 Architect | System design, trade-offs, patterns |
| 🐛 Debugger | Root cause analysis, systematic debugging |

## Tips

- **Shift+Enter** — new line in chat input
- **Click a tip card** on the welcome screen to prefill a prompt
- **Model Manager** — paste any Ollama model name (e.g. `codestral`, `llama3.2:3b`, `deepseek-coder-v2`)
- Settings are auto-applied to all new messages
