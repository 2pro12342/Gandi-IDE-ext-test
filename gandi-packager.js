(function (globalScope) {
  'use strict';

  const PACKAGER_KEY = 'gandiPackager.settings.v1';
  const OVERLAY_ID = 'gandi-packager-overlay';
  const PANEL_ID = 'gandi-packager-panel';
  const STYLE_ID = 'gandi-packager-style';

  const DEFAULTS = {
    projectTitle: 'My Gandi Project',
    author: '',
    version: '1.0.0',
    packageId: 'com.example.gandiproject',
    description: 'Packaged with Gandi Packager',
    embedUrl: '',
    projectUrl: '',
    customExtensions: '',
    iconDataUrl: '',
    accent: '#7c4dff',
    background: '#0f1220',
    showToolbar: true,
    showReload: true,
    showFullscreen: true,
    showOpenProject: true,
    startFullscreen: false,
    htmlSourceMode: 'wrapper', // wrapper | pasted-html
    pastedHtml: '',
    width: '100vw',
    height: '100vh',
    outputFormat: 'HTML',
    includeInstallerPackager: false,
    windowWidth: 1280,
    windowHeight: 720,
    resizable: true,
    transparent: false,
    kiosk: false,
    allowResizeToWindow: true,
    notes: ''
  };

  const MENU_KEYS = [
    'projectTitle',
    'author',
    'version',
    'packageId',
    'description',
    'embedUrl',
    'projectUrl',
    'outputFormat',
    'accent',
    'background',
    'width',
    'height',
    'showToolbar',
    'showReload',
    'showFullscreen',
    'showOpenProject',
    'startFullscreen',
    'htmlSourceMode',
    'windowWidth',
    'windowHeight',
    'resizable',
    'transparent',
    'kiosk',
    'allowResizeToWindow',
    'includeInstallerPackager',
    'customExtensions',
    'iconDataUrl',
    'notes'
  ];

  function safeJSONParse(text, fallback) {
    try {
      return JSON.parse(text);
    } catch (e) {
      return fallback;
    }
  }

  function escapeHtml(text) {
    return String(text)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function sanitizeFileName(name) {
    return String(name || 'package')
      .replace(/[\\/:*?"<>|]+/g, '-')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function toBoolean(value) {
    if (typeof value === 'boolean') return value;
    const normalized = String(value).trim().toLowerCase();
    return ['true', '1', 'yes', 'on', 'enable', 'enabled'].includes(normalized);
  }

  function getScratchLike() {
    return globalScope.Scratch || {
      BlockType: {
        COMMAND: 'command',
        REPORTER: 'reporter',
        BOOLEAN: 'Boolean'
      },
      ArgumentType: {
        STRING: 'string',
        NUMBER: 'number'
      },
      extensions: {
        register() {}
      }
    };
  }

  const ScratchLike = getScratchLike();

  class GandiPackager {
    constructor(runtime) {
      this.runtime = runtime || null;
      this.settings = this.loadSettings();
      this.status = 'Ready';
      this.overlay = null;
      this.panel = null;
      this.boundEscHandler = this.handleEsc.bind(this);
      this._formatMessage = runtime && runtime.getFormatMessage
        ? runtime.getFormatMessage({
            en: {
              'GandiPackager.name': 'Gandi Packager',
              'GandiPackager.openGui': 'open Gandi Packager GUI',
              'GandiPackager.closeGui': 'close Gandi Packager GUI',
              'GandiPackager.download': 'download package as [FORMAT]',
              'GandiPackager.exportSettings': 'packager settings JSON',
              'GandiPackager.importSettings': 'import packager settings [JSON]',
              'GandiPackager.set': 'set packager [KEY] to [VALUE]',
              'GandiPackager.get': 'get packager [KEY]'
            }
          })
        : null;
    }

    formatMessage(id, fallback) {
      if (this._formatMessage) {
        return this._formatMessage({ id, default: fallback || id, description: id });
      }
      return fallback || id;
    }

    getInfo() {
      return {
        id: 'gandiPackager',
        name: this.formatMessage('GandiPackager.name', 'Gandi Packager'),
        color1: '#7c4dff',
        color2: '#6639ff',
        color3: '#4a23d4',
        blocks: [
          {
            opcode: 'openPackager',
            blockType: ScratchLike.BlockType.COMMAND,
            text: this.formatMessage('GandiPackager.openGui', 'open Gandi Packager GUI')
          },
          {
            opcode: 'closePackager',
            blockType: ScratchLike.BlockType.COMMAND,
            text: this.formatMessage('GandiPackager.closeGui', 'close Gandi Packager GUI')
          },
          {
            opcode: 'downloadPackage',
            blockType: ScratchLike.BlockType.COMMAND,
            text: this.formatMessage('GandiPackager.download', 'download package as [FORMAT]'),
            arguments: {
              FORMAT: {
                type: ScratchLike.ArgumentType.STRING,
                menu: 'formats',
                defaultValue: 'HTML'
              }
            }
          },
          {
            opcode: 'exportSettings',
            blockType: ScratchLike.BlockType.REPORTER,
            text: this.formatMessage('GandiPackager.exportSettings', 'packager settings JSON')
          },
          {
            opcode: 'importSettings',
            blockType: ScratchLike.BlockType.COMMAND,
            text: this.formatMessage('GandiPackager.importSettings', 'import packager settings [JSON]'),
            arguments: {
              JSON: {
                type: ScratchLike.ArgumentType.STRING,
                defaultValue: '{"projectTitle":"My Gandi Project"}'
              }
            }
          },
          {
            opcode: 'setSetting',
            blockType: ScratchLike.BlockType.COMMAND,
            text: this.formatMessage('GandiPackager.set', 'set packager [KEY] to [VALUE]'),
            arguments: {
              KEY: {
                type: ScratchLike.ArgumentType.STRING,
                menu: 'keys',
                defaultValue: 'projectTitle'
              },
              VALUE: {
                type: ScratchLike.ArgumentType.STRING,
                defaultValue: 'My Gandi Project'
              }
            }
          },
          {
            opcode: 'getSetting',
            blockType: ScratchLike.BlockType.REPORTER,
            text: this.formatMessage('GandiPackager.get', 'get packager [KEY]'),
            arguments: {
              KEY: {
                type: ScratchLike.ArgumentType.STRING,
                menu: 'keys',
                defaultValue: 'projectTitle'
              }
            }
          }
        ],
        menus: {
          formats: ['HTML', 'ZIP', 'Windows', 'Linux', 'macOS', 'Installer Packager'],
          keys: MENU_KEYS
        }
      };
    }

    loadSettings() {
      const saved = safeJSONParse(localStorage.getItem(PACKAGER_KEY), {});
      return Object.assign({}, DEFAULTS, saved);
    }

    saveSettings() {
      localStorage.setItem(PACKAGER_KEY, JSON.stringify(this.settings, null, 2));
    }

    openPackager() {
      this.showGui();
    }

    closePackager() {
      this.hideGui();
    }

    exportSettings() {
      return JSON.stringify(this.settings, null, 2);
    }

    importSettings(args) {
      const incoming = safeJSONParse(args.JSON, null);
      if (!incoming || typeof incoming !== 'object') {
        this.setStatus('Import failed: invalid JSON');
        return;
      }
      this.settings = Object.assign({}, DEFAULTS, incoming);
      this.saveSettings();
      this.refreshGuiValues();
      this.setStatus('Imported packager settings');
    }

    setSetting(args) {
      const key = String(args.KEY);
      if (!MENU_KEYS.includes(key)) return;
      this.settings[key] = this.castValueForKey(key, args.VALUE);
      this.saveSettings();
      this.refreshGuiValues();
      this.setStatus(`Updated ${key}`);
    }

    getSetting(args) {
      const key = String(args.KEY);
      const value = this.settings[key];
      if (typeof value === 'object') return JSON.stringify(value);
      return String(value ?? '');
    }

    async downloadPackage(args) {
      const format = String(args.FORMAT || this.settings.outputFormat || 'HTML');
      this.settings.outputFormat = format;
      this.saveSettings();

      if (format === 'HTML') {
        const html = this.buildHtmlShell();
        this.downloadText(`${sanitizeFileName(this.settings.projectTitle)}.html`, html, 'text/html;charset=utf-8');
        this.setStatus('Downloaded HTML package');
        return;
      }

      await this.downloadZipPackage(format);
    }

    castValueForKey(key, value) {
      if (['showToolbar', 'showReload', 'showFullscreen', 'showOpenProject', 'startFullscreen', 'includeInstallerPackager', 'resizable', 'transparent', 'kiosk', 'allowResizeToWindow'].includes(key)) {
        return toBoolean(value);
      }
      if (['windowWidth', 'windowHeight'].includes(key)) {
        return Number(value) || DEFAULTS[key];
      }
      return String(value);
    }

    setStatus(text) {
      this.status = text;
      const el = document.getElementById('gandi-packager-status');
      if (el) el.textContent = text;
    }

    handleEsc(event) {
      if (event.key === 'Escape') this.hideGui();
    }

    injectStyles() {
      if (document.getElementById(STYLE_ID)) return;
      const style = document.createElement('style');
      style.id = STYLE_ID;
      style.textContent = `
        #${OVERLAY_ID} {
          position: fixed;
          inset: 0;
          background: rgba(0, 0, 0, 0.6);
          z-index: 999998;
          backdrop-filter: blur(4px);
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 20px;
          font-family: Inter, system-ui, sans-serif;
        }
        #${PANEL_ID} {
          width: min(1100px, 96vw);
          height: min(760px, 94vh);
          background: #101524;
          color: white;
          border: 1px solid rgba(255,255,255,0.08);
          border-radius: 18px;
          box-shadow: 0 30px 80px rgba(0, 0, 0, 0.45);
          overflow: hidden;
          display: grid;
          grid-template-columns: 220px 1fr;
        }
        #${PANEL_ID} * { box-sizing: border-box; }
        .gp-sidebar {
          background: #0b1020;
          border-right: 1px solid rgba(255,255,255,0.06);
          padding: 18px;
          display: flex;
          flex-direction: column;
          gap: 10px;
        }
        .gp-brand {
          padding: 10px 12px;
          border-radius: 12px;
          background: linear-gradient(135deg, #7c4dff, #4ab7ff);
          color: white;
          font-weight: 700;
          font-size: 18px;
        }
        .gp-tab {
          border: 0;
          background: rgba(255,255,255,0.05);
          color: white;
          padding: 10px 12px;
          border-radius: 12px;
          text-align: left;
          cursor: pointer;
          transition: 0.15s ease;
        }
        .gp-tab:hover,
        .gp-tab.active {
          background: rgba(124,77,255,0.28);
        }
        .gp-main {
          display: grid;
          grid-template-rows: auto 1fr auto;
          min-width: 0;
        }
        .gp-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          padding: 18px 20px;
          border-bottom: 1px solid rgba(255,255,255,0.08);
          background: rgba(255,255,255,0.02);
        }
        .gp-title {
          font-size: 22px;
          font-weight: 700;
        }
        .gp-subtitle {
          color: rgba(255,255,255,0.68);
          font-size: 13px;
          margin-top: 4px;
        }
        .gp-actions {
          display: flex;
          gap: 8px;
          flex-wrap: wrap;
        }
        .gp-btn {
          border: 0;
          border-radius: 12px;
          padding: 10px 14px;
          font-weight: 600;
          cursor: pointer;
          background: rgba(255,255,255,0.08);
          color: white;
        }
        .gp-btn.primary {
          background: linear-gradient(135deg, #7c4dff, #4ab7ff);
        }
        .gp-content {
          overflow: auto;
          padding: 18px 20px 14px;
        }
        .gp-pane { display: none; }
        .gp-pane.active { display: block; }
        .gp-grid {
          display: grid;
          grid-template-columns: repeat(2, minmax(220px, 1fr));
          gap: 14px;
        }
        .gp-card {
          background: rgba(255,255,255,0.04);
          border: 1px solid rgba(255,255,255,0.07);
          border-radius: 16px;
          padding: 14px;
        }
        .gp-card.full { grid-column: 1 / -1; }
        .gp-label {
          display: block;
          margin-bottom: 8px;
          font-size: 13px;
          color: rgba(255,255,255,0.78);
        }
        .gp-input, .gp-select, .gp-textarea {
          width: 100%;
          border-radius: 12px;
          border: 1px solid rgba(255,255,255,0.1);
          background: rgba(0,0,0,0.24);
          color: white;
          padding: 10px 12px;
          outline: none;
        }
        .gp-textarea {
          min-height: 120px;
          resize: vertical;
        }
        .gp-row {
          display: flex;
          gap: 12px;
          align-items: center;
          flex-wrap: wrap;
        }
        .gp-checkbox {
          display: flex;
          gap: 8px;
          align-items: center;
          margin-top: 6px;
          color: rgba(255,255,255,0.9);
        }
        .gp-footer {
          border-top: 1px solid rgba(255,255,255,0.08);
          padding: 12px 20px;
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 10px;
          font-size: 13px;
          color: rgba(255,255,255,0.75);
          background: rgba(255,255,255,0.02);
        }
        .gp-note {
          font-size: 12px;
          line-height: 1.5;
          color: rgba(255,255,255,0.68);
          margin-top: 8px;
        }
        @media (max-width: 900px) {
          #${PANEL_ID} {
            grid-template-columns: 1fr;
            grid-template-rows: auto 1fr;
          }
          .gp-sidebar {
            border-right: 0;
            border-bottom: 1px solid rgba(255,255,255,0.06);
            flex-direction: row;
            overflow: auto;
          }
          .gp-grid { grid-template-columns: 1fr; }
        }
      `;
      document.head.appendChild(style);
    }

    showGui() {
      this.injectStyles();
      if (document.getElementById(OVERLAY_ID)) {
        this.refreshGuiValues();
        return;
      }

      const overlay = document.createElement('div');
      overlay.id = OVERLAY_ID;
      overlay.innerHTML = this.buildGuiMarkup();
      document.body.appendChild(overlay);
      this.overlay = overlay;
      this.panel = overlay.querySelector('#' + PANEL_ID);
      overlay.addEventListener('click', (event) => {
        if (event.target === overlay) this.hideGui();
      });
      document.addEventListener('keydown', this.boundEscHandler);
      this.bindGuiEvents();
      this.refreshGuiValues();
      this.setStatus('Packager opened');
    }

    hideGui() {
      const overlay = document.getElementById(OVERLAY_ID);
      if (overlay) overlay.remove();
      document.removeEventListener('keydown', this.boundEscHandler);
      this.overlay = null;
      this.panel = null;
      this.setStatus('Packager closed');
    }

    buildGuiMarkup() {
      return `
        <div id="${PANEL_ID}">
          <aside class="gp-sidebar">
            <div class="gp-brand">Gandi Packager</div>
            <button class="gp-tab active" data-tab="project">Project</button>
            <button class="gp-tab" data-tab="loader">Loader</button>
            <button class="gp-tab" data-tab="extensions">Extensions</button>
            <button class="gp-tab" data-tab="desktop">Desktop</button>
            <button class="gp-tab" data-tab="output">Output</button>
            <button class="gp-tab" data-tab="about">About</button>
          </aside>
          <section class="gp-main">
            <div class="gp-header">
              <div>
                <div class="gp-title">Gandi Packager Studio</div>
                <div class="gp-subtitle">Configure a wrapper, bundle starter files, and export HTML or packaging zips.</div>
              </div>
              <div class="gp-actions">
                <button class="gp-btn" data-action="autofill">Auto-fill</button>
                <button class="gp-btn" data-action="export-settings">Export JSON</button>
                <button class="gp-btn primary" data-action="download-current">Download</button>
                <button class="gp-btn" data-action="close">Close</button>
              </div>
            </div>
            <div class="gp-content">
              <div class="gp-pane active" data-pane="project">
                <div class="gp-grid">
                  <div class="gp-card">
                    <label class="gp-label">Project title</label>
                    <input class="gp-input" data-field="projectTitle" />
                  </div>
                  <div class="gp-card">
                    <label class="gp-label">Author</label>
                    <input class="gp-input" data-field="author" />
                  </div>
                  <div class="gp-card">
                    <label class="gp-label">Version</label>
                    <input class="gp-input" data-field="version" />
                  </div>
                  <div class="gp-card">
                    <label class="gp-label">Package / App ID</label>
                    <input class="gp-input" data-field="packageId" />
                  </div>
                  <div class="gp-card full">
                    <label class="gp-label">Description</label>
                    <textarea class="gp-textarea" data-field="description"></textarea>
                  </div>
                  <div class="gp-card full">
                    <label class="gp-label">Public project URL</label>
                    <input class="gp-input" data-field="projectUrl" placeholder="https://cocrea.world/@user/project" />
                    <div class="gp-note">Used by the wrapper toolbar and generated README.</div>
                  </div>
                  <div class="gp-card full">
                    <label class="gp-label">Embed / player URL</label>
                    <input class="gp-input" data-field="embedUrl" placeholder="https://cocrea.world/embed/..." />
                    <div class="gp-note">For wrapper mode, this is the URL loaded in the fullscreen iframe.</div>
                  </div>
                </div>
              </div>

              <div class="gp-pane" data-pane="loader">
                <div class="gp-grid">
                  <div class="gp-card">
                    <label class="gp-label">HTML source mode</label>
                    <select class="gp-select" data-field="htmlSourceMode">
                      <option value="wrapper">Wrapper around embed/player URL</option>
                      <option value="pasted-html">Use pasted full HTML</option>
                    </select>
                  </div>
                  <div class="gp-card">
                    <label class="gp-label">Output format</label>
                    <select class="gp-select" data-field="outputFormat">
                      <option>HTML</option>
                      <option>ZIP</option>
                      <option>Windows</option>
                      <option>Linux</option>
                      <option>macOS</option>
                      <option>Installer Packager</option>
                    </select>
                  </div>
                  <div class="gp-card">
                    <label class="gp-label">Accent color</label>
                    <input class="gp-input" data-field="accent" />
                  </div>
                  <div class="gp-card">
                    <label class="gp-label">Background color</label>
                    <input class="gp-input" data-field="background" />
                  </div>
                  <div class="gp-card">
                    <label class="gp-label">Width</label>
                    <input class="gp-input" data-field="width" />
                  </div>
                  <div class="gp-card">
                    <label class="gp-label">Height</label>
                    <input class="gp-input" data-field="height" />
                  </div>
                  <div class="gp-card full">
                    <label class="gp-checkbox"><input type="checkbox" data-field="showToolbar" /> Show toolbar</label>
                    <label class="gp-checkbox"><input type="checkbox" data-field="showReload" /> Show reload button</label>
                    <label class="gp-checkbox"><input type="checkbox" data-field="showFullscreen" /> Show fullscreen button</label>
                    <label class="gp-checkbox"><input type="checkbox" data-field="showOpenProject" /> Show “open project” button</label>
                    <label class="gp-checkbox"><input type="checkbox" data-field="startFullscreen" /> Start in fullscreen attempt</label>
                  </div>
                  <div class="gp-card full">
                    <label class="gp-label">Full HTML source (only used in “Use pasted full HTML” mode)</label>
                    <textarea class="gp-textarea" data-field="pastedHtml" placeholder="Paste exported / custom full HTML here..."></textarea>
                  </div>
                </div>
              </div>

              <div class="gp-pane" data-pane="extensions">
                <div class="gp-grid">
                  <div class="gp-card full">
                    <label class="gp-label">Custom extension URLs (one per line)</label>
                    <textarea class="gp-textarea" data-field="customExtensions" placeholder="https://example.com/ext1.js&#10;https://example.com/ext2.js"></textarea>
                    <div class="gp-note">These are written into the generated manifest and README so your package keeps a record of required custom extensions.</div>
                  </div>
                  <div class="gp-card full">
                    <label class="gp-label">App icon Data URL (optional)</label>
                    <textarea class="gp-textarea" data-field="iconDataUrl" placeholder="data:image/png;base64,..."></textarea>
                  </div>
                  <div class="gp-card full">
                    <label class="gp-label">Notes</label>
                    <textarea class="gp-textarea" data-field="notes" placeholder="Anything else you want stored in the package manifest..."></textarea>
                  </div>
                </div>
              </div>

              <div class="gp-pane" data-pane="desktop">
                <div class="gp-grid">
                  <div class="gp-card">
                    <label class="gp-label">Window width</label>
                    <input class="gp-input" data-field="windowWidth" type="number" />
                  </div>
                  <div class="gp-card">
                    <label class="gp-label">Window height</label>
                    <input class="gp-input" data-field="windowHeight" type="number" />
                  </div>
                  <div class="gp-card full">
                    <label class="gp-checkbox"><input type="checkbox" data-field="resizable" /> Resizable window</label>
                    <label class="gp-checkbox"><input type="checkbox" data-field="transparent" /> Transparent window</label>
                    <label class="gp-checkbox"><input type="checkbox" data-field="kiosk" /> Kiosk mode</label>
                    <label class="gp-checkbox"><input type="checkbox" data-field="allowResizeToWindow" /> Auto fit iframe to window</label>
                    <label class="gp-checkbox"><input type="checkbox" data-field="includeInstallerPackager" /> Include installer packager config files</label>
                  </div>
                </div>
              </div>

              <div class="gp-pane" data-pane="output">
                <div class="gp-grid">
                  <div class="gp-card full">
                    <div style="font-weight:700; margin-bottom:8px;">What each export makes</div>
                    <div class="gp-note">
                      HTML = one HTML file.<br>
                      ZIP = starter web app bundle with index.html, manifest.json, package.json, and README.<br>
                      Windows / Linux / macOS = NW.js style starter bundle ZIP with platform notes.<br>
                      Installer Packager = ZIP with starter app files plus installer/builder config examples.
                    </div>
                  </div>
                  <div class="gp-card full">
                    <button class="gp-btn primary" data-download="HTML">Download HTML</button>
                    <button class="gp-btn" data-download="ZIP">Download ZIP</button>
                    <button class="gp-btn" data-download="Windows">Download Windows bundle</button>
                    <button class="gp-btn" data-download="Linux">Download Linux bundle</button>
                    <button class="gp-btn" data-download="macOS">Download macOS bundle</button>
                    <button class="gp-btn" data-download="Installer Packager">Download installer bundle</button>
                  </div>
                </div>
              </div>

              <div class="gp-pane" data-pane="about">
                <div class="gp-grid">
                  <div class="gp-card full">
                    <div style="font-weight:700; margin-bottom:10px;">About this starter extension</div>
                    <div class="gp-note">
                      This extension is built as a custom Gandi extension starter. It provides an editor GUI, package settings storage,
                      HTML wrapper generation, and ZIP bundle exports. It records custom extension URLs in the package manifest so your bundle keeps track of them.
                    </div>
                    <div class="gp-note">
                      For true native .exe / macOS app / Linux app compilation, you still need a desktop runtime or build tool such as NW.js / Electron outside the extension.
                      The generated desktop bundles are starter packages and config files to speed that up.
                    </div>
                  </div>
                </div>
              </div>
            </div>
            <div class="gp-footer">
              <div id="gandi-packager-status">Ready</div>
              <div>Esc closes the window</div>
            </div>
          </section>
        </div>
      `;
    }

    bindGuiEvents() {
      const overlay = document.getElementById(OVERLAY_ID);
      if (!overlay) return;

      overlay.querySelectorAll('.gp-tab').forEach((button) => {
        button.addEventListener('click', () => this.switchTab(button.dataset.tab));
      });

      overlay.querySelectorAll('[data-action="close"]').forEach((btn) => {
        btn.addEventListener('click', () => this.hideGui());
      });

      overlay.querySelectorAll('[data-action="autofill"]').forEach((btn) => {
        btn.addEventListener('click', () => this.autofill());
      });

      overlay.querySelectorAll('[data-action="export-settings"]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.downloadText(`${sanitizeFileName(this.settings.projectTitle)}-packager-settings.json`, this.exportSettings(), 'application/json;charset=utf-8');
          this.setStatus('Exported settings JSON');
        });
      });

      overlay.querySelectorAll('[data-action="download-current"]').forEach((btn) => {
        btn.addEventListener('click', () => this.downloadPackage({ FORMAT: this.settings.outputFormat }));
      });

      overlay.querySelectorAll('[data-download]').forEach((btn) => {
        btn.addEventListener('click', () => this.downloadPackage({ FORMAT: btn.dataset.download }));
      });

      overlay.querySelectorAll('[data-field]').forEach((el) => {
        const field = el.dataset.field;
        const handler = () => {
          if (el.type === 'checkbox') this.settings[field] = !!el.checked;
          else if (el.type === 'number') this.settings[field] = Number(el.value) || 0;
          else this.settings[field] = el.value;
          this.saveSettings();
        };
        el.addEventListener('input', handler);
        el.addEventListener('change', handler);
      });
    }

    switchTab(tabName) {
      const overlay = document.getElementById(OVERLAY_ID);
      if (!overlay) return;
      overlay.querySelectorAll('.gp-tab').forEach((btn) => btn.classList.toggle('active', btn.dataset.tab === tabName));
      overlay.querySelectorAll('.gp-pane').forEach((pane) => pane.classList.toggle('active', pane.dataset.pane === tabName));
    }

    refreshGuiValues() {
      const overlay = document.getElementById(OVERLAY_ID);
      if (!overlay) return;
      overlay.querySelectorAll('[data-field]').forEach((el) => {
        const field = el.dataset.field;
        const value = this.settings[field];
        if (el.type === 'checkbox') el.checked = !!value;
        else el.value = value ?? '';
      });
      const status = overlay.querySelector('#gandi-packager-status');
      if (status) status.textContent = this.status;
    }

    autofill() {
      if (!this.settings.projectTitle || this.settings.projectTitle === DEFAULTS.projectTitle) {
        this.settings.projectTitle = document.title ? document.title.replace(/\s*-\s*Gandi.*$/i, '').trim() || DEFAULTS.projectTitle : DEFAULTS.projectTitle;
      }
      if (!this.settings.projectUrl && location.href) {
        this.settings.projectUrl = location.href;
      }
      this.saveSettings();
      this.refreshGuiValues();
      this.setStatus('Auto-filled project title / URL from page');
    }

    getExtensionList() {
      return String(this.settings.customExtensions || '')
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean);
    }

    buildManifest(format) {
      return {
        name: this.settings.projectTitle,
        author: this.settings.author,
        version: this.settings.version,
        id: this.settings.packageId,
        description: this.settings.description,
        format,
        exportedAt: new Date().toISOString(),
        publicProjectUrl: this.settings.projectUrl,
        embedUrl: this.settings.embedUrl,
        customExtensions: this.getExtensionList(),
        iconDataUrl: this.settings.iconDataUrl || '',
        notes: this.settings.notes || '',
        loader: {
          showToolbar: !!this.settings.showToolbar,
          showReload: !!this.settings.showReload,
          showFullscreen: !!this.settings.showFullscreen,
          showOpenProject: !!this.settings.showOpenProject,
          startFullscreen: !!this.settings.startFullscreen,
          width: this.settings.width,
          height: this.settings.height,
          mode: this.settings.htmlSourceMode
        },
        desktop: {
          width: Number(this.settings.windowWidth) || 1280,
          height: Number(this.settings.windowHeight) || 720,
          resizable: !!this.settings.resizable,
          transparent: !!this.settings.transparent,
          kiosk: !!this.settings.kiosk,
          allowResizeToWindow: !!this.settings.allowResizeToWindow,
          includeInstallerPackager: !!this.settings.includeInstallerPackager
        }
      };
    }

    buildHtmlShell() {
      const s = this.settings;
      const title = escapeHtml(s.projectTitle);
      const projectLink = escapeHtml(s.projectUrl || '#');
      const embedUrl = escapeHtml(s.embedUrl || s.projectUrl || 'about:blank');
      const accent = escapeHtml(s.accent);
      const bg = escapeHtml(s.background);
      const width = escapeHtml(s.width || '100vw');
      const height = escapeHtml(s.height || '100vh');

      if (s.htmlSourceMode === 'pasted-html' && String(s.pastedHtml).trim()) {
        return String(s.pastedHtml);
      }

      return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${title}</title>
  <style>
    :root { --accent: ${accent}; --bg: ${bg}; }
    * { box-sizing: border-box; }
    html, body { margin: 0; width: 100%; height: 100%; background: var(--bg); font-family: Inter, system-ui, sans-serif; color: white; }
    body { overflow: hidden; }
    #toolbar {
      position: fixed; left: 0; right: 0; top: 0; height: 52px; display: ${s.showToolbar ? 'flex' : 'none'};
      align-items: center; gap: 10px; padding: 10px 12px; background: rgba(0,0,0,0.45); backdrop-filter: blur(8px); z-index: 10;
      border-bottom: 1px solid rgba(255,255,255,0.08);
    }
    #toolbar .title { font-weight: 700; margin-right: auto; }
    #toolbar button, #toolbar a {
      border: 0; border-radius: 10px; padding: 8px 12px; cursor: pointer; text-decoration: none;
      background: rgba(255,255,255,0.1); color: white; font-weight: 600;
    }
    #toolbar .primary { background: linear-gradient(135deg, var(--accent), #4ab7ff); }
    #player {
      position: absolute; inset: ${s.showToolbar ? '52px 0 0 0' : '0'};
      width: 100%; height: calc(100% - ${s.showToolbar ? '52px' : '0px'});
      display: grid; place-items: center;
    }
    iframe {
      width: ${width}; height: ${height}; border: 0; background: #000;
      ${s.allowResizeToWindow ? 'max-width: 100%; max-height: 100%;' : ''}
    }
  </style>
