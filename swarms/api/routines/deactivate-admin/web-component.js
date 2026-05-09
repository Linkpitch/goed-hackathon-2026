class DeactivateAdmin extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
  }

  static get observedAttributes() { return ['dir', 'theme']; }
  connectedCallback() { this.render(); this.setupEventListeners(); }
  attributeChangedCallback(name, oldValue, newValue) { if (oldValue !== newValue) this.render(); }

  get dir() { return this.getAttribute('dir') || ''; }
  get theme() { return this.getAttribute('theme') || ''; }

  async callApi(payload) {
    const headers = { 'Content-Type': 'application/json' };
    if (this.dir) headers['X-Working-Directory'] = this.dir;
    const response = await fetch('/hackathon/api/deactivate-admin', {
      method: 'POST', headers, body: JSON.stringify(payload),
    });
    return { status: response.status, data: await response.json() };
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
          max-width: 900px; padding: 20px;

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
        h2 { margin-top: 0; }
        p.note { color: var(--color-text-muted); font-size: 13px; margin-top: -4px; }
        label { display: block; margin: 14px 0 5px; font-weight: 600; }
        input { width: 100%; padding: 10px; box-sizing: border-box;
          background: var(--color-bg);
          border: 1px solid var(--color-border);
          color: var(--color-text-primary);
          border-radius: 4px;
          font-family: 'Monaco', 'Menlo', 'Consolas', monospace; font-size: 13px; }
        input::placeholder { color: var(--color-text-muted); }
        input:focus { outline: none; border-color: var(--color-accent);
          box-shadow: 0 0 0 2px color-mix(in srgb, var(--color-accent) 25%, transparent); }
        button { background: var(--color-accent-red); color: #fff; border: none;
          padding: 10px 20px; border-radius: 4px; font-size: 15px; cursor: pointer; font-weight: 500; margin-top: 14px; }
        button:hover { filter: brightness(1.1); }
        button:disabled { background: var(--color-bg-tertiary); color: var(--color-text-muted); cursor: not-allowed; filter: none; }
        .result { margin-top: 20px; padding: 15px; border-radius: 4px;
          background: var(--color-bg-secondary); border: 1px solid var(--color-border); }
        .result.error {
          background: color-mix(in srgb, var(--color-accent-red) 15%, var(--color-bg));
          border-color: var(--color-accent-red); color: var(--color-accent-red); }
        .result.success {
          background: color-mix(in srgb, var(--color-accent-green) 15%, var(--color-bg));
          border-color: var(--color-accent-green); }
        pre { margin: 0; white-space: pre-wrap; word-wrap: break-word;
          font-family: 'Monaco', 'Menlo', 'Consolas', monospace; font-size: 13px;
          color: var(--color-text-primary); }
      </style>

      <h2>deactivate-admin</h2>
      <p class="note">Admin-only. Refuses to deactivate the last active admin.</p>
      <label for="user_id">user_id (UUID)</label>
      <input type="text" id="user_id" placeholder="550e8400-e29b-41d4-a716-446655440000">
      <button id="submitBtn">Deactivate</button>
      <div id="result" class="result" style="display: none;"></div>
    `;
  }

  setupEventListeners() {
    this.shadowRoot.getElementById('submitBtn').addEventListener('click', () => this.submit());
  }

  async submit() {
    const userId = this.shadowRoot.getElementById('user_id').value.trim();
    if (!userId) return this.showError('user_id is required');
    const result = this.shadowRoot.getElementById('result');
    result.style.display = 'block'; result.className = 'result';
    result.innerHTML = '<pre>Loading...</pre>';
    try {
      const r = await this.callApi({ user_id: userId });
      const text = JSON.stringify(r.data, null, 2);
      result.className = r.status >= 200 && r.status < 300 ? 'result success' : 'result error';
      result.innerHTML = `<pre>${this.escapeHtml(`HTTP ${r.status}\n${text}`)}</pre>`;
    } catch (e) {
      this.showError(`Request failed: ${e.message}`);
    }
  }

  showError(msg) {
    const r = this.shadowRoot.getElementById('result');
    r.className = 'result error';
    r.innerHTML = `<pre>${this.escapeHtml(msg)}</pre>`;
    r.style.display = 'block';
  }

  escapeHtml(text) { const d = document.createElement('div'); d.textContent = text; return d.innerHTML; }
}

customElements.define('deactivate-admin', DeactivateAdmin);
