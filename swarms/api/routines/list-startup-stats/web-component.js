class ListStartupStats extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
  }

  static get observedAttributes() { return ['dir', 'theme']; }
  connectedCallback() { this.render(); this.setupEventListeners(); }
  attributeChangedCallback(n, o, v) { if (o !== v) this.render(); }

  get dir() { return this.getAttribute('dir') || ''; }
  get theme() { return this.getAttribute('theme') || ''; }

  async callApi(data, { asAgent = false } = {}) {
    const headers = { 'Content-Type': 'application/json' };
    if (this.dir) headers['X-Working-Directory'] = this.dir;
    if (asAgent) headers['X-Agent-Id'] = 'web-component-dev';
    const response = await fetch('/hackathon/api/list-startup-stats', {
      method: 'POST', headers, body: JSON.stringify(data),
    });
    const ct = response.headers.get('content-type') || '';
    if (ct.includes('application/json')) {
      return { kind: 'json', status: response.status, data: await response.json() };
    }
    return { kind: 'text', status: response.status, data: await response.text() };
  }

  render() {
    const isDark = this.theme === 'dark' ||
      document.documentElement.style.colorScheme === 'dark' ||
      getComputedStyle(document.documentElement).colorScheme === 'dark' ||
      window.matchMedia('(prefers-color-scheme: dark)').matches;

    this.shadowRoot.innerHTML = `
      <style>
        :host {
          display: block; max-width: 720px; padding: 20px;
          font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
          --color-bg: var(--bg-primary, ${isDark ? '#0d1117' : '#ffffff'});
          --color-bg-secondary: var(--bg-secondary, ${isDark ? '#161b22' : '#f6f8fa'});
          --color-border: var(--border-color, ${isDark ? '#30363d' : '#e1e4e8'});
          --color-text: var(--text-primary, ${isDark ? '#c9d1d9' : '#24292e'});
          --color-muted: var(--text-muted, ${isDark ? '#6e7681' : '#6a737d'});
          --color-accent: var(--accent-blue, ${isDark ? '#58a6ff' : '#007bff'});
          --color-green: var(--accent-green, ${isDark ? '#3fb950' : '#28a745'});
          --color-red: var(--accent-red, ${isDark ? '#f85149' : '#dc3545'});
          color: var(--color-text); background: transparent;
        }
        h2 { margin-top: 0; }
        .hint { color: var(--color-muted); font-size: 12px; margin-bottom: 16px; }
        .row { display: grid; grid-template-columns: 130px 1fr; gap: 8px; margin-bottom: 8px; align-items: center; }
        label { font-weight: 600; }
        input, select {
          padding: 8px; box-sizing: border-box; width: 100%;
          background: var(--color-bg); border: 1px solid var(--color-border);
          color: var(--color-text); border-radius: 4px;
        }
        button {
          background: var(--color-green); color: #fff; border: none;
          padding: 10px 20px; border-radius: 4px; font-size: 14px; cursor: pointer;
          margin-right: 8px; margin-top: 12px;
        }
        button:hover { filter: brightness(1.1); }
        .result { margin-top: 16px; padding: 12px; border-radius: 4px;
          background: var(--color-bg-secondary); border: 1px solid var(--color-border); }
        .result.error { border-color: var(--color-red); color: var(--color-red); }
        pre { margin: 0; white-space: pre-wrap; word-wrap: break-word;
          font-family: 'Monaco', 'Menlo', monospace; font-size: 12px; }
      </style>
      <h2>list-startup-stats</h2>
      <div class="hint">All scope fields optional. Leave everything blank for global stats.</div>
      <div class="row"><label>scope.sector</label>
        <select id="sector">
          <option value="">(any)</option>
          <option>b2b-software</option>
          <option>bio-medtech</option>
          <option>consumer</option>
          <option>energy</option>
          <option>fintech</option>
          <option>marketplaces</option>
          <option>security</option>
        </select>
      </div>
      <div class="row"><label>scope.city</label><input id="city" placeholder="e.g. Salt Lake City"></div>
      <div class="row"><label>scope.program_id</label><input id="program_id" placeholder="resource id (e.g. 2611)"></div>
      <button id="agentBtn">Run as agent</button>
      <button id="apiBtn">Run as API</button>
      <div id="result" class="result" style="display: none;"></div>
    `;
  }

  setupEventListeners() {
    this.shadowRoot.getElementById('agentBtn').addEventListener('click', () => this.submit(true));
    this.shadowRoot.getElementById('apiBtn').addEventListener('click', () => this.submit(false));
  }

  async submit(asAgent) {
    const sector = this.shadowRoot.getElementById('sector').value.trim();
    const city = this.shadowRoot.getElementById('city').value.trim();
    const programId = this.shadowRoot.getElementById('program_id').value.trim();

    const scope = {};
    if (sector) scope.sector = sector;
    if (city) scope.city = city;
    if (programId) scope.program_id = programId;

    const body = Object.keys(scope).length > 0 ? { scope } : {};

    const result = this.shadowRoot.getElementById('result');
    result.style.display = 'block'; result.className = 'result';
    result.innerHTML = '<pre>Loading...</pre>';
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

customElements.define('list-startup-stats', ListStartupStats);