</head>
<body>
  <div id="toolbar">
    <div class="title">${title}</div>
    ${s.showReload ? '<button id="reloadBtn">Reload</button>' : ''}
    ${s.showFullscreen ? '<button id="fullscreenBtn" class="primary">Fullscreen</button>' : ''}
    ${s.showOpenProject ? `<a href="${projectLink}" target="_blank" rel="noopener noreferrer">Open project</a>` : ''}
  </div>
  <div id="player">
    <iframe id="gameFrame" src="${embedUrl}" allow="autoplay; fullscreen; clipboard-write; encrypted-media; picture-in-picture" allowfullscreen></iframe>
  </div>
  <script>
    const frame = document.getElementById('gameFrame');
    const reloadBtn = document.getElementById('reloadBtn');
    const fullscreenBtn = document.getElementById('fullscreenBtn');
    if (reloadBtn) reloadBtn.addEventListener('click', () => { frame.src = frame.src; });
    if (fullscreenBtn) fullscreenBtn.addEventListener('click', async () => {
      const target = document.getElementById('player');
      if (!document.fullscreenElement) {
        try { await target.requestFullscreen(); } catch (e) {}
      } else {
        try { await document.exitFullscreen(); } catch (e) {}
      }
    });
    ${s.startFullscreen ? `setTimeout(() => { const btn = document.getElementById('fullscreenBtn'); if (btn) btn.click(); }, 600);` : ''}
  </script>
