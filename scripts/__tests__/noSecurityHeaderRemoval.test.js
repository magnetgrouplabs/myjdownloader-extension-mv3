/**
 * Policy guard: nothing the extension ships may remove or change a site's
 * Content-Security-Policy or any other security response header.
 * Scans the files that go into the release package (see release.yml),
 * except vendor/ (third-party libraries) and test folders.
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const SHIPPED_ROOT_FILES = [
  'manifest.json', 'background.js', 'popup.html', 'offscreen.html', 'offscreen.js',
  'loginNeeded.html', 'toolbar.html', 'autograbber-indicator.html'
];
const SHIPPED_DIRS = ['scripts', 'contentscripts', '_locales', 'partials', 'styles'];
const SKIP_DIRS = new Set(['__tests__', 'node_modules', 'vendor', 'dev']);

function collect(dir, out) {
  fs.readdirSync(dir, { withFileTypes: true }).forEach(function(entry) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) collect(full, out);
    } else if (/\.(js|json|html)$/.test(entry.name)) {
      out.push(full);
    }
  });
  return out;
}

function shippedFiles() {
  const files = SHIPPED_ROOT_FILES.map(function(f) { return path.join(ROOT, f); });
  SHIPPED_DIRS.forEach(function(d) { collect(path.join(ROOT, d), files); });
  return files.filter(function(f) { return fs.existsSync(f); });
}

const FORBIDDEN = [
  { name: 'modifyHeaders rule action', re: /modifyHeaders/ },
  { name: 'blocking onHeadersReceived listener', re: /onHeadersReceived/ },
  { name: 'declarativeNetRequest responseHeaders edit', re: /responseHeaders\s*:/ },
  { name: 'security response header name', re: /content-security-policy|x-frame-options|x-content-type-options|strict-transport-security|cross-origin-(opener|embedder|resource)-policy|permissions-policy/i }
];

describe('browser protection policy', () => {
  it('scans a non-trivial set of shipped files', () => {
    const files = shippedFiles();
    expect(files.length).toBeGreaterThan(20);
    expect(files.map(function(f) { return path.basename(f); })).toContain('background.js');
  });

  it('no shipped file removes or modifies a CSP or other security response header', () => {
    const offenders = [];
    shippedFiles().forEach(function(file) {
      const text = fs.readFileSync(file, 'utf8');
      FORBIDDEN.forEach(function(rule) {
        if (rule.re.test(text)) {
          offenders.push(path.relative(ROOT, file) + ': ' + rule.name);
        }
      });
    });
    expect(offenders).toEqual([]);
  });
});
