'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL, fileURLToPath } = require('node:url');
const u = require('./util');
const cfg = require('./config');

function toolchainModule(name) {
  const root = path.join(u.pdeHome(), 'vendor', 'toolchain', 'node_modules');
  try { return require(path.join(root, name)); } catch { return null; }
}

function loadPlaywright() {
  return toolchainModule('playwright-core');
}

function loadPng() { return toolchainModule('pngjs'); }
function loadPixelmatch() {
  // pixelmatch v8 is ESM-only; require() throws ERR_REQUIRE_ESM, so use an explicit dynamic import.
  try {
    const mod = require(path.join(u.pdeHome(), 'vendor', 'toolchain', 'node_modules', 'pixelmatch'));
    return typeof mod === 'function' ? mod : (mod && typeof mod.default === 'function' ? mod.default : null);
  } catch { return null; }
}
function loadAxeSource() {
  const axePath = path.join(u.pdeHome(), 'vendor', 'toolchain', 'node_modules', 'axe-core', 'axe.min.js');
  return fs.existsSync(axePath) ? u.readText(axePath, '') : null;
}

function browserCandidates() {
  const home = u.userHome();
  const list = [];
  if (process.env.PDE_BROWSER_PATH) list.push(process.env.PDE_BROWSER_PATH);
  if (process.env.PW_EXECUTABLE_PATH) list.push(process.env.PW_EXECUTABLE_PATH);
  if (process.platform === 'darwin') {
    list.push('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome');
    list.push('/Applications/Chromium.app/Contents/MacOS/Chromium');
    list.push('/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge');
    list.push('/Applications/Brave Browser.app/Contents/MacOS/Brave Browser');
  } else if (process.platform === 'win32') {
    list.push('C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe');
    list.push('C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe');
    list.push('C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe');
    list.push('C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe');
  } else {
    list.push('/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/snap/bin/chromium');
  }
  // Playwright cache fallback (platform-specific default locations + env override)
  const cache = process.env.PLAYWRIGHT_BROWSERS_PATH || (process.platform === 'darwin'
    ? path.join(home, 'Library', 'Caches', 'ms-playwright')
    : process.platform === 'win32'
      ? path.join(process.env.LOCALAPPDATA || path.join(home, 'AppData', 'Local'), 'ms-playwright')
      : path.join(process.env.XDG_CACHE_HOME || path.join(home, '.cache'), 'ms-playwright'));
  // Recursive scan fallback: find any chromium/headless-shell executable under the cache root.
  try {
    const seen = new Set();
    const scan = (dir, depth) => {
      if (depth > 3) return;
      let entries; try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
      for (const e of entries) {
        const p = path.join(dir, e.name);
        if (e.isDirectory()) { scan(p, depth + 1); continue; }
        if (seen.has(p)) continue;
        const n = e.name.toLowerCase();
        if (n === 'chrome-headless-shell' || n === 'chrome-headless-shell.exe' || n === 'headless_shell' || n === 'headless_shell.exe' || ((n === 'chrome' || n === 'chrome.exe') && p.toLowerCase().includes('chrome-'))) { seen.add(p); list.push(p); }
      }
    };
    scan(cache, 0);
  } catch { /* ignore */ }
  try {
    const arch = process.arch === 'arm64' ? 'arm64' : 'x64';
    for (const d of fs.readdirSync(cache)) {
      if (!d.startsWith('chromium')) continue;
      const base = path.join(cache, d);
      const isShell = d.includes('headless_shell');
      if (process.platform === 'darwin') {
        if (isShell) {
          list.push(path.join(base, `chrome-headless-shell-mac-${arch}`, 'chrome-headless-shell'));
        } else {
          list.push(
            path.join(base, `chrome-mac-${arch}`, 'Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing'),
            path.join(base, 'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing'),
            path.join(base, 'chrome-mac/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing'),
            path.join(base, 'chrome-mac/Chromium.app/Contents/MacOS/Chromium'),
          );
        }
      } else if (process.platform === 'win32') {
        if (isShell) list.push(path.join(base, 'chrome-headless-shell-win64', 'chrome-headless-shell.exe'), path.join(base, 'chrome-win64', 'headless_shell.exe'));
        else list.push(path.join(base, 'chrome-win64', 'chrome.exe'), path.join(base, 'chrome-win', 'chrome.exe'));
      } else {
        if (isShell) list.push(path.join(base, 'chrome-headless-shell-linux64', 'chrome-headless-shell'));
        else list.push(path.join(base, 'chrome-linux64', 'chrome'), path.join(base, 'chrome-linux', 'chrome'));
      }
    }
  } catch { /* no cache */ }
  return list;
}

