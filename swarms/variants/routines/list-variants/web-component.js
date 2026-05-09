class ListVariants extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
  }

  static get observedAttributes() { return ['kind', 'theme']; }
  connectedCallback() { this.render(); this.setupEventListeners(); }
  attributeChangedCallback(name, oldValue, newValue) { if (oldValue !== newValue) this.render(); }

  get kind() { return this.getAttribute('kind') || ''; }
  get theme() { return this.getAttribute('theme') || ''; }

  async callApi(data) {
    const response = await fetch('/hackathon/variants/list-variants', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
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
          display: block;
          font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
          max-width: 800px; padding: 20px;

          --color-bg: var(--bg-primary, ${isDark ? '#0d1117' : '#ffffff'});
          --color-bg-secondary: var(--bg-secondary, ${isDark ? '#161b22' : '#f6f8fa'});
          --color-bg-tertiary: var(--bg-tertiary, ${isDark ? '#21262d' : '#f1f3f5'});
          --color-border: var(--border-color, ${isDark ? '#30363d' : '#e1e4e8'});
          --color-text-primary: var(--text-primary, ${isDark ? '#c9d1d9' : '#24292e'});
          --color-text-muted: var(--text-muted, ${isDark ? '#6e7681' : '#6a737d'});
          --color-accent: var(--accent-blue, ${isDark ? '#58a6ff' : '#007bff'});
          --color-accent-green: var(--accent-green, ${isDark ? '#3fb950' : '#28a745'});
          --color-accent-red: var(--accent-red, ${isDark ? '#f85149' : '#dc3545'});

          color: var(--color-text-primary);
          background: transparent;
        }
        h2 { margin-top: 0; color: var(--color-text-primary); }
        label { display: block; margin: 12px 0 5px; font-weight: 600; }
        select {
          width: 100%; padding: 10px; box-sizing: border-box;
          background: var(--color-bg);
          border: 1px solid var(--color-border);
          color: var(--color-text-primary);
          border-radius: 4px;
        }
        select:focus { outline: none; border-color: var(--color-accent); }
        button {
          margin-top: 12px;
          background: var(--color-accent-green); color: #fff; border: none;
          padding: 12px 24px; border-radius: 4px; font-size: 16px; cursor: pointer; font-weight: 500;
        }
        button:hover { filter: brightness(1.1); }
        .result { margin-top: 20px; padding: 15px; border-radius: 4px;
          background: var(--color-bg-secondary); border: 1px solid var(--color-border); }
        .result.error {
          background: color-mix(in srgb, var(--color-accent-red) 15%, var(--color-bg));
          border-color: var(--color-accent-red); color: var(--color-accent-red); }
        .result.success {
          background: color-mix(in srgb, var(--color-accent-green) 15%, var(--color-bg));
          border-color: var(--color-accent-green); }
        .result pre { margin: 0; white-space: pre-wrap; word-wrap: break-word;
          font-family: 'Monaco', 'Menlo', 'Consolas', monospace; font-size: 13px;
          color: var(--color-text-primary); }
      </style>

      <h2>list-variants</h2>
      <label for="kind">Kind filter</label>
      <select id="kind">
        <option value="">(all)</option>
        <option value="directory">directory</option>
        <option value="resources">resources</option>
      </select>
      <button id="submitBtn">Run</button>
      <div id="result" class="result" style="display: none;"></div>
    `;

    const kindSel = this.shadowRoot.getElementById('kind');
    if (this.kind) kindSel.value = this.kind;
  }

  setupEventListeners() {
    this.shadowRoot.getElementById('submitBtn').addEventListener('click', () => this.submit());
  }

  async submit() {
    const kind = this.shadowRoot.getElementById('kind').value;
    const result = this.shadowRoot.getElementById('result');
    result.style.display = 'block'; result.className = 'result';
    result.innerHTML = '<pre>Loading…</pre>';
    try {
      const r = await this.callApi(kind ? { kind } : {});
      const text = r.kind === 'json' ? JSON.stringify(r.data, null, 2) : r.data;
      result.className = r.status >= 400 ? 'result error' : 'result success';
      result.innerHTML = `<pre>${this.escapeHtml(text)}</pre>`;
    } catch (e) {
      result.className = 'result error';
      result.innerHTML = `<pre>${this.escapeHtml('Request failed: ' + e.message)}</pre>`;
    }
  }

  escapeHtml(text) { const d = document.createElement('div'); d.textContent = text; return d.innerHTML; }
}

customElements.define('list-variants', ListVariants);
