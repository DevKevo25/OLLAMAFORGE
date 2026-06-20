// settings.js — Settings and presets view

const SettingsUI = (() => {
  let presets = [];
  let activePresetId = null;
  let settings = {};

  const $ = id => document.getElementById(id);

  function bindRange(inputId, displayId) {
    const input = $(inputId);
    const display = $(displayId);
    if (!input || !display) return;
    input.addEventListener('input', () => { display.textContent = input.value; });
  }

  async function load() {
    try {
      settings = await API.get('/api/settings');
      presets  = await API.get('/api/settings/presets');
      applyToUI();
    } catch (e) {
      App.toast('Failed to load settings', 'error');
    }
  }

  function applyToUI() {
    // Connection
    const hostEl = $('setting-ollama-host');
    if (hostEl) hostEl.value = settings.ollama_host || 'http://localhost:11434';

    // Model params
    const temp = $('setting-temperature');
    const tempVal = $('setting-temperature-val');
    if (temp) { temp.value = settings.temperature || 0.7; if (tempVal) tempVal.textContent = temp.value; }

    const topp = $('setting-top-p');
    const toppVal = $('setting-top-p-val');
    if (topp) { topp.value = settings.top_p || 0.9; if (toppVal) toppVal.textContent = topp.value; }

    const ctx = $('setting-num-ctx');
    const ctxVal = $('setting-num-ctx-val');
    if (ctx) { ctx.value = settings.num_ctx || 4096; if (ctxVal) ctxVal.textContent = ctx.value; }

    // Active preset
    activePresetId = settings.active_preset_id ? parseInt(settings.active_preset_id) : null;
    renderPresets();
  }

  function renderPresets() {
    const container = $('presets-container');
    if (!container) return;
    container.innerHTML = '';

    // "None" card
    const noneCard = document.createElement('div');
    noneCard.className = 'preset-card preset-none' + (activePresetId === null ? ' active' : '');
    noneCard.innerHTML = `
      <div class="preset-card-name">🚫 No Preset</div>
      <div class="preset-card-preview">Use raw model defaults, no system prompt.</div>
    `;
    noneCard.addEventListener('click', () => selectPreset(null));
    container.appendChild(noneCard);

    presets.forEach(p => {
      const card = document.createElement('div');
      card.className = 'preset-card' + (p.id === activePresetId ? ' active' : '');
      card.dataset.id = p.id;

      card.innerHTML = `
        <div class="preset-card-name">${p.name}</div>
        <div class="preset-card-preview">${p.system_prompt.slice(0, 100)}...</div>
        ${!p.is_builtin ? `<button class="preset-delete-btn" title="Delete">✕</button>` : ''}
      `;

      card.addEventListener('click', (e) => {
        if (e.target.classList.contains('preset-delete-btn')) return;
        selectPreset(p.id);
      });

      const delBtn = card.querySelector('.preset-delete-btn');
      if (delBtn) {
        delBtn.addEventListener('click', () => deletePreset(p.id, p.name));
      }

      container.appendChild(card);
    });
  }

  function selectPreset(id) {
    activePresetId = id;
    document.querySelectorAll('.preset-card').forEach(c => c.classList.remove('active'));
    if (id === null) {
      document.querySelector('.preset-card.preset-none')?.classList.add('active');
    } else {
      document.querySelector(`.preset-card[data-id="${id}"]`)?.classList.add('active');
    }
  }

  async function deletePreset(id, name) {
    App.openModal({
      title: 'DELETE PRESET',
      body: `<p class="text-dim" style="font-size:13px">Delete preset <strong class="text-pink">${name}</strong>?</p>`,
      confirmLabel: 'Delete',
      confirmClass: 'btn-danger',
      onConfirm: async () => {
        try {
          await API.delete(`/api/settings/presets/${id}`);
          presets = presets.filter(p => p.id !== id);
          if (activePresetId === id) activePresetId = null;
          renderPresets();
          App.toast('Preset deleted', 'success');
        } catch {
          App.toast('Cannot delete built-in preset', 'error');
        }
      },
    });
  }

  function openNewPresetModal() {
    App.openModal({
      title: 'NEW PRESET',
      body: `
        <div class="setting-row" style="flex-direction:column;align-items:flex-start;gap:6px">
          <label class="setting-label">Preset Name</label>
          <input id="new-preset-name" class="cyber-input-full" placeholder="e.g. 🤖 My Assistant" />
        </div>
        <div class="setting-row" style="flex-direction:column;align-items:flex-start;gap:6px;margin-top:12px">
          <label class="setting-label">System Prompt</label>
          <textarea id="new-preset-prompt" class="modal-textarea" placeholder="You are a helpful assistant that..."></textarea>
        </div>
      `,
      confirmLabel: 'Create',
      confirmClass: 'btn-primary',
      onConfirm: async () => {
        const name   = document.getElementById('new-preset-name')?.value.trim();
        const prompt = document.getElementById('new-preset-prompt')?.value.trim();
        if (!name || !prompt) { App.toast('Name and prompt required', 'error'); return false; }
        try {
          const p = await API.post('/api/settings/presets', { name, system_prompt: prompt });
          presets.push(p);
          renderPresets();
          App.toast('Preset created', 'success');
        } catch {
          App.toast('Failed to create preset', 'error');
        }
      },
    });
  }

  async function save() {
    const updates = {
      active_preset_id: activePresetId !== null ? String(activePresetId) : '',
    };

    const hostEl = $('setting-ollama-host');
    if (hostEl) updates.ollama_host = hostEl.value.trim();

    const temp = $('setting-temperature');
    if (temp) updates.temperature = temp.value;

    const topp = $('setting-top-p');
    if (topp) updates.top_p = topp.value;

    const ctx = $('setting-num-ctx');
    if (ctx) updates.num_ctx = ctx.value;

    try {
      await API.patch('/api/settings', updates);
      App.toast('Settings saved', 'success');
    } catch {
      App.toast('Failed to save settings', 'error');
    }
  }

  function init() {
    bindRange('setting-temperature', 'setting-temperature-val');
    bindRange('setting-top-p', 'setting-top-p-val');
    bindRange('setting-num-ctx', 'setting-num-ctx-val');

    $('save-settings-btn')?.addEventListener('click', save);
    $('new-preset-btn')?.addEventListener('click', openNewPresetModal);
  }

  return { init, load };
})();