function findBrowser() {
  for (const p of browserCandidates()) if (p && fs.existsSync(p)) return p;
  return null;
}

function detectCapabilities() {
  const pwPath = path.join(u.pdeHome(), 'vendor', 'toolchain', 'node_modules', 'playwright-core');
  const chrome = findBrowser();
  const axe = loadAxeSource();
  return {
    playwright_core: fs.existsSync(pwPath),
    browser_executable: chrome,
    axe_core: !!axe,
    pngjs: !!loadPng(),
    pixelmatch: !!loadPixelmatch(),
    node: process.version,
    platform: process.platform,
    arch: process.arch,
  };
}

function isHttpUrl(s) { return /^https?:\/\//i.test(String(s || '')); }

function resolveTargetUrl(target) {
  if (!target) return null;
  if (isHttpUrl(target)) return target;
  const abs = path.resolve(target);
  if (fs.existsSync(abs)) return pathToFileURL(abs).href;
  return null;
}

async function injectSessionGuards(page) {
  // Deterministic captures: disable animations/transitions and hide the caret.
  await page.addStyleTag({ content: '*,*::before,*::after{animation-duration:0s !important;animation-delay:0s !important;transition-duration:0s !important;transition-delay:0s !important;caret-color:transparent !important;}' }).catch(() => {});
}

async function runAxe(page, axeSource) {
  if (!axeSource) return { unavailable: true, reason: 'axe-core source not found' };
  await page.evaluate(axeSource).catch(() => {});
  const result = await page.evaluate(async () => {
    if (typeof window.axe === 'undefined') return { error: 'axe not injected' };
    try {
      const r = await window.axe.run(document, { resultTypes: ['violations', 'incomplete'], rules: { 'color-contrast': { enabled: true } } });
      return {
        violations: r.violations.map((v) => ({
          id: v.id, impact: v.impact, help: v.help, helpUrl: v.helpUrl, description: v.description,
          nodes: v.nodes.slice(0, 12).map((n) => ({ target: n.target, impact: n.impact, failureSummary: (n.failureSummary || '').slice(0, 400), html: (n.html || '').slice(0, 300) })),
          node_count: v.nodes.length,
        })),
        incomplete: r.incomplete.map((v) => ({ id: v.id, impact: v.impact, help: v.help, node_count: v.nodes.length })),
        passes_count: r.passes.length,
      };
    } catch (e) { return { error: String(e && e.message || e) }; }
  });
  return result;
}

async function collectDomMetrics(page) {
  return page.evaluate(() => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const doc = document.documentElement;
    const body = document.body;
    const all = [...document.querySelectorAll('*')];
    const visible = all.filter((el) => {
      const cs = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      return cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0;
    });
    const overflowing = visible.filter((el) => {
      const r = el.getBoundingClientRect();
      return r.right > vw + 1 || r.left < -1;
    }).slice(0, 8).map((el) => {
      const r = el.getBoundingClientRect();
      return { tag: el.tagName.toLowerCase(), cls: typeof el.className === 'string' ? el.className.slice(0, 80) : '', left: Math.round(r.left), right: Math.round(r.right), width: Math.round(r.width) };
    });
    const headings = [...document.querySelectorAll('h1,h2,h3,h4,h5,h6')].map((h) => ({ level: Number(h.tagName[1]), text: (h.textContent || '').trim().slice(0, 80) }));
    const skip = headings.findIndex((h, i) => i > 0 && h.level - headings[i - 1].level > 1);
    const imgs = [...document.querySelectorAll('img')];
    const unlabeled = imgs.filter((im) => !im.hasAttribute('alt')).length;
    const imgNoSize = imgs.filter((im) => !im.getAttribute('width') || !im.getAttribute('height')).length;
    const buttons = [...document.querySelectorAll('button, a[href], [role="button"]')].filter((el) => {
      const cs = getComputedStyle(el); const r = el.getBoundingClientRect();
      return cs.display !== 'none' && r.width > 0;
    });
    const tinyTargets = buttons.filter((el) => { const r = el.getBoundingClientRect(); return r.width < 32 || r.height < 32; }).slice(0, 12).map((el) => {
      const r = el.getBoundingClientRect();
      return { tag: el.tagName.toLowerCase(), text: (el.textContent || '').trim().slice(0, 30), width: Math.round(r.width), height: Math.round(r.height) };
    });
    const unnamedControls = buttons.filter((el) => {
      const text = (el.textContent || '').trim();
      const aria = el.getAttribute('aria-label') || el.getAttribute('aria-labelledby') || el.getAttribute('title');
      return !text && !aria;
    }).slice(0, 10).map((el) => (el.outerHTML || '').slice(0, 120));
    const inputs = [...document.querySelectorAll('input, select, textarea')].filter((el) => el.type !== 'hidden');
    const inputsNoLabel = inputs.filter((el) => !(el.id && document.querySelector(`label[for="${CSS.escape(el.id)}"]`)) && !el.getAttribute('aria-label') && !el.closest('label')).length;
    const fontSizes = visible.filter((el) => (el.textContent || '').trim().length > 0 && el.children.length === 0)
      .map((el) => parseFloat(getComputedStyle(el).fontSize)).filter((n) => Number.isFinite(n));
    const tinyTextCount = fontSizes.filter((n) => n < 11).length;
    const h1 = headings.filter((h) => h.level === 1).length;
    const docWidth = doc.scrollWidth;
    const horizontalOverflow = Math.max(0, docWidth - vw);
    const cardLike = visible.filter((el) => {
      const cs = getComputedStyle(el);
      return parseFloat(cs.borderRadius) >= 8 && (parseFloat(cs.borderTopWidth) > 0 || cs.boxShadow !== 'none' || (cs.backgroundColor !== 'rgba(0, 0, 0, 0)' && cs.backgroundColor !== 'transparent'));
    }).length;
    const css = [...document.styleSheets].map((s) => { try { return [...s.cssRules].map((r) => r.cssText).join('\n'); } catch { return ''; } }).join('\n');
    return {
      viewport: { width: vw, height: vh },
      document: { width: docWidth, height: doc.scrollHeight },
      horizontal_overflow: horizontalOverflow,
      overflowing_elements: overflowing,
      headings_count: headings.length,
      h1_count: h1,
      heading_skips: skip,
      images_total: imgs.length,
      images_missing_alt: unlabeled,
      images_without_dimensions: imgNoSize,
      interactive_total: buttons.length,
      tiny_targets: tinyTargets,
      controls_without_accessible_name: unnamedControls,
      inputs_without_label: inputsNoLabel,
      tiny_text_count: tinyTextCount,
      card_like_elements: cardLike,
      gradient_text_usage: /background-clip\s*:\s*text/i.test(css),
      pill_radius_usage: /border-radius\s*:\s*9999?px/i.test(css),
      css_rule_estimate: css.length,
    };
  });
}

