// chat.js — Chat view logic

const Chat = (() => {
  let currentConvId = null;
  let isStreaming = false;
  let streamBuffer = '';
  let streamEl = null;
  let streamRawEl = null;
  let currentModel = '';

  const $ = id => document.getElementById(id);

  // ── DOM refs ──────────────────────────────────────────────
  const messagesEl   = $('chat-messages');
  const welcomeEl    = $('welcome');
  const inputEl      = $('chat-input');
  const sendBtn      = $('send-btn');
  const stopBtn      = $('stop-btn');
  const modelSelect  = $('model-select');
  const headerTitle  = $('header-title');

  // ── Markdown + code rendering ─────────────────────────────

  function renderMarkdown(text) {
    // Use marked with highlight.js
    return marked.parse(text, {
      highlight: (code, lang) => {
        if (lang && hljs.getLanguage(lang)) {
          return hljs.highlight(code, { language: lang }).value;
        }
        return hljs.highlightAuto(code).value;
      },
      gfm: true,
      breaks: true,
    });
  }

  function wrapCodeBlocks(html) {
    // Replace <pre><code class="language-X"> with our custom wrapper
    const div = document.createElement('div');
    div.innerHTML = html;

    div.querySelectorAll('pre').forEach(pre => {
      const code = pre.querySelector('code');
      if (!code) return;

      const langClass = [...code.classList].find(c => c.startsWith('language-'));
      const lang = langClass ? langClass.replace('language-', '') : 'code';

      const wrapper = document.createElement('div');
      wrapper.className = 'code-block-wrapper';

      const header = document.createElement('div');
      header.className = 'code-block-header';
      header.innerHTML = `
        <span class="code-block-lang">${lang}</span>
        <button class="copy-btn" onclick="Chat.copyCode(this)">
          <span>⎘</span> Copy
        </button>
      `;

      wrapper.appendChild(header);
      pre.parentNode.insertBefore(wrapper, pre);
      wrapper.appendChild(pre);
    });

    return div.innerHTML;
  }

  // ── Message rendering ─────────────────────────────────────

  function createMessageEl(role, model) {
    const div = document.createElement('div');
    div.className = `message ${role}`;

    const avatar = role === 'user' ? 'YOU' : 'AI';
    const metaRight = role === 'assistant' && model
      ? `<span class="message-model-tag">${model}</span>` : '';

    div.innerHTML = `
      <div class="message-inner">
        <div class="message-avatar">${avatar}</div>
        <div class="message-body">
          <div class="message-meta">
            <span>${role === 'user' ? 'USER' : 'ASSISTANT'}</span>
            ${metaRight}
          </div>
          <div class="message-content"></div>
        </div>
      </div>
    `;
    return div;
  }

  function appendMessage(role, content, model = '') {
    hideWelcome();
    const el = createMessageEl(role, model);
    const contentEl = el.querySelector('.message-content');
    const rendered = wrapCodeBlocks(renderMarkdown(content));
    contentEl.innerHTML = rendered;
    messagesEl.appendChild(el);
    scrollToBottom();
    return el;
  }

  function hideWelcome() {
    if (welcomeEl) welcomeEl.style.display = 'none';
  }

  function showWelcome() {
    if (welcomeEl) welcomeEl.style.display = '';
    messagesEl.querySelectorAll('.message').forEach(el => el.remove());
  }

  function scrollToBottom() {
    messagesEl.scrollTop = messagesEl.scrollHeight;
  }

  // ── Streaming ─────────────────────────────────────────────

  function startStream(model) {
    hideWelcome();
    streamBuffer = '';
    const el = createMessageEl('assistant', model);
    streamRawEl = el.querySelector('.message-content');
    streamRawEl.innerHTML = '<span class="typing-cursor"></span>';
    messagesEl.appendChild(el);
    streamEl = el;
    scrollToBottom();

    isStreaming = true;
    sendBtn.style.display = 'none';
    stopBtn.style.display = '';
    inputEl.disabled = true;
  }

  function appendToken(token) {
    streamBuffer += token;

    // Render progressively but throttle to avoid constant reflow
    if (!streamRawEl) return;

    // Simple approach: update inner HTML periodically
    const rendered = wrapCodeBlocks(renderMarkdown(streamBuffer));
    streamRawEl.innerHTML = rendered + '<span class="typing-cursor"></span>';

    // Re-highlight new code blocks
    streamRawEl.querySelectorAll('pre code:not(.hljs)').forEach(block => {
      hljs.highlightElement(block);
    });

    scrollToBottom();
  }

  function endStream(savedMessage) {
    if (streamRawEl) {
      const rendered = wrapCodeBlocks(renderMarkdown(streamBuffer));
      streamRawEl.innerHTML = rendered;
      streamRawEl.querySelectorAll('pre code:not(.hljs)').forEach(block => {
        hljs.highlightElement(block);
      });
    }
    streamBuffer = '';
    streamEl = null;
    streamRawEl = null;
    isStreaming = false;

    sendBtn.style.display = '';
    stopBtn.style.display = 'none';
    inputEl.disabled = false;
    inputEl.focus();
    scrollToBottom();
  }

  function streamError(msg) {
    if (streamRawEl) {
      streamRawEl.innerHTML = `<span class="text-pink">⚠ Error: ${msg}</span>`;
    }
    endStream(null);
    App.toast(msg, 'error');
  }

  // ── Send message ──────────────────────────────────────────

  async function send() {
    const content = inputEl.value.trim();
    if (!content || isStreaming) return;

    // Create conversation if none selected
    if (!currentConvId) {
      const conv = await API.post('/api/conversations', { model: modelSelect.value });
      currentConvId = conv.id;
      currentModel = modelSelect.value;
      Sidebar.addConversation(conv);
      Sidebar.setActive(conv.id);
    }

    inputEl.value = '';
    autoResize();

    currentModel = modelSelect.value;
    appendMessage('user', content);
    startStream(currentModel);

    WS.send('chat', {
      conversationId: currentConvId,
      content,
      model: currentModel,
    });
  }

  // ── Load conversation ─────────────────────────────────────

  async function loadConversation(id) {
    currentConvId = id;
    messagesEl.querySelectorAll('.message').forEach(el => el.remove());

    const messages = await API.get(`/api/conversations/${id}/messages`);
    const conv = await API.get(`/api/conversations`).then(list => list.find(c => c.id === id));

    if (conv) {
      headerTitle.textContent = conv.title || 'Chat';
      if (conv.model && modelSelect.value !== conv.model) {
        // Try to set model selector
        const opt = [...modelSelect.options].find(o => o.value === conv.model);
        if (opt) modelSelect.value = conv.model;
      }
    }

    if (messages.length === 0) {
      showWelcome();
      return;
    }

    hideWelcome();
    messages.forEach(m => {
      if (m.role === 'system') return;
      appendMessage(m.role, m.content, m.role === 'assistant' ? conv?.model : '');
    });

    scrollToBottom();
  }

  function newChat() {
    currentConvId = null;
    isStreaming = false;
    streamBuffer = '';
    streamEl = null;
    streamRawEl = null;
    headerTitle.textContent = 'New Chat';
    showWelcome();
    inputEl.value = '';
    inputEl.focus();
    Sidebar.clearActive();
  }

  // ── Input auto-resize ─────────────────────────────────────

  function autoResize() {
    inputEl.style.height = 'auto';
    inputEl.style.height = Math.min(inputEl.scrollHeight, 200) + 'px';
  }

  // ── Copy code ─────────────────────────────────────────────

  function copyCode(btn) {
    const code = btn.closest('.code-block-wrapper').querySelector('code');
    if (!code) return;
    navigator.clipboard.writeText(code.innerText).then(() => {
      btn.innerHTML = '<span>✓</span> Copied';
      btn.classList.add('copied');
      setTimeout(() => {
        btn.innerHTML = '<span>⎘</span> Copy';
        btn.classList.remove('copied');
      }, 2000);
    });
  }

  // ── Init ──────────────────────────────────────────────────

  function init() {
    // Input events
    inputEl.addEventListener('input', autoResize);
    inputEl.addEventListener('keydown', e => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        send();
      }
    });

    sendBtn.addEventListener('click', send);
    stopBtn.addEventListener('click', () => {
      // Note: Ollama doesn't support mid-stream cancel easily;
      // we just visually end and warn
      endStream(null);
      App.toast('Stream stopped (response may be incomplete)', 'info');
    });

    // Quick prompts from welcome cards
    document.querySelectorAll('.tip-card').forEach(card => {
      card.addEventListener('click', () => {
        const prompt = card.dataset.prompt;
        if (prompt) {
          inputEl.value = prompt;
          autoResize();
          inputEl.focus();
        }
      });
    });

    // WS events
    WS.on('stream_start', () => {});
    WS.on('stream_token', ({ token }) => appendToken(token));
    WS.on('stream_end', ({ message }) => endStream(message));
    WS.on('stream_error', ({ error }) => streamError(error));

    WS.on('conversation_titled', ({ conversationId, title }) => {
      Sidebar.updateTitle(conversationId, title);
      if (conversationId === currentConvId) headerTitle.textContent = title;
    });

    WS.on('message_saved', () => {});
  }

  return { init, loadConversation, newChat, copyCode, currentConvId: () => currentConvId };
})();
