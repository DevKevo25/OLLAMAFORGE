const { Settings } = require('./db');

async function getHost() {
  return await Settings.get('ollama_host') || 'http://localhost:11434';
}

async function listModels() {
  const host = await getHost(); // Await here!
  const res = await fetch(`${host}/api/tags`);
  if (!res.ok) throw new Error(`Ollama error: ${res.status}`);
  const data = await res.json();
  return data.models || [];
}

async function deleteModel(name) {
  const host = await getHost();
  const res = await fetch(`${host}/api/delete`, {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name }),
  });
  if (!res.ok) throw new Error(`Delete failed: ${res.status}`);
  return true;
}

async function showModel(name) {
  const host = await getHost();
  const res = await fetch(`${host}/api/show`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name }),
  });
  if (!res.ok) throw new Error(`Show failed: ${res.status}`);
  return res.json();
}

// Streaming pull — calls onProgress(data) for each chunk
async function pullModel(name, onProgress) {
  const host = await getHost();
  const res = await fetch(`${host}/api/pull`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, stream: true }),
  });
  if (!res.ok) throw new Error(`Pull failed: ${res.status}`);

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop();
    for (const line of lines) {
      if (!line.trim()) continue;
      try { onProgress(JSON.parse(line)); } catch {}
    }
  }
}

// Streaming chat — calls onToken(token) for each chunk, returns full response
async function chatStream(messages, model, options = {}, onToken) {
  const host = await getHost();
  const body = {
    model,
    messages,
    stream: true,
    options: {
      temperature: parseFloat(options.temperature || 0.7),
      top_p: parseFloat(options.top_p || 0.9),
      num_ctx: parseInt(options.num_ctx || 4096),
    },
  };

  const res = await fetch(`${host}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Chat failed (${res.status}): ${text}`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let fullContent = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop();
    for (const line of lines) {
      if (!line.trim()) continue;
      try {
        const chunk = JSON.parse(line);
        if (chunk.message?.content) {
          fullContent += chunk.message.content;
          onToken(chunk.message.content, chunk.done || false);
        }
      } catch {}
    }
  }

  return fullContent;
}

async function checkHealth() {
  try {
    const host = await getHost();
    const res = await fetch(`${host}/api/tags`, { signal: AbortSignal.timeout(3000) });
    return res.ok;
  } catch {
    return false;
  }
}

module.exports = { listModels, deleteModel, showModel, pullModel, chatStream, checkHealth };