async function collectStaticFindings(html, label) {
  const findings = [];
  const add = (severity, check, message, detail) => findings.push({ severity, check, message, detail: detail || '', file: label });
  const patterns = [
    ['gradient-text', /background-clip\s*:\s*text/i, 'high', 'Gradient text detected (common AI template tell)'],
    ['purple-gradient', /linear-gradient\([^)]*(?:#6[0-9a-f]{5}|#7[0-9a-f]{5}|#8b5cf6|#a855f7|purple|violet)/i, 'medium', 'Purple/violet gradient detected'],
    ['glassmorphism', /backdrop-filter\s*:\s*blur/i, 'medium', 'backdrop-filter blur (glassmorphism) used; verify it serves a purpose'],
    ['pill-radius', /border-radius\s*:\s*9999?px/i, 'low', 'Pill radius (999px) used; check overuse of capsule shapes'],
    ['emoji-as-icon', /[\u{1F300}-\u{1FAFF}]/u, 'low', 'Emoji characters present; ensure they are not used as UI icons'],
  ];
  for (const [id, re, sev, msg] of patterns) if (re.test(html)) add(sev, id, msg);
  return findings;
}

async function screenshotTarget(target, opts = {}) {
  const pdeCfg = cfg.loadDefaults();
  const visualCfg = pdeCfg.visual || {};
  const url = resolveTargetUrl(target);
  if (!url) return { ok: false, degraded: true, mode: 'unavailable', reason: `Target is neither URL nor existing file: ${target}`, findings: [], metrics: [], screenshots: [] };
  const outDir = path.resolve(opts.outDir || path.join(u.stateDir(), 'reviews', `run-${u.timestamp()}`));
  u.ensureDir(outDir);
  const viewports = opts.viewports || visualCfg.viewports || [
    { name: 'mobile-390', width: 390, height: 844 },
    { name: 'tablet-768', width: 768, height: 1024 },
    { name: 'desktop-1440', width: 1440, height: 900 },
  ];
  const playwright = loadPlaywright();
  const axeSource = loadAxeSource();
  if (!playwright) return await staticFallback(url, outDir, viewports, target);
  if (process.env.PDE_NO_BROWSER === '1') return await staticFallback(url, outDir, viewports, target, 'PDE_NO_BROWSER=1 (browser disabled by environment)');

  const executablePath = opts.executablePath || findBrowser();
  const launchOpts = { headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] };
  if (executablePath) launchOpts.executablePath = executablePath;
  let browser;
  try {
    browser = await playwright.chromium.launch(launchOpts);
  } catch (e) {
    return await staticFallback(url, outDir, viewports, target, `Chromium launch failed: ${e.message}`);
  }

  let browserVersion = 'unknown';
  try {
    browserVersion = String(await browser.version());
  } catch { /* keep unknown */ }
  const result = {
    ok: true, degraded: false, mode: 'playwright_core', target: url, out_dir: outDir,
    browser: { executable: executablePath || 'playwright-default', version: browserVersion },
    captured_at: u.isoNow(), screenshots: [], metrics: [], console_errors: [], page_errors: [], axe: [], static_findings: [],
  };
  let html = '';
  try {
    const context = await browser.newContext({ viewport: viewports[0], deviceScaleFactor: 1, reducedMotion: 'reduce', bypassCSP: false });
    const page = await context.newPage();
    const consoleErrors = [];
    const pageErrors = [];
    page.on('console', (msg) => { if (msg.type() === 'error' && !/favicon\.ico/i.test(msg.location() ? msg.location().url : '')) consoleErrors.push(msg.text().slice(0, 300)); });
    page.on('pageerror', (err) => pageErrors.push(String(err && err.message || err).slice(0, 300)));
    page.on('requestfailed', (req) => { const u = req.url(); if (/favicon\.ico/i.test(u)) return; if (req.failure() && /net::ERR|timeout/i.test(req.failure().errorText)) consoleErrors.push(`request failed: ${u.slice(0, 160)} (${req.failure().errorText})`); });
    page.on('response', (res) => { if (res.status() >= 400 && !/favicon\.ico/i.test(res.url())) consoleErrors.push(`HTTP ${res.status()}: ${res.url().slice(0, 160)}`); });
    const response = await page.goto(url, { waitUntil: 'load', timeout: visualCfg.ready_timeout_ms || 20000 });
    result.http_status = response ? response.status() : null;
    await page.waitForTimeout(opts.settleMs || 400);
    html = await page.content();
    const staticFindings = await collectStaticFindings(html, url);
    let axeResults = [];
    for (const vp of viewports) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.waitForTimeout(120);
      const shotName = `${vp.name === 'desktop-1440' ? 'desktop' : vp.name}.png`;
      const shotPath = path.join(outDir, shotName);
      await page.screenshot({ path: shotPath, fullPage: opts.fullPage !== false, animations: 'disabled' });
      const metrics = await collectDomMetrics(page);
      const axe = await runAxe(page, axeSource);
      if (axe && axe.violations) axeResults = axeResults.concat(axe.violations.map((v) => ({ viewport: vp.name, ...v })));
      result.screenshots.push({ name: vp.name, path: shotPath, width: vp.width, height: vp.height, bytes: fs.statSync(shotPath).size });
      result.metrics.push({ viewport: vp.name, ...metrics });
    }
    result.console_errors = consoleErrors.slice(0, 25);
    result.page_errors = pageErrors.slice(0, 25);
    result.axe = axeResults;
    result.static_findings = staticFindings;
    await context.close();
  } catch (e) {
    result.ok = false;
    result.error = e.message;
    result.static_findings = html ? await collectStaticFindings(html, url) : [];
  } finally {
    await browser.close().catch(() => {});
  }
  return result;
}

