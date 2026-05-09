// Dev web component for /hackathon/api/update-resource.

class UpdateResource extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
  }
  static get observedAttributes() { return ['dir', 'theme']; }
  connectedCallback() { this.render(); this.bind(); }
  attributeChangedCallback(n, o, v) { if (o !== v) this.render(); }
  get dir() { return this.getAttribute('dir') || ''; }
  get theme() { return this.getAttribute('theme') || ''; }

  // Notes on the new resource shape (post-2026-05 model):
  //   - key_offerings is jsonb: an array of { text, when? } objects.
  //     `when` is an open predicate object — null/absent means "always".
  //     Shorthand keys used in `when`: stage, industry, demographics, goals.
  //   - goals_served is a text[] from a closed 13-value vocabulary (see
  //     /hackathon/resource model).
  //   - industry_focus accepts "retail-ecommerce" and "service-trades".
  //   - verification_status is now [verified, inferred] only.
  static get TEMPLATE_PAYLOAD() {
    return {
      id: "2543",
      verification_status: "verified",
      verification_notes: "Confirmed against the resource's own /apply page.",
      industry_focus: ["retail-ecommerce", "service-trades"],
      goals_served: ["find-customers", "hire-and-train"],
      key_offerings: [
        { text: "Free job posting and candidate search" },
        {
          text: "Cohort-based 12-week program",
          when: { stage: ["growth", "late"] }
        }
      ],
      tags: ["women-owned", "first-time-founder"]
    };
  }

  render() {
    const isDark = this.theme === 'dark' ||
      document.documentElement.style.colorScheme === 'dark' ||
      window.matchMedia('(prefers-color-scheme: dark)').matches;
    const initial = JSON.stringify(UpdateResource.TEMPLATE_PAYLOAD, null, 2);
    this.shadowRoot.innerHTML = `
      <style>
        :host {
          display: block; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
          max-width: 800px; padding: 20px;
          --color-bg: var(--bg-primary, ${isDark ? '#0d1117' : '#ffffff'});
          --color-bg-secondary: var(--bg-secondary, ${isDark ? '#161b22' : '#f6f8fa'});
          --color-border: var(--border-color, ${isDark ? '#30363d' : '#e1e4e8'});
          --color-text-primary: var(--text-primary, ${isDark ? '#c9d1d9' : '#24292e'});
          --color-accent-green: var(--accent-green, ${isDark ? '#3fb950' : '#28a745'});
          --color-accent-red: var(--accent-red, ${isDark ? '#f85149' : '#dc3545'});
          color: var(--color-text-primary); background: transparent;
        }
        h2 { margin-top: 0; }
        label { display: block; font-weight: 600; margin: 8px 0 4px; font-size: 13px; }
        textarea { width: 100%; min-height: 220px; padding: 8px; box-sizing: border-box;
          background: var(--color-bg); border: 1px solid var(--color-border);
          color: var(--color-text-primary); border-radius: 4px;
          font-family: 'Monaco', 'Menlo', monospace; font-size: 12px; }
        button { background: var(--color-accent-green); color: #fff; border: none;
          padding: 10px 16px; border-radius: 4px; cursor: pointer; font-weight: 500; margin-top: 12px; }
        .result { margin-top: 12px; padding: 12px; border-radius: 4px;
          background: var(--color-bg-secondary); border: 1px solid var(--color-border); }
        .result.error { border-color: var(--color-accent-red); }
        pre { margin: 0; white-space: pre-wrap; font-family: 'Monaco', 'Menlo', monospace; font-size: 12px; }
      </style>

      <h2>update-resource</h2>
      <label>JSON patch payload (must include id)</label>
      <textarea id="payload">${this.escape(initial)}</textarea>
      <button id="run">Apply update</button>
      <div id="result" class="result" style="display: none;"></div>
    `;
  }

  bind() {
    this.shadowRoot.getElementById('run').addEventListener('click', () => this.submit());
  }

  async submit() {
    const $ = (id) => this.shadowRoot.getElementById(id);
    const result = $('result');
    result.style.display = 'block'; result.className = 'result';
    result.innerHTML = '<pre>Loading...</pre>';
    let body;
    try {
      body = JSON.parse($('payload').value);
    } catch (e) {
      result.className = 'result error';
      result.innerHTML = `<pre>Invalid JSON: ${this.escape(e.message)}</pre>`;
      return;
    }
    try {
      const headers = { 'Content-Type': 'application/json' };
      if (this.dir) headers['X-Working-Directory'] = this.dir;
      const r = await fetch('/hackathon/api/update-resource', {
        method: 'POST', headers, body: JSON.stringify(body),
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

customElements.define('update-resource', UpdateResource);
