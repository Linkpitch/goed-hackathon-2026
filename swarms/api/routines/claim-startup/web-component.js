class ClaimStartup extends HTMLElement {
  constructor() { super(); this.attachShadow({ mode: 'open' }); }
  static get observedAttributes() { return ['dir', 'theme']; }
  connectedCallback() { this.render(); this.setupEventListeners(); }
  attributeChangedCallback(n, o, v) { if (o !== v) this.render(); }
  get dir() { return this.getAttribute('dir') || ''; }
  get theme() { return this.getAttribute('theme') || ''; }

  async callApi(data, { asAgent = false } = {}) {
    const headers = { 'Content-Type': 'application/json' };
    if (this.dir) headers['X-Working-Directory'] = this.dir;
    if (asAgent) headers['X-Agent-Id'] = 'web-component-dev';
    const r = await fetch('/hackathon/api/claim-startup', {
      method: 'POST', headers, credentials: 'same-origin', body: JSON.stringify(data),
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
        .row { display: grid; grid-template-columns: 80px 1fr; gap: 8px; margin-bottom: 8px; align-items: center; }
        label { font-weight: 600; }
        input { padding: 8px; box-sizing: border-box; width: 100%;
          background: var(--bg); border: 1px solid var(--bd); color: var(--tx); border-radius: 4px; }
        button { background: var(--gn); color: #fff; border: none; padding: 10px 20px;
          border-radius: 4px; font-size: 14px; cursor: pointer; margin-right: 8px; margin-top: 12px; }
        button:hover { filter: brightness(1.1); }
        .result { margin-top: 16px; padding: 12px; border-radius: 4px;
          background: var(--bg2); border: 1px solid var(--bd); }
        .result.error { border-color: var(--rd); color: var(--rd); }
        pre { margin: 0; white-space: pre-wrap; word-wrap: break-word;
          font-family: 'Monaco', 'Menlo', monospace; font-size: 12px; }
      </style>
      <h2>claim-startup</h2>
      <div class="row"><label>id</label><input id="id" placeholder="altitude-ai"></div>
      <div class="row"><label>slug</label><input id="slug" placeholder="(or use id)"></div>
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
    const id = this.shadowRoot.getElementById('id').value.trim();
    const slug = this.shadowRoot.getElementById('slug').value.trim();
    const body = {};
    if (id) body.id = id; else if (slug) body.slug = slug;
    const result = this.shadowRoot.getElementById('result');
    result.style.display = 'block'; result.className = 'result';
    result.innerHTML = '<pre>Submitting...</pre>';
    try {
      const r = await this.callApi(body, { asAgent });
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
customElements.define('claim-startup', ClaimStartup);
