// Dev web component for /hackathon/api/upload-startup-asset.
// Reads the file as base64 client-side, posts JSON. Two submit buttons:
// "Run as agent" sets X-Agent-Id; "Run as API" omits it.
class UploadStartupAsset extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
  }
  static get observedAttributes() { return ['dir', 'theme']; }
  connectedCallback() { this.render(); this.bind(); }
  attributeChangedCallback(_, oldV, newV) { if (oldV !== newV) { this.render(); this.bind(); } }
  get dir() { return this.getAttribute('dir') || ''; }
  get theme() { return this.getAttribute('theme') || ''; }

  render() {
    const isDark = this.theme === 'dark' ||
      document.documentElement.style.colorScheme === 'dark' ||
      window.matchMedia('(prefers-color-scheme: dark)').matches;

    this.shadowRoot.innerHTML = `
      <style>
        :host {
          display: block;
          font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
          max-width: 720px; padding: 20px;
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
        h2 { margin: 0 0 16px 0; }
        .row { display: flex; flex-direction: column; gap: 4px; margin-bottom: 12px; }
        label { font-weight: 600; font-size: 13px; }
        input, select { width: 100%; padding: 8px 10px; box-sizing: border-box;
          background: var(--color-bg); border: 1px solid var(--color-border);
          color: var(--color-text-primary); border-radius: 4px; font: inherit; }
        input:focus, select:focus { outline: none; border-color: var(--color-accent); }
        .buttons { display: flex; gap: 8px; margin-top: 12px; }
        button { padding: 10px 16px; border: none; border-radius: 4px;
          background: var(--color-accent-green); color: #fff; cursor: pointer; font-weight: 500; }
        button.secondary { background: var(--color-accent); }
        button:disabled { opacity: 0.5; cursor: not-allowed; }
        .result { margin-top: 16px; padding: 12px; border-radius: 4px;
          background: var(--color-bg-secondary); border: 1px solid var(--color-border);
          display: none; }
        .result.error { border-color: var(--color-accent-red);
          background: color-mix(in srgb, var(--color-accent-red) 15%, var(--color-bg)); }
        .result pre { margin: 0; white-space: pre-wrap; font-family: Monaco, Menlo, Consolas, monospace;
          font-size: 12px; }
      </style>

      <h2>upload-startup-asset</h2>
      <div class="row">
        <label for="startup-id">startup_id</label>
        <input id="startup-id" type="text" placeholder="alcomy">
      </div>
      <div class="row">
        <label for="asset-type">asset_type</label>
        <select id="asset-type">
          <option value="logo">logo</option>
          <option value="photo">photo</option>
        </select>
      </div>
      <div class="row">
        <label for="file-input">image file (PNG / JPEG / WebP, max 5 MB)</label>
        <input id="file-input" type="file" accept="image/png,image/jpeg,image/webp">
      </div>
      <div class="buttons">
        <button id="submit-agent" class="secondary">Run as agent</button>
        <button id="submit-api">Run as API</button>
      </div>
      <div id="result" class="result"><pre id="result-pre"></pre></div>
    `;
  }

  bind() {
    const $ = (id) => this.shadowRoot.getElementById(id);
    $('submit-agent').addEventListener('click', () => this.submit(true));
    $('submit-api').addEventListener('click', () => this.submit(false));
  }

  async submit(asAgent) {
    const $ = (id) => this.shadowRoot.getElementById(id);
    const startupId = $('startup-id').value.trim();
    const assetType = $('asset-type').value;
    const file = $('file-input').files[0];
    if (!startupId) return this.show('startup_id is required', true);
    if (!file) return this.show('Pick a file first', true);

    const data = await this.fileToBase64(file);
    const body = {
      startup_id: startupId,
      asset_type: assetType,
      filename: file.name,
      content_type: file.type,
      data,
    };

    const headers = { 'Content-Type': 'application/json' };
    if (this.dir) headers['X-Working-Directory'] = this.dir;
    if (asAgent) headers['X-Agent-Id'] = 'web-component-dev';

    this.show('Uploading...', false);
    try {
      const resp = await fetch('/hackathon/api/upload-startup-asset', {
        method: 'POST', headers, credentials: 'include', body: JSON.stringify(body),
      });
      const ct = resp.headers.get('content-type') || '';
      const text = ct.includes('application/json')
        ? JSON.stringify(await resp.json(), null, 2)
        : await resp.text();
      this.show(`HTTP ${resp.status}\n\n${text}`, !resp.ok);
    } catch (e) {
      this.show(`Request failed: ${e.message}`, true);
    }
  }

  fileToBase64(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = reader.result; // data:<type>;base64,XXXX
        const idx = result.indexOf(',');
        resolve(idx >= 0 ? result.slice(idx + 1) : result);
      };
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(file);
    });
  }

  show(msg, isError) {
    const result = this.shadowRoot.getElementById('result');
    result.style.display = 'block';
    result.className = `result${isError ? ' error' : ''}`;
    this.shadowRoot.getElementById('result-pre').textContent = msg;
  }
}

customElements.define('upload-startup-asset', UploadStartupAsset);
