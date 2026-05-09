// Dev web component for /hackathon/api/promote-claim-to-primary.
class PromoteClaimToPrimary extends HTMLElement {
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
          --color-accent: var(--accent-blue, ${isDark ? '#58a6ff' : '#007bff'});
          --color-accent-green: var(--accent-green, ${isDark ? '#3fb950' : '#28a745'});
          --color-accent-red: var(--accent-red, ${isDark ? '#f85149' : '#dc3545'});
          color: var(--color-text-primary); background: transparent;
        }
        h2 { margin: 0 0 16px 0; }
        .row { display: flex; flex-direction: column; gap: 4px; margin-bottom: 12px; }
        label { font-weight: 600; font-size: 13px; }
        input, textarea { width: 100%; padding: 8px 10px; box-sizing: border-box;
          background: var(--color-bg); border: 1px solid var(--color-border);
          color: var(--color-text-primary); border-radius: 4px; font: inherit; }
        textarea { min-height: 70px; resize: vertical; }
        input:focus, textarea:focus { outline: none; border-color: var(--color-accent); }
        .buttons { display: flex; gap: 8px; margin-top: 12px; }
        button { padding: 10px 16px; border: none; border-radius: 4px;
          background: var(--color-accent-green); color: #fff; cursor: pointer; font-weight: 500; }
        button.secondary { background: var(--color-accent); }
        .result { margin-top: 16px; padding: 12px; border-radius: 4px;
          background: var(--color-bg-secondary); border: 1px solid var(--color-border);
          display: none; }
        .result.error { border-color: var(--color-accent-red);
          background: color-mix(in srgb, var(--color-accent-red) 15%, var(--color-bg)); }
        .result pre { margin: 0; white-space: pre-wrap; font-family: Monaco, Menlo, Consolas, monospace;
          font-size: 12px; }
      </style>

      <h2>promote-claim-to-primary</h2>
      <div class="row">
        <label for="claim-id">claim_id (UUID — must be active and non-primary)</label>
        <input id="claim-id" type="text" placeholder="550e8400-e29b-41d4-a716-446655440000">
      </div>
      <div class="row">
        <label for="reason">reason (optional, audit)</label>
        <textarea id="reason" placeholder="Why this claim is being promoted"></textarea>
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
    const claimId = this.shadowRoot.getElementById('claim-id').value.trim();
    const reason = this.shadowRoot.getElementById('reason').value.trim();
    if (!claimId) return this.show('claim_id is required', true);

    const headers = { 'Content-Type': 'application/json' };
    if (this.dir) headers['X-Working-Directory'] = this.dir;
    if (asAgent) headers['X-Agent-Id'] = 'web-component-dev';

    this.show('Promoting...', false);
    try {
      const resp = await fetch('/hackathon/api/promote-claim-to-primary', {
        method: 'POST', headers, credentials: 'include',
        body: JSON.stringify({ claim_id: claimId, reason: reason || undefined }),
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

  show(msg, isError) {
    const result = this.shadowRoot.getElementById('result');
    result.style.display = 'block';
    result.className = `result${isError ? ' error' : ''}`;
    this.shadowRoot.getElementById('result-pre').textContent = msg;
  }
}

customElements.define('promote-claim-to-primary', PromoteClaimToPrimary);
