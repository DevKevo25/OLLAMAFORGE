// models.js — Model management view

const Models = (() => {
  let modelList = [];

  const pullInput    = document.getElementById('pull-input');
  const pullBtn      = document.getElementById('pull-btn');
  const pullProgress = document.getElementById('pull-progress-container');
  const pullName     = document.getElementById('pull-model-name');
  const progressBar  = document.getElementById('progress-bar-inner');
  const pullStatus   = document.getElementById('pull-status-text');
  const pullPct      = document.getElementById('pull-pct');
  const modelsGrid   = document.getElementById('models-grid');

  function formatBytes(bytes) {
    if (!bytes) return '—';
    const gb = bytes / 1e9;
    if (gb >= 1) return gb.toFixed(1) + ' GB';
    return (bytes / 1e6).toFixed(0) + ' MB';
  }

  function extractQuant(name) {
    const m = name.match(/:(.+)$/);
    return m ? m[1].toUpperCase() : 'LATEST';
  }

  function renderCard(model) {
    const card = document.createElement('div');
    card.className = 'model-card';
    card.dataset.name = model.name;

    const size = formatBytes(model.size);
    const family = model.details?.family || '—';
    const quant = model.details?.quantization_level || extractQuant(model.name);

    card.innerHTML = `
      <div class="model-card-name">${model.name}</div>
      <div class="model-tags">
        <span class="tag tag-size">${size}</span>
        <span class="tag tag-family">${family}</span>
        <span class="tag tag-quant">${quant}</span>
      </div>
      <div class="model-card-actions">
        <button class="btn-use-model" onclick="Models.useModel('${model.name}')">
          ▶ Use Model
        </button>
        <button class="btn-danger" onclick="Models.confirmDelete('${model.name}')">
          ✕
        </button>
      </div>
    `;

    return card;
  }

  async function load() {
    modelsGrid.innerHTML = `<div class="empty-state"><div class="spinner"></div></div>`;
    try {
      const data = await API.get('/api/models');
      modelList = data.models || [];
      render();
      populateModelSelect();
    } catch (e) {
      modelsGrid.innerHTML = `
        <div class="empty-state">
          <div class="empty-state-icon">⚠</div>
          <div class="empty-state-text text-pink">Cannot reach Ollama</div>
        </div>`;
    }
  }

  function render() {
    modelsGrid.innerHTML = '';
    if (modelList.length === 0) {
      modelsGrid.innerHTML = `
        <div class="empty-state" style="grid-column:1/-1">
          <div class="empty-state-icon">📦</div>
          <div class="empty-state-text">No models installed.<br>Pull one above.</div>
        </div>`;
      return;
    }
    modelList.forEach(m => modelsGrid.appendChild(renderCard(m)));
  }

  function populateModelSelect() {
    const sel = document.getElementById('model-select');
    const current = sel.value;
    sel.innerHTML = '<option value="">— Select Model —</option>';
    modelList.forEach(m => {
      const opt = document.createElement('option');
      opt.value = m.name;
      opt.textContent = m.name;
      sel.appendChild(opt);
    });
    if (current && [...sel.options].find(o => o.value === current)) sel.value = current;
    else if (modelList.length > 0) sel.value = modelList[0].name;
  }

  function useModel(name) {
    document.getElementById('model-select').value = name;
    App.showView('chat');
    App.toast(`Model set: ${name}`, 'success');
  }

  async function confirmDelete(name) {
    App.openModal({
      title: 'DELETE MODEL',
      body: `<p class="text-dim" style="font-size:13px">Delete <strong class="text-pink">${name}</strong>?<br><br>This will remove the model from your system. You can re-download it later.</p>`,
      confirmLabel: 'Delete',
      confirmClass: 'btn-danger',
      onConfirm: async () => {
        try {
          await API.delete(`/api/models/${encodeURIComponent(name)}`);
          modelList = modelList.filter(m => m.name !== name);
          render();
          populateModelSelect();
          App.toast(`Deleted: ${name}`, 'success');
        } catch (e) {
          App.toast(`Delete failed: ${e.message}`, 'error');
        }
      },
    });
  }

  function startPull() {
    const name = pullInput.value.trim();
    if (!name) return;

    pullProgress.style.display = 'block';
    pullName.textContent = name;
    progressBar.style.width = '0%';
    progressBar.className = 'progress-bar-inner indeterminate';
    pullStatus.textContent = 'Initializing...';
    pullPct.textContent = '';
    pullBtn.disabled = true;
    pullInput.disabled = true;

    WS.send('pull_model', { name });
  }

  function init() {
    pullBtn.addEventListener('click', startPull);
    pullInput.addEventListener('keydown', e => e.key === 'Enter' && startPull());

    WS.on('pull_start', ({ name }) => {
      pullProgress.style.display = 'block';
    });

    WS.on('pull_progress', ({ name, status, completed, total }) => {
      pullName.textContent = name;
      pullStatus.textContent = status || 'Downloading...';

      if (total > 0) {
        const pct = Math.round((completed / total) * 100);
        progressBar.className = 'progress-bar-inner';
        progressBar.style.width = pct + '%';
        pullPct.textContent = pct + '%';
      } else {
        progressBar.className = 'progress-bar-inner indeterminate';
        pullPct.textContent = '';
      }
    });

    WS.on('pull_complete', ({ name }) => {
      progressBar.className = 'progress-bar-inner';
      progressBar.style.width = '100%';
      pullStatus.textContent = 'Complete!';
      pullPct.textContent = '100%';

      setTimeout(() => {
        pullProgress.style.display = 'none';
        pullBtn.disabled = false;
        pullInput.disabled = false;
        pullInput.value = '';
      }, 2000);

      load(); // Refresh model list
      App.toast(`Model installed: ${name}`, 'success');
    });

    WS.on('pull_error', ({ name, error }) => {
      pullProgress.style.display = 'none';
      pullBtn.disabled = false;
      pullInput.disabled = false;
      App.toast(`Pull failed: ${error}`, 'error');
    });
  }

  return { init, load, useModel, confirmDelete };
})();