async function staticFallback(url, outDir, viewports, target, reason) {
  const out = { ok: false, degraded: true, mode: 'static_checks_only', target: url, out_dir: outDir, reason: reason || 'Playwright core/browser unavailable', screenshots: [], metrics: [], axe: [], static_findings: [] };
  try {
    let html = '';
    if (url.startsWith('file://')) { try { html = u.readText(fileURLToPath(url), ''); } catch { html = ''; } }
    else if (isHttpUrl(url) && process.env.PDE_OFFLINE !== '1') {
      const r = u.run('curl', ['-sSL', '--max-time', '15', url], { timeout: 20000 });
      html = r.stdout || '';
    }
    if (html) out.static_findings = await collectStaticFindings(html, target);
  } catch { /* ignore */ }
  return out;
}

function viewportKey(metrics, shot) { return shot ? shot.name : metrics.viewport; }

async function compareScreenshots(currentDir, baselineDir, outDir) {
  const PNG = loadPng();
  let pixelmatch = loadPixelmatch();
  if (!pixelmatch) {
    try {
      const mod = await import(pathToFileURL(path.join(u.pdeHome(), 'vendor', 'toolchain', 'node_modules', 'pixelmatch', 'index.js')).href);
      pixelmatch = typeof mod.default === 'function' ? mod.default : null;
    } catch { /* handled below */ }
  }
  const results = [];
  if (!PNG || !pixelmatch || !fs.existsSync(baselineDir)) return { ok: false, degraded: true, reason: 'Baseline directory or image diff libraries unavailable', comparisons: [] };
  u.ensureDir(outDir);
  for (const f of fs.readdirSync(currentDir).filter((n) => n.endsWith('.png'))) {
    const cur = path.join(currentDir, f);
    const base = path.join(baselineDir, f);
    if (!fs.existsSync(base)) { results.push({ file: f, status: 'new', diff_ratio: null }); continue; }
    try {
      const img1 = PNG.PNG.sync.read(fs.readFileSync(base));
      const img2 = PNG.PNG.sync.read(fs.readFileSync(cur));
      if (img1.width !== img2.width || img1.height !== img2.height) {
        results.push({ file: f, status: 'size-changed', baseline: `${img1.width}x${img1.height}`, current: `${img2.width}x${img2.height}`, diff_ratio: 1 });
        continue;
      }
      const diff = new PNG.PNG({ width: img1.width, height: img1.height });
      const pixels = pixelmatch(img1.data, img2.data, diff.data, img1.width, img1.height, { threshold: 0.1, includeAA: false });
      const ratio = pixels / (img1.width * img1.height);
      const diffPath = path.join(outDir, `diff-${f}`);
      fs.writeFileSync(diffPath, PNG.PNG.sync.write(diff));
      results.push({ file: f, status: ratio > 0.001 ? 'changed' : 'identical', diff_ratio: Number(ratio.toFixed(6)), diff_pixels: pixels, diff_path: diffPath });
    } catch (e) {
      results.push({ file: f, status: 'error', error: e.message });
    }
  }
  return { ok: true, degraded: false, comparisons: results };
}

function saveBaseline(result, projectRoot, label = 'baseline') {
  const baseDir = path.join(projectRoot, '.pde', 'screenshots', label);
  u.ensureDir(baseDir);
  const copied = [];
  for (const s of result.screenshots || []) {
    if (!s.path || !fs.existsSync(s.path)) continue;
    const dest = path.join(baseDir, path.basename(s.path));
    fs.copyFileSync(s.path, dest);
    copied.push(dest);
  }
  u.writeJson(path.join(baseDir, 'manifest.json'), { label, saved_at: u.isoNow(), source_target: result.target || null, target: result.target || null, files: copied.map((p) => path.basename(p)), mode: result.mode || null, metrics: result.metrics || [] });
  return { dir: baseDir, files: copied };
}

module.exports = {
  loadPlaywright, loadPng, loadPixelmatch, loadAxeSource, browserCandidates, findBrowser,
  detectCapabilities, resolveTargetUrl, screenshotTarget, compareScreenshots, saveBaseline,
  collectStaticFindings, staticFallback,
};
