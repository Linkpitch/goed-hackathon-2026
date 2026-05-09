// Dev web component for /hackathon/api/list-resources.
// Dual-mode: "Run as agent" sets X-Agent-Id (markdown response);
// "Run as API" sends a vanilla request (JSON response).

class ListResources extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
  }

  static get observedAttributes() { return ['dir', 'theme']; }
  connectedCallback() { this.render(); this.setupEventListeners(); }
  attributeChangedCallback(name, oldValue, newValue) { if (oldValue !== newValue) this.render(); }

  get dir() { return this.getAttribute('dir') || ''; }
  get theme() { return this.getAttribute('theme') || ''; }

  collectInputs() {
    const $ = (id) => this.shadowRoot.getElementById(id);
    const splitMulti = (s) => s.split(',').map(x => x.trim()).filter(Boolean);
    const body = {};
    if ($('q').value.trim()) body.q = $('q').value.trim();
    if ($('service_type').value.trim()) body.service_type = splitMulti($('service_type').value);
    if ($('target_stage').value.trim()) body.target_stage = splitMulti($('target_stage').value);
    if ($('target_demographics').value.trim()) body.target_demographics = splitMulti($('target_demographics').value);
    if ($('industry_focus').value.trim()) body.industry_focus = splitMulti($('industry_focus').value);
    if ($('goals_served').value.trim()) body.goals_served = splitMulti($('goals_served').value);
    if ($('regions_served').value.trim()) body.regions_served = splitMulti($('regions_served').value);
    if ($('funding_type').value.trim()) body.funding_type = splitMulti($('funding_type').value);
    if ($('geographic_scope').value) body.geographic_scope = $('geographic_scope').value;
    if ($('application_type').value) body.application_type = $('application_type').value;
    const isFreeVal = $('is_free').value;
    if (isFreeVal !== '') body.is_free = isFreeVal === 'true';
    const limit = parseInt($('limit').value, 10);
    if (!Number.isNaN(limit)) body.limit = limit;
    const offset = parseInt($('offset').value, 10);
    if (!Number.isNaN(offset)) body.offset = offset;
    if ($('include').value) body.include = $('include').value;
    return body;
  }

  async callApi(body, { asAgent }) {
    const headers = { 'Content-Type': 'application/json' };
    if (this.dir) headers['X-Working-Directory'] = this.dir;
    if (asAgent) headers['X-Agent-Id'] = 'web-component-dev';
    const response = await fetch('/hackathon/api/list-resources', {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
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
      window.matchMedia('(prefers-color-scheme: dark)').matches;

    this.shadowRoot.innerHTML = `
      <style>
        :host {
          display: block;
          font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
          max-width: 900px; padding: 20px;
          --color-bg: var(--bg-primary, ${isDark ? '#0d1117' : '#ffffff'});
          --color-bg-secondary: var(--bg-secondary, ${isDark ? '#161b22' : '#f6f8fa'});
          --color-border: var(--border-color, ${isDark ? '#30363d' : '#e1e4e8'});
          --color-text-primary: var(--text-primary, ${isDark ? '#c9d1d9' : '#24292e'});
          --color-text-muted: var(--text-muted, ${isDark ? '#6e7681' : '#6a737d'});
          --color-accent: var(--accent-blue, ${isDark ? '#58a6ff' : '#007bff'});
          --color-accent-green: var(--accent-green, ${isDark ? '#3fb950' : '#28a745'});
          --color-accent-red: var(--accent-red, ${isDark ? '#f85149' : '#dc3545'});
          color: var(--color-text-primary);
          background: transparent;
        }
        h2 { margin-top: 0; }
        .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
        label { display: block; font-weight: 600; margin-bottom: 4px; font-size: 13px; }
        input, select {
          width: 100%; padding: 8px; box-sizing: border-box;
          background: var(--color-bg);
          border: 1px solid var(--color-border);
          color: var(--color-text-primary);
          border-radius: 4px; font-size: 13px;
        }
        input:focus, select:focus { outline: none; border-color: var(--color-accent); }
        .btnrow { margin-top: 16px; display: flex; gap: 8px; }
        button { background: var(--color-accent-green); color: #fff; border: none;
          padding: 10px 16px; border-radius: 4px; cursor: pointer; font-weight: 500; }
        button.api { background: var(--color-accent); }
        button:disabled { opacity: 0.5; cursor: not-allowed; }
        .result { margin-top: 16px; padding: 12px; border-radius: 4px;
          background: var(--color-bg-secondary); border: 1px solid var(--color-border); }
        .result.error { border-color: var(--color-accent-red); }
        pre { margin: 0; white-space: pre-wrap; word-wrap: break-word;
          font-family: 'Monaco', 'Menlo', monospace; font-size: 12px; }
        .hint { color: var(--color-text-muted); font-size: 12px; margin-top: 4px; }
      </style>

      <h2>list-resources</h2>
      <p class="hint">Multi-value fields accept comma-separated values.</p>

      <div class="grid">
        <div>
          <label>q (free text)</label>
          <input type="text" id="q" placeholder="e.g. women loan">
        </div>
        <div>
          <label>service_type (multi)</label>
          <input type="text" id="service_type" placeholder="e.g. funding-loan,mentorship">
        </div>
        <div>
          <label>target_stage (multi)</label>
          <input type="text" id="target_stage" placeholder="e.g. seed,early">
        </div>
        <div>
          <label>target_demographics (multi)</label>
          <input type="text" id="target_demographics" placeholder="e.g. women,latino">
        </div>
        <div>
          <label>industry_focus (multi)</label>
          <input type="text" id="industry_focus" placeholder="e.g. fintech,medtech,retail-ecommerce">
        </div>
        <div>
          <label>goals_served (multi)</label>
          <input type="text" id="goals_served" placeholder="e.g. get-loan,get-grant,find-customers">
        </div>
        <div>
          <label>regions_served (multi)</label>
          <input type="text" id="regions_served" placeholder="e.g. wasatch-front">
        </div>
        <div>
          <label>funding_type (multi)</label>
          <input type="text" id="funding_type" placeholder="e.g. equity,grant">
        </div>
        <div>
          <label>geographic_scope</label>
          <select id="geographic_scope">
            <option value="">—</option>
            <option>national</option><option>statewide</option>
            <option>multi-county</option><option>county</option>
            <option>city</option><option>region</option>
          </select>
        </div>
        <div>
          <label>application_type</label>
          <select id="application_type">
            <option value="">—</option>
            <option>application</option><option>membership</option>
            <option>inquiry</option><option>walk-in</option>
            <option>event-registration</option><option>self-serve</option>
          </select>
        </div>
        <div>
          <label>is_free</label>
          <select id="is_free">
            <option value="">—</option>
            <option value="true">true</option>
            <option value="false">false</option>
          </select>
        </div>
        <div>
          <label>limit</label>
          <input type="number" id="limit" value="50" min="0" max="200">
        </div>
        <div>
          <label>offset</label>
          <input type="number" id="offset" value="0" min="0">
        </div>
        <div>
          <label>include (admin)</label>
          <select id="include">
            <option value="">—</option>
            <option value="deleted">deleted</option>
          </select>
        </div>
      </div>

      <div class="btnrow">
        <button id="runAgent">Run as agent (markdown)</button>
        <button id="runApi" class="api">Run as API (JSON)</button>
      </div>

      <div id="result" class="result" style="display: none;"></div>
    `;
  }

  setupEventListeners() {
    this.shadowRoot.getElementById('runAgent').addEventListener('click', () => this.submit(true));
    this.shadowRoot.getElementById('runApi').addEventListener('click', () => this.submit(false));
  }

  async submit(asAgent) {
    const result = this.shadowRoot.getElementById('result');
    result.style.display = 'block';
    result.className = 'result';
    result.innerHTML = '<pre>Loading...</pre>';
    try {
      const body = this.collectInputs();
      const r = await this.callApi(body, { asAgent });
      const text = r.kind === 'json' ? JSON.stringify(r.data, null, 2) : r.data;
      if (r.status >= 400) result.className = 'result error';
      result.innerHTML = `<pre>HTTP ${r.status}\n\n${this.escape(text)}</pre>`;
    } catch (e) {
      result.className = 'result error';
      result.innerHTML = `<pre>Request failed: ${this.escape(e.message)}</pre>`;
    }
  }

  escape(s) { const d = document.createElement('div'); d.textContent = s; return d.innerHTML; }
}

customElements.define('list-resources', ListResources);
