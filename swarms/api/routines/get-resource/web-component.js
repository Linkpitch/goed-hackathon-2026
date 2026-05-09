// Dev web component for /hackathon/api/get-resource. Dual-mode.

class GetResource extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
  }
  static get observedAttributes() { return ['dir', 'theme']; }
  connectedCallback() { this.render(); this.bind(); }
  attributeChangedCallback(n, o, v) { if (o !== v) this.render(); }
  get dir() { return this.getAttribute('dir') || ''; }
  get theme() { return this.getAttribute('theme') || ''; }

  async call(body, { asAgent }) {
    const headers = { 'Content-Type': 'application/json' };
    if (this.dir) headers['X-Working-Directory'] = this.dir;
    if (asAgent) headers['X-Agent-Id'] = 'web-component-dev';
    const r = await fetch('/hackathon/api/get-resource', {
      method: 'POST', headers, body: JSON.stringify(body),
    });
    const ct = r.headers.get('content-type') || '';
    if (ct.includes('application/json')) return { kind: 'json', status: r.status, data: await r.json() };
    return { kind: 'text', status: r.status, data: await r.text() };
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
          max-width: 700px; padding: 20px;
          --color-bg: var(--bg-primary, ${isDark ? '#0d1117' : '#ffffff'});
          --color-bg-secondary: var(--bg-secondary, ${isDark ? '#161b22' : '#f6f8fa'});
          --color-border: var(--border-color, ${isDark ? '#30363d' : '#e1e4e8'});
          --color-text-primary: var(--text-primary, ${isDark ? '#c9d1d9' : '#24292e'});
          --color-text-muted: var(--text-muted, ${isDark ? '#6e7681' : '#6a737d'});
          --color-accent: var(--accent-blue, ${isDark ? '#58a6ff' : '#007bff'});
          --color-accent-green: var(--accent-green, ${isDark ? '#3fb950' : '#28a745'});
          --color-accent-red: var(--accent-red, ${isDark ? '#f85149' : '#dc3545'});
          color: var(--color-text-primary); background: transparent;
        }
        h2 { margin-top: 0; }
        label { display: block; font-weight: 600; margin: 8px 0 4px; font-size: 13px; }
        input, select { width: 100%; padding: 8px; box-sizing: border-box;
          background: var(--color-bg); border: 1px solid var(--color-border);
          color: var(--color-text-primary); border-radius: 4px; font-size: 13px; }
        .btnrow { margin-top: 12px; display: flex; gap: 8px; }
        button { background: var(--color-accent-green); color: #fff; border: none;
          padding: 10px 16px; border-radius: 4px; cursor: pointer; font-weight: 500; }
        button.api { background: var(--color-accent); }
        .result { margin-top: 12px; padding: 12px; border-radius: 4px;
          background: var(--color-bg-secondary); border: 1px solid var(--color-border); }
        .result.error { border-color: var(--color-accent-red); }
        pre { margin: 0; white-space: pre-wrap; word-wrap: break-word;
          font-family: 'Monaco', 'Menlo', monospace; font-size: 12px; }
      </style>

      <h2>get-resource</h2>
      <label>id</label>
      <input type="text" id="id" placeholder="e.g. 2543">
      <label>slug</label>
      <input type="text" id="slug" placeholder="e.g. utah-dws">
      <label>include (admin)</label>
      <select id="include">
        <option value="">—</option>
        <option value="deleted">deleted</option>
      </select>
      <div class="btnrow">
        <button id="runAgent">Run as agent (markdown)</button>
        <button id="runApi" class="api">Run as API (JSON)</button>
      </div>
      <div id="result" class="result" style="display: none;"></div>
    `;
  }

  bind() {
    this.shadowRoot.getElementById('runAgent').addEventListener('click', () => this.submit(true));
    this.shadowRoot.getElementById('runApi').addEventListener('click', () => this.submit(false));
  }

  async submit(asAgent) {
    const $ = (id) => this.shadowRoot.getElementById(id);
    const body = {};
    if ($('id').value.trim()) body.id = $('id').value.trim();
    if ($('slug').value.trim()) body.slug = $('slug').value.trim();
    if ($('include').value) body.include = $('include').value;
    const result = $('result');
    result.style.display = 'block'; result.className = 'result';
    result.innerHTML = '<pre>Loading...</pre>';
    try {
      const r = await this.call(body, { asAgent });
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

customElements.define('get-resource', GetResource);
