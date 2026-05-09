class CreateStartup extends HTMLElement {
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
    const r = await fetch('/hackathon/api/create-startup', {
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
        :host { display: block; max-width: 800px; padding: 20px;
          font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
          --bg: var(--bg-primary, ${isDark ? '#0d1117' : '#ffffff'});
          --bg2: var(--bg-secondary, ${isDark ? '#161b22' : '#f6f8fa'});
          --bd: var(--border-color, ${isDark ? '#30363d' : '#e1e4e8'});
          --tx: var(--text-primary, ${isDark ? '#c9d1d9' : '#24292e'});
          --gn: var(--accent-green, ${isDark ? '#3fb950' : '#28a745'});
          --rd: var(--accent-red, ${isDark ? '#f85149' : '#dc3545'});
          color: var(--tx); }
        h2 { margin-top: 0; }
        .row { display: grid; grid-template-columns: 130px 1fr; gap: 8px; margin-bottom: 8px; align-items: center; }
        label { font-weight: 600; }
        input, select, textarea { padding: 8px; box-sizing: border-box; width: 100%;
          background: var(--bg); border: 1px solid var(--bd); color: var(--tx); border-radius: 4px;
          font-family: inherit; }
        textarea { min-height: 60px; resize: vertical; }
        button { background: var(--gn); color: #fff; border: none; padding: 10px 20px;
          border-radius: 4px; font-size: 14px; cursor: pointer; margin-right: 8px; margin-top: 12px; }
        button:hover { filter: brightness(1.1); }
        .result { margin-top: 16px; padding: 12px; border-radius: 4px;
          background: var(--bg2); border: 1px solid var(--bd); }
        .result.error { border-color: var(--rd); color: var(--rd); }
        pre { margin: 0; white-space: pre-wrap; word-wrap: break-word;
          font-family: 'Monaco', 'Menlo', monospace; font-size: 12px; }
      </style>
      <h2>create-startup</h2>
      <div class="row"><label>name *</label><input id="name" placeholder="Limit Break"></div>
      <div class="row"><label>website *</label><input id="website" placeholder="https://limitbreak.com"></div>
      <div class="row"><label>description</label><textarea id="description"></textarea></div>
      <div class="row"><label>sector</label>
        <select id="sector">
          <option value="">(default b2b-software)</option>
          <option>b2b-software</option><option>bio-medtech</option><option>consumer</option>
          <option>energy</option><option>fintech</option><option>marketplaces</option><option>security</option>
        </select>
      </div>
      <div class="row"><label>stage</label>
        <select id="stage">
          <option value="">(none)</option>
          <option>bootstrapped</option><option>pre-seed</option><option>seed</option>
          <option>series-a</option><option>series-b</option><option>series-c</option><option>series-d-plus</option>
        </select>
      </div>
      <div class="row"><label>employees</label>
        <select id="employees">
          <option value="">(none)</option>
          <option>2-10</option><option>11-50</option><option>51-200</option>
          <option>201-500</option><option>501-1000</option><option>1000-5000</option>
        </select>
      </div>
      <div class="row"><label>founded_year</label><input id="founded_year" type="number" min="1900" max="2030"></div>
      <div class="row"><label>is_hiring</label>
        <select id="is_hiring"><option value="">(unset)</option><option value="true">true</option><option value="false">false</option></select>
      </div>
      <div class="row"><label>tags (csv)</label><input id="tags" placeholder="ai,platform"></div>
      <div class="row"><label>linkedin_url</label><input id="linkedin_url"></div>
      <div class="row"><label>logo_url</label><input id="logo_url"></div>
      <button id="agentBtn">Run as agent</button>
      <button id="apiBtn">Run as API</button>
      <div id="result" class="result" style="display:none;"></div>
    `;
  }

  setupEventListeners() {
    this.shadowRoot.getElementById('agentBtn').addEventListener('click', () => this.submit(true));
    this.shadowRoot.getElementById('apiBtn').addEventListener('click', () => this.submit(false));
  }

  v(id) { return this.shadowRoot.getElementById(id).value.trim(); }

  async submit(asAgent) {
    const body = { name: this.v('name'), website: this.v('website') };
    if (this.v('description')) body.description = this.v('description');
    if (this.v('sector')) body.sector = this.v('sector');
    if (this.v('stage')) body.stage = this.v('stage');
    if (this.v('employees')) body.employees = this.v('employees');
    if (this.v('founded_year')) body.founded_year = parseInt(this.v('founded_year'), 10);
    const ih = this.v('is_hiring');
    if (ih === 'true') body.is_hiring = true; else if (ih === 'false') body.is_hiring = false;
    if (this.v('tags')) body.tags = this.v('tags').split(',').map(s => s.trim()).filter(Boolean);
    if (this.v('linkedin_url')) body.linkedin_url = this.v('linkedin_url');
    if (this.v('logo_url')) body.logo_url = this.v('logo_url');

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
customElements.define('create-startup', CreateStartup);
