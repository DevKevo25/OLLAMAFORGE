// app.js — App bootstrap, router, sidebar, utilities

// ── API helpers ────────────────────────────────────────────────────────────
const API = {
  async get(url) {
    const r = await fetch(url);
    if (!r.ok) throw new Error(await r.text());
    return r.json();
  },
  async post(url, body) {
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (!r.ok) throw new Error(await r.text());
    return r.json();
  },
  async patch(url, body) {
    const r = await fetch(url, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (!r.ok) throw new Error(await r.text());
    return r.json();
  },
  async delete(url) {
    const r = await fetch(url, { method: 'DELETE' });
    if (!r.ok) throw new Error(await r.text());
    return r.json();
  },
};

// ── Sidebar ────────────────────────────────────────────────────────────────
const Sidebar = (() => {
  const convList = document.getElementById('conv-list');
  let conversations = [];
  let activeId = null;

  async function load() {
    try {
      conversations = await API.get('/api/conversations');
      render();
    } catch {}
  }

  function render() {
    convList.innerHTML = '';
    if (conversations.length === 0) {
      convList.innerHTML = `<div style="padding:16px 14px;font-size:11px;color:var(--text-dim);letter-spacing:0.5px">No conversations yet</div>`;
      return;
    }
    conversations.forEach(c => convList.appendChild(createItem(c)));
  }

  function createItem(conv) {
    const div = document.createElement('div');
    div.className = 'conv-item' + (conv.id === activeId ? ' active' : '');
    div.dataset.id = conv.id;
    div.innerHTML = `
      <span class="conv-icon">💬</span>
      <span class="conv-title" title="${escHtml(conv.title)}">${escHtml(conv.title)}</span>
      <div class="conv-actions">
        <button class="conv-action-btn rename-btn" title="Rename">✎</button>
        <button class="conv-action-btn delete-btn" title="Delete">✕</button>
      </div>
    `;

    div.addEventListener('click', (e) => {
      if (e.target.classList.contains('rename-btn')) { renameConv(conv); return; }
      if (e.target.classList.contains('delete-btn')) { deleteConv(conv); return; }
      setActive(conv.id);
      Chat.loadConversation(conv.id);
      App.showView('chat');
    });

    return div;
  }

  function addConversation(conv) {
    conversations.unshift(conv);
    render();
  }

  function setActive(id) {
    activeId = id;
    document.querySelectorAll('.conv-item').forEach(el => {
      el.classList.toggle('active', parseInt(el.dataset.id) === id);
    });
  }

  function clearActive() {
    activeId = null;
    document.querySelectorAll('.conv-item').forEach(el => el.classList.remove('active'));
  }

  function updateTitle(id, title) {
    const idx = conversations.findIndex(c => c.id === id);
    if (idx !== -1) conversations[idx].title = title;
    const el = convList.querySelector(`[data-id="${id}"] .conv-title`);
    if (el) { el.textContent = title; el.title = title; }
  }

  async function renameConv(conv) {
    App.openModal({
      title: 'RENAME CHAT',
      body: `<input id="rename-input" class="cyber-input-full" value="${escHtml(conv.title)}" style="margin-top:8px" />`,
      confirmLabel: 'Rename',
      confirmClass: 'btn-primary',
      onConfirm: async () => {
        const val = document.getElementById('rename-input')?.value.trim();
        if (!val) return false;
        await API.patch(`/api/conversations/${conv.id}`, { title: val });
        updateTitle(conv.id, val);
        App.toast('Renamed', 'success');
      },
    });
    setTimeout(() => {
      const el = document.getElementById('rename-input');
      if (el) { el.focus(); el.select(); }
    }, 100);
  }

  async function deleteConv(conv) {
    App.openModal({
      title: 'DELETE CHAT',
      body: `<p class="text-dim" style="font-size:13px">Delete <strong class="text-pink">"${escHtml(conv.title)}"</strong>? This cannot be undone.</p>`,
      confirmLabel: 'Delete',
      confirmClass: 'btn-danger',
      onConfirm: async () => {
        await API.delete(`/api/conversations/${conv.id}`);
        conversations = conversations.filter(c => c.id !== conv.id);
        render();
        if (activeId === conv.id) { Chat.newChat(); }
        App.toast('Conversation deleted', 'success');
      },
    });
  }

  function escHtml(s) {
    return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  }

  return { load, render, addConversation, setActive, clearActive, updateTitle };
})();

// ── App ────────────────────────────────────────────────────────────────────
const App = (() => {
  let currentView = 'chat';
  let modalCallback = null;

  function showView(name) {
    currentView = name;
    document.querySelectorAll('.view').forEach(v => {
      v.classList.toggle('active', v.id === `${name}-view` || v.id === name);
    });

    // Update sidebar bottom buttons
    document.querySelectorAll('.sidebar-btn[data-view]').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.view === name);
    });

    if (name === 'models') Models.load();
    if (name === 'settings') SettingsUI.load();
  }

  function toast(msg, type = 'info') {
    const container = document.getElementById('toast-container');
    const icons = { success: '✓', error: '⚠', info: 'ℹ' };

    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.innerHTML = `<span class="toast-icon">${icons[type] || 'ℹ'}</span><span>${msg}</span>`;
    container.appendChild(el);

    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.3s';
      setTimeout(() => el.remove(), 300);
    }, 3500);
  }

  function openModal({ title, body, confirmLabel, confirmClass, onConfirm }) {
    const overlay = document.getElementById('modal-overlay');
    document.getElementById('modal-title').textContent = title;
    document.getElementById('modal-body').innerHTML = body;

    const confirmBtn = document.getElementById('modal-confirm');
    confirmBtn.textContent = confirmLabel || 'Confirm';
    confirmBtn.className = confirmClass || 'btn-primary';

    modalCallback = onConfirm;
    overlay.classList.add('open');
  }

  function closeModal() {
    document.getElementById('modal-overlay').classList.remove('open');
    modalCallback = null;
  }

  async function init() {
    // marked config
    marked.setOptions({
      breaks: true,
      gfm: true,
    });

    // Setup WS status indicator
    const dot = document.getElementById('status-dot');
    WS.on('_connected',    () => { WS.send('ping'); });
    WS.on('_disconnected', () => { dot.className = 'offline'; dot.title = 'Disconnected'; });
    WS.on('health', ({ ok }) => {
      dot.className = ok ? 'online' : 'offline';
      dot.title = ok ? 'Ollama online' : 'Ollama offline';
    });
    WS.on('pong', ({ ok }) => {
      dot.className = ok ? 'online' : 'offline';
      dot.title = ok ? 'Ollama online' : 'Ollama offline';
    });

    // New chat button
    document.getElementById('btn-new-chat')?.addEventListener('click', () => {
      Chat.newChat();
      showView('chat');
    });

    // Sidebar bottom nav
    document.querySelectorAll('.sidebar-btn[data-view]').forEach(btn => {
      btn.addEventListener('click', () => showView(btn.dataset.view));
    });

    // Modal
    document.getElementById('modal-cancel')?.addEventListener('click', closeModal);
    document.getElementById('modal-confirm')?.addEventListener('click', async () => {
      if (modalCallback) {
        const result = await modalCallback();
        if (result !== false) closeModal();
      }
    });
    document.getElementById('modal-overlay')?.addEventListener('click', (e) => {
      if (e.target === e.currentTarget) closeModal();
    });

    // Init modules
    Chat.init();
    Models.init();
    SettingsUI.init();
    await Sidebar.load();

    // Show chat view by default
    showView('chat');

    // Periodic health check
    setInterval(() => WS.send('ping'), 30000);
  }

  return { init, showView, toast, openModal, closeModal };
})();

document.addEventListener('DOMContentLoaded', () => App.init());
