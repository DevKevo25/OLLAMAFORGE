// ws.js — WebSocket client with auto-reconnect and event bus

const WS = (() => {
  let socket = null;
  let reconnectTimer = null;
  let reconnectDelay = 1000;
  const handlers = {};

  function connect() {
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    socket = new WebSocket(`${proto}://${location.host}`);

    socket.onopen = () => {
      reconnectDelay = 1000;
      emit('_connected');
    };

    socket.onclose = () => {
      emit('_disconnected');
      reconnectTimer = setTimeout(() => connect(), reconnectDelay);
      reconnectDelay = Math.min(reconnectDelay * 2, 10000);
    };

    socket.onerror = () => {};

    socket.onmessage = (e) => {
      try {
        const msg = JSON.parse(e.data);
        emit(msg.type, msg);
      } catch {}
    };
  }

  function send(type, payload = {}) {
    if (socket?.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify({ type, ...payload }));
      return true;
    }
    return false;
  }

  function on(type, fn) {
    if (!handlers[type]) handlers[type] = [];
    handlers[type].push(fn);
  }

  function off(type, fn) {
    if (!handlers[type]) return;
    handlers[type] = handlers[type].filter(h => h !== fn);
  }

  function emit(type, data) {
    (handlers[type] || []).forEach(fn => fn(data));
  }

  connect();

  return { send, on, off };
})();
