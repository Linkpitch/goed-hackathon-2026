// Dev web component for /hackathon/api/delete-resource.

class DeleteResource extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
  }
  static get observedAttributes() { return ['dir', 'theme']; }
  connectedCallback() { this.render(); this.bind(); }
  attributeChangedCallback(n, o, v) { if (o !== v) this.render(); }
  get dir() { return this.getAttribute('dir') || ''; }
  get theme() { return this.getAttribute('theme') || ''; }

  render() {
    const isDark = this.theme === 'dark' ||
      document.documentElement.style.colorScheme === 'dark' ||
      window.matchMedia('(prefers-color-scheme: dark)').matches;
    this.shadowRoot.innerHTML = `
      <style>
        :host {
          display: block; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
          max-width: 600px; padding: 20px;
          --color-bg: var(--bg-primary, ${isDark ? '#0d1117' : '#ffffff'});
          --color-bg-secondary: var(--bg-secondary, ${isDark ? '#161b22' : '#f6f8fa'});
          --color-border: var(--border-color, ${isDark ? '#30363d' : '#e1e4e8'});
          --color-text-primary: var(--text-primary, ${isDark ? '#c9d1d9' : '#24292e'});
          --color-accent-red: var(--accent-red, ${isDark ? '#f85149' : '#dc3545'});
          color: var(--color-text-primary); background: transparent;
        }
        h2 { margin-top: 0; }
        label { display: block; font-weight: 600; margin: 8px 0 4px; font-size: 13px; }
        input { width: 100%; padding: 8px; box-sizing: border-box;
          background: var(--color-bg); border: 1px solid var(--color-border);
          color: var(--color-text-primary); border-radius: 4px; font-size: 13px; }
        button { background: var(--color-accent-red); color: #fff; border: none;
          padding: 10px 16px; border-radius: 4px; cursor: pointer; font-weight: 500; margin-top: 12px; }
        .result { margin-top: 12px; padding: 12px; border-radius: 4px;
          background: var(--color-bg-secondary); border: 1px solid var(--color-border); }
        .result.error { border-color: var(--color-accent-red); }
        pre { margin: 0; white-space: pre-wrap; font-family: 'Monaco', 'Menlo', monospace; font-size: 12px; }
      </style>

      <h2>delete-resource</h2>
      <label>id</label>
      <input type="text" id="id" placeholder="e.g. 2543">
      <button id="run">Soft-delete</button>
      <div id="result" class="result" style="display: none;"></div>
    `;
  }

  bind() {
    this.shadowRoot.getElementById('run').addEventListener('click', () => this.submit());
  }

  async submit() {
    const $ = (id) => this.shadowRoot.getElementById(id);
    const id = $('id').value.trim();
    const result = $('result');
    result.style.display = 'block'; result.className = 'result';
    if (!id) {
      result.className = 'result error';
      result.innerHTML = '<pre>id is required</pre>';
      return;
    }
    result.innerHTML = '<pre>Loading...</pre>';
    try {
      const headers = { 'Content-Type': 'application/json' };
      if (this.dir) headers['X-Working-Directory'] = this.dir;
      const r = await fetch('/hackathon/api/delete-resource', {
        method: 'POST', headers, body: JSON.stringify({ id }),
      });
      const data = await r.json();
      if (r.status >= 400) result.className = 'result error';
      result.innerHTML = `<pre>HTTP ${r.status}\n\n${this.escape(JSON.stringify(data, null, 2))}</pre>`;
    } catch (e) {
      result.className = 'result error';
      result.innerHTML = `<pre>Request failed: ${this.escape(e.message)}</pre>`;
    }
  }

  escape(s) { const d = document.createElement('div'); d.textContent = s; return d.innerHTML; }
}

customElements.define('delete-resource', DeleteResource);
