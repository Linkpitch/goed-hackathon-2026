class ListMyStartups extends HTMLElement {
  constructor() { super(); this.attachShadow({ mode: 'open' }); }
  static get observedAttributes() { return ['dir', 'theme']; }
  connectedCallback() { this.render(); this.setupEventListeners(); }
  attributeChangedCallback(n, o, v) { if (o !== v) this.render(); }
  get dir() { return this.getAttribute('dir') || ''; }
  get theme() { return this.getAttribute('theme') || ''; }

  async callApi({ asAgent = false } = {}) {
    const headers = { 'Content-Type': 'application/json' };
    if (this.dir) headers['X-Working-Directory'] = this.dir;
    if (asAgent) headers['X-Agent-Id'] = 'web-component-dev';
    const r = await fetch('/hackathon/api/list-my-startups', {
      method: 'POST', headers, credentials: 'same-origin', body: JSON.stringify({}),
    });
    const ct = r.headers.get('content-type') || '';
    if (ct.includes('application/json')) return { kind: 'json', status: r.status, data: await r.json() };
    return { kind: 'text', status: r.status, data: await r.text() };
  }

  render() {
    const isDark = this.theme === 'dark' || document.documentElement.style.colorScheme === 'dark' ||
      getComputedStyle(document.documentElement).colorScheme === 'dark' ||
      window.matchMedia('(prefers-color-scheme: dark)').matches;
    this.shadowRoot.innerHTML = `
      <style>
        :host { display: block; max-width: 700px; padding: 20px;
          font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
          --bg: var(--bg-primary, ${isDark ? '#0d1117' : '#ffffff'});
          --bg2: var(--bg-secondary, ${isDark ? '#161b22' : '#f6f8fa'});
          --bd: var(--border-color, ${isDark ? '#30363d' : '#e1e4e8'});
          --tx: var(--text-primary, ${isDark ? '#c9d1d9' : '#24292e'});
          --gn: var(--accent-green, ${isDark ? '#3fb950' : '#28a745'});
          --rd: var(--accent-red, ${isDark ? '#f85149' : '#dc3545'});
          color: var(--tx); }
        h2 { margin-top: 0; }
        button { background: var(--gn); color: #fff; border: none; padding: 10px 20px;
          border-radius: 4px; font-size: 14px; cursor: pointer; margin-right: 8px; }
        button:hover { filter: brightness(1.1); }
        .result { margin-top: 16px; padding: 12px; border-radius: 4px;
          background: var(--bg2); border: 1px solid var(--bd); }
        .result.error { border-color: var(--rd); color: var(--rd); }
        pre { margin: 0; white-space: pre-wrap; word-wrap: break-word;
          font-family: 'Monaco', 'Menlo', monospace; font-size: 12px; }
      </style>
      <h2>list-my-startups</h2>
      <p>No inputs — uses the session cookie to identify the user.</p>
      <button id="agentBtn">Run as agent</button>
      <button id="apiBtn">Run as API</button>
      <div id="result" class="result" style="display:none;"></div>
    `;
  }

  setupEventListeners() {
    this.shadowRoot.getElementById('agentBtn').addEventListener('click', () => this.submit(true));
    this.shadowRoot.getElementById('apiBtn').addEventListener('click', () => this.submit(false));
  }

  async submit(asAgent) {
    const result = this.shadowRoot.getElementById('result');
    result.style.display = 'block'; result.className = 'result';
    result.innerHTML = '<pre>Loading...</pre>';
    try {
      const r = await this.callApi({ asAgent });
      const text = r.kind === 'json' ? JSON.stringify(r.data, null, 2) : r.data;
      result.className = 'result' + (r.status >= 400 ? ' error' : '');
      result.innerHTML = `<pre>${this.esc(text)}</pre>`;
    } catch (e) {
      result.className = 'result error';
      result.innerHTML = `<pre>${this.esc(e.message)}</pre>`;
    }
  }

  esc(t) { const d = document.createElement('div'); d.textContent = t; return d.innerHTML; }
}
customElements.define('list-my-startups', ListMyStartups);