</body>
</html>`;
    }

    buildPackageJson() {
      return JSON.stringify({
        name: sanitizeFileName(this.settings.projectTitle).toLowerCase().replace(/\s+/g, '-'),
        main: 'index.html',
        version: this.settings.version,
        description: this.settings.description,
        window: {
          title: this.settings.projectTitle,
          width: Number(this.settings.windowWidth) || 1280,
          height: Number(this.settings.windowHeight) || 720,
          resizable: !!this.settings.resizable,
          transparent: !!this.settings.transparent,
          kiosk: !!this.settings.kiosk
        }
      }, null, 2);
    }

    buildElectronBuilderConfig(platformLabel) {
      return JSON.stringify({
        appId: this.settings.packageId,
        productName: this.settings.projectTitle,
        directories: { output: 'dist' },
        files: ['index.html', 'manifest.json', 'extensions.json'],
        win: platformLabel === 'Windows' ? { target: ['nsis', 'portable'] } : undefined,
        linux: platformLabel === 'Linux' ? { target: ['AppImage', 'tar.gz'] } : undefined,
        mac: platformLabel === 'macOS' ? { target: ['dmg', 'zip'] } : undefined
      }, null, 2);
    }

    buildReadme(format) {
      const projectUrl = this.settings.projectUrl || '(not set)';
      const embedUrl = this.settings.embedUrl || '(not set)';
      const extensions = this.getExtensionList();
      return [
        `${this.settings.projectTitle}`,
        ''.padEnd(this.settings.projectTitle.length, '='),
        '',
        `Format: ${format}`,
        `Version: ${this.settings.version}`,
        `Author: ${this.settings.author || 'Unknown'}`,
        '',
        'Contents',
        '--------',
        '- index.html : loader / wrapper or pasted full HTML',
        '- manifest.json : stored packager settings and metadata',
        '- extensions.json : custom extension URLs used by the project',
        '- package.json : NW.js style starter config',
        '- electron-builder.json : starter builder config',
        '',
        'Project links',
        '-------------',
        `Project URL: ${projectUrl}`,
        `Embed URL: ${embedUrl}`,
        '',
        'Custom extensions',
        '-----------------',
        ...(extensions.length ? extensions.map((url) => `- ${url}`) : ['- none listed']),
        '',
        'Notes',
        '-----',
        this.settings.notes || 'No notes.',
        '',
        'Desktop packaging',
        '-----------------',
        'This bundle is a starter package. To make a true Windows EXE, Linux app, or macOS app, use a desktop runtime / builder outside the extension (for example NW.js or Electron tooling).'
      ].join('\n');
    }

    async ensureJSZip() {
      if (globalScope.JSZip) return globalScope.JSZip;
      await new Promise((resolve, reject) => {
        const existing = document.querySelector('script[data-gandi-packager-jszip="1"]');
        if (existing) {
          existing.addEventListener('load', () => resolve(), { once: true });
          existing.addEventListener('error', () => reject(new Error('Failed to load JSZip')), { once: true });
          return;
        }
        const script = document.createElement('script');
        script.src = 'https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js';
        script.async = true;
        script.dataset.gandiPackagerJszip = '1';
        script.onload = () => resolve();
        script.onerror = () => reject(new Error('Failed to load JSZip'));
        document.head.appendChild(script);
      });
      return globalScope.JSZip;
    }

    async downloadZipPackage(format) {
      this.setStatus(`Preparing ${format} bundle...`);
      const JSZipRef = await this.ensureJSZip();
      const zip = new JSZipRef();
      const normalizedFormat = format === 'Installer Packager' ? 'Windows' : format;
      const manifest = this.buildManifest(format);
      const html = this.buildHtmlShell();

      zip.file('index.html', html);
      zip.file('manifest.json', JSON.stringify(manifest, null, 2));
      zip.file('extensions.json', JSON.stringify({ customExtensions: this.getExtensionList() }, null, 2));
      zip.file('package.json', this.buildPackageJson());
      zip.file('README.txt', this.buildReadme(format));
      zip.file('electron-builder.json', this.buildElectronBuilderConfig(normalizedFormat));

      if (this.settings.includeInstallerPackager || format === 'Installer Packager') {
        zip.file('installer-notes.txt', [
          'Installer Packager Starter',
          '=========================',
          '',
          'This file is a starter note for bundling your exported package with a desktop installer tool.',
          'Suggested flow:',
          '1. Place these files into an NW.js or Electron project.',
          '2. Use the included electron-builder.json as a starting point.',
          '3. Build with your desktop toolchain on the target platform.'
        ].join('\n'));
      }

      if (this.settings.iconDataUrl && /^data:/i.test(this.settings.iconDataUrl)) {
        zip.file('icon-data-url.txt', this.settings.iconDataUrl);
      }

      const blob = await zip.generateAsync({ type: 'blob' });
      const name = `${sanitizeFileName(this.settings.projectTitle)}-${sanitizeFileName(format)}.zip`;
      this.downloadBlob(name, blob);
      this.setStatus(`Downloaded ${format} bundle`);
    }

    downloadText(name, text, mime) {
      this.downloadBlob(name, new Blob([text], { type: mime || 'text/plain;charset=utf-8' }));
    }

    downloadBlob(name, blob) {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    }
  }

  if (typeof globalScope.window !== 'undefined') {
    globalScope.window.tempExt = {
      Extension: GandiPackager,
      info: {
        name: 'Gandi Packager',
        description: 'Editor GUI + HTML/ZIP/desktop starter exporter for Gandi IDE projects.',
        extensionId: 'gandiPackager',
        collaborator: 'Custom starter extension'
      },
      l10n: {
        en: {
          'GandiPackager.name': 'Gandi Packager'
        }
      }
    };
  }

  if (typeof ScratchLike !== 'undefined' && ScratchLike.extensions && ScratchLike.extensions.register) {
    try {
      ScratchLike.extensions.register(new GandiPackager(globalScope.vm && globalScope.vm.runtime ? globalScope.vm.runtime : null));
    } catch (error) {
      console.error('Gandi Packager registration error:', error);
    }
  }
})(typeof window !== 'undefined' ? window : globalThis);
