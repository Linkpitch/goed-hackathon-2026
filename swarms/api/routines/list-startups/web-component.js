class ListStartups extends HTMLElement {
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
    const response = await fetch('/hackathon/api/list-startups', {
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
          display: block; max-width: 900px; padding: 20px;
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
      <h2>list-startups</h2>
      <div class="row"><label>q</label><input id="q" placeholder="free text"></div>
      <div class="row"><label>sector</label><input id="sector" placeholder="b2b-software,fintech"></div>
      <div class="row"><label>stage</label><input id="stage" placeholder="seed,series-a"></div>
      <div class="row"><label>employees</label><input id="employees" placeholder="11-50,51-200"></div>
      <div class="row"><label>is_hiring</label>
        <select id="is_hiring"><option value="">(any)</option><option value="true">true</option><option value="false">false</option></select>
      </div>
      <div class="row"><label>has_funding</label>
        <select id="has_funding"><option value="">(any)</option><option value="true">true</option><option value="false">false</option></select>
      </div>
      <div class="row"><label>funding_min_usd</label><input id="fmin" type="number"></div>
      <div class="row"><label>funding_max_usd</label><input id="fmax" type="number"></div>
      <div class="row"><label>verification_status</label><input id="vs" placeholder="verified,scraped"></div>
      <div class="row"><label>company_status</label><input id="company_status" placeholder="(empty = active only) e.g. active,acquired"></div>
      <div class="row"><label>program_id</label><input id="program_id" placeholder="2611"></div>
      <div class="row"><label>city</label><input id="city" placeholder="salt-lake-city"></div>
      <div class="row"><label>min_funding_year</label><input id="min_fy" type="number" placeholder="2022"></div>
      <div class="row"><label>max_funding_year</label><input id="max_fy" type="number" placeholder="2025"></div>
      <div class="row"><label>has_photo</label>
        <select id="has_photo"><option value="">(any)</option><option value="true">true</option><option value="false">false</option></select>
      </div>
      <div class="row"><label>claimed_only</label>
        <select id="claimed_only"><option value="">(any)</option><option value="true">true</option><option value="false">false</option></select>
      </div>
      <div class="row"><label>sort</label>
        <select id="sort">
          <option value="">(default: name_asc)</option>
          <option value="name_asc">name_asc</option>
          <option value="funding_year_desc">funding_year_desc</option>
          <option value="funding_total_desc">funding_total_desc</option>
          <option value="acquired_recency">acquired_recency</option>
        </select>
      </div>
      <div class="row"><label>limit</label><input id="limit" type="number" value="50"></div>
      <div class="row"><label>offset</label><input id="offset" type="number" value="0"></div>
      <button id="agentBtn">Run as agent</button>
      <button id="apiBtn">Run as API</button>
      <div id="result" class="result" style="display: none;"></div>
    `;
  }

  setupEventListeners() {
    this.shadowRoot.getElementById('agentBtn').addEventListener('click', () => this.submit(true));
    this.shadowRoot.getElementById('apiBtn').addEventListener('click', () => this.submit(false));
  }

  csv(id) {
    const v = this.shadowRoot.getElementById(id).value.trim();
    if (!v) return undefined;
    return v.split(',').map(s => s.trim()).filter(Boolean);
  }

  triBool(id) {
    const v = this.shadowRoot.getElementById(id).value;
    if (v === 'true') return true;
    if (v === 'false') return false;
    return undefined;
  }

  numOrUndef(id) {
    const v = this.shadowRoot.getElementById(id).value.trim();
    if (v === '') return undefined;
    const n = parseInt(v, 10);
    return Number.isFinite(n) ? n : undefined;
  }

  async submit(asAgent) {
    const body = {};
    const q = this.shadowRoot.getElementById('q').value.trim();
    if (q) body.q = q;
    const sector = this.csv('sector'); if (sector) body.sector = sector;
    const stage = this.csv('stage'); if (stage) body.stage = stage;
    const employees = this.csv('employees'); if (employees) body.employees = employees;
    const isHiring = this.triBool('is_hiring'); if (isHiring !== undefined) body.is_hiring = isHiring;
    const hasFunding = this.triBool('has_funding'); if (hasFunding !== undefined) body.has_funding = hasFunding;
    const fmin = this.numOrUndef('fmin'); if (fmin !== undefined) body.funding_min_usd = fmin;
    const fmax = this.numOrUndef('fmax'); if (fmax !== undefined) body.funding_max_usd = fmax;
    const vs = this.csv('vs'); if (vs) body.verification_status = vs;
    const cs = this.csv('company_status'); if (cs) body.company_status = cs;
    const pid = this.shadowRoot.getElementById('program_id').value.trim();
    if (pid) body.program_id = pid;
    const city = this.shadowRoot.getElementById('city').value.trim();
    if (city) body.city = city;
    const minFy = this.numOrUndef('min_fy'); if (minFy !== undefined) body.min_funding_year = minFy;
    const maxFy = this.numOrUndef('max_fy'); if (maxFy !== undefined) body.max_funding_year = maxFy;
    const hasPhoto = this.triBool('has_photo'); if (hasPhoto !== undefined) body.has_photo = hasPhoto;
    const claimedOnly = this.triBool('claimed_only'); if (claimedOnly !== undefined) body.claimed_only = claimedOnly;
    const sort = this.shadowRoot.getElementById('sort').value;
    if (sort) body.sort = sort;
    const limit = this.numOrUndef('limit'); if (limit !== undefined) body.limit = limit;
    const offset = this.numOrUndef('offset'); if (offset !== undefined) body.offset = offset;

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

customElements.define('list-startups', ListStartups);
