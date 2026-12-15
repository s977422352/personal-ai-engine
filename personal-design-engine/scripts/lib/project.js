'use strict';

const fs = require('node:fs');
const path = require('node:path');
const u = require('./util');
const cfg = require('./config');

const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'build', '.next', '.nuxt', 'coverage', '.pde', '.venv', 'venv', '__pycache__', '.idea', '.vscode', 'target', 'out']);

function readJsonSafe(file) { return u.readJson(file, null); }

function detectStack(root) {
  const stack = { type: 'unknown', framework: [], ui_library: [], styling: [], desktop: [], package_manager: null, run_commands: [] };
  const pkgPath = path.join(root, 'package.json');
  const pkg = readJsonSafe(pkgPath);
  if (pkg) {
    stack.package_manager = fs.existsSync(path.join(root, 'pnpm-lock.yaml')) ? 'pnpm'
      : fs.existsSync(path.join(root, 'yarn.lock')) ? 'yarn'
        : fs.existsSync(path.join(root, 'bun.lockb')) || fs.existsSync(path.join(root, 'bun.lock')) ? 'bun' : 'npm';
    stack.type = 'web';
    const deps = { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) };
    const has = (name) => Object.prototype.hasOwnProperty.call(deps, name);
    const check = {
      next: 'Next.js', react: 'React', vue: 'Vue', svelte: 'Svelte', '@sveltejs/kit': 'SvelteKit',
      nuxt: 'Nuxt', astro: 'Astro', angular: '@angular/core', vite: 'Vite', electron: 'Electron',
      '@tauri-apps/api': 'Tauri', tailwindcss: 'Tailwind CSS', bootstrap: 'Bootstrap',
      'antd': 'Ant Design', '@mui/material': 'MUI', '@chakra-ui/react': 'Chakra UI',
      '@mantine/core': 'Mantine', '@radix-ui/react-dialog': 'Radix UI', 'lucide-react': 'Lucide',
      'shadcn': 'shadcn/ui', 'styled-components': 'styled-components', '@emotion/react': 'Emotion',
      'framer-motion': 'Framer Motion', 'motion': 'Motion', 'react-native': 'React Native',
      'expo': 'Expo', 'storybook': 'Storybook', '@storybook/react': 'Storybook', 'playwright': 'Playwright',
      '@playwright/test': 'Playwright', 'jest': 'Jest', 'vitest': 'Vitest', 'axe-core': 'axe-core',
    };
    for (const [dep, label] of Object.entries(check)) if (has(dep)) stack.framework.push(label);
    const uiDeps = ['antd', '@mui/material', '@chakra-ui/react', '@mantine/core', '@radix-ui/react-dialog', 'lucide-react', 'shadcn', 'primereact', 'daisyui', 'vuetify', '@headlessui/react', 'element-plus', 'naive-ui'];
    for (const d of uiDeps) if (has(d)) stack.ui_library.push(d);
    for (const d of ['tailwindcss', 'sass', 'less', 'postcss', 'styled-components', '@emotion/react', 'css-modules']) if (has(d)) stack.styling.push(d);
    if (has('electron')) stack.desktop.push('Electron');
    if (has('@tauri-apps/api')) stack.desktop.push('Tauri');
    if (has('react-native') || has('expo')) stack.desktop.push('React Native');
    const scripts = pkg.scripts || {};
    for (const name of ['dev', 'start', 'serve', 'preview']) {
      if (scripts[name]) { stack.run_commands.push({ name, command: `${stack.package_manager} run ${name}` }); break; }
    }
    for (const name of ['test', 'test:e2e', 'test:ui']) {
      if (scripts[name]) { stack.run_commands.push({ name, command: `${stack.package_manager} run ${name}` }); break; }
    }
    if (!stack.framework.length) stack.framework.push('JavaScript/TypeScript');
  }
  const pyFiles = ['pyproject.toml', 'requirements.txt', 'Pipfile'];
  for (const f of pyFiles) if (fs.existsSync(path.join(root, f))) {
    stack.type = stack.type === 'unknown' ? 'desktop' : stack.type;
    const content = u.readText(path.join(root, f), '');
    if (/pywebview|webview/i.test(content)) stack.desktop.push('PyWebView');
    if (/fastapi|flask|django|streamlit|gradio/i.test(content)) {
      const m = /fastapi|flask|django|streamlit|gradio/i.exec(content);
      stack.framework.push(m[0]);
      stack.type = 'web';
    }
    if (/pyqt|pyside/i.test(content)) stack.desktop.push(/pyside/i.test(content) ? 'PySide' : 'PyQt');
    if (/tkinter/i.test(content)) stack.desktop.push('Tkinter');
    if (stack.type === 'unknown') stack.type = 'python';
  }
  if (fs.existsSync(path.join(root, 'Cargo.toml'))) {
    const c = u.readText(path.join(root, 'Cargo.toml'), '');
    if (/tauri/i.test(c)) stack.desktop.push('Tauri');
    if (/gpui|iced|egui|slint/i.test(c)) stack.desktop.push('Rust desktop UI');
    if (stack.type === 'unknown') stack.type = 'desktop';
  }
  if (fs.existsSync(path.join(root, 'pubspec.yaml'))) {
    const c = u.readText(path.join(root, 'pubspec.yaml'), '');
    if (/flutter/i.test(c)) { stack.framework.push('Flutter'); stack.desktop.push('Mobile'); stack.type = stack.type === 'unknown' ? 'mobile' : stack.type; }
  }
  if (fs.existsSync(path.join(root, 'go.mod'))) {
    const c = u.readText(path.join(root, 'go.mod'), '');
    if (/wails/i.test(c)) { stack.framework.push('Wails'); stack.desktop.push('Wails'); stack.type = 'desktop'; }
    if (/fyne/i.test(c)) { stack.framework.push('Fyne'); stack.desktop.push('Fyne'); stack.type = 'desktop'; }
  }
  if (fs.existsSync(path.join(root, 'Package.swift'))) { stack.framework.push('SwiftUI/AppKit'); stack.desktop.push('macOS native'); stack.type = 'desktop'; }
  if (fs.existsSync(path.join(root, '*.sln'))) { /* handled below */ }
  const top = fs.readdirSync(root);
  if (top.some((f) => f.endsWith('.sln') || f.endsWith('.csproj'))) { stack.framework.push('.NET'); stack.type = stack.type === 'unknown' ? 'desktop' : stack.type; }
  if (top.some((f) => /\.(html?|css|scss)$/i.test(f)) && stack.type === 'unknown') { stack.type = 'static-web'; stack.framework.push('HTML/CSS'); }
  return stack;
}

function countFiles(root, maxDepth = 4) {
  let count = 0;
  const walk = (dir, depth) => {
    if (depth > maxDepth) return;
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      if (SKIP_DIRS.has(e.name)) continue;
      if (e.isDirectory()) walk(path.join(dir, e.name), depth + 1);
      else if (/\.(jsx|tsx|vue|svelte|html|css|scss|less|py|dart|swift|kt|xml|qml)$/i.test(e.name)) count++;
    }
  };
  walk(root, 0);
  return count;
}

function listUiFiles(root, maxDepth = 5, limit = 400) {
  const out = [];
  const walk = (dir, depth) => {
    if (depth > maxDepth || out.length >= limit) return;
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      if (SKIP_DIRS.has(e.name)) continue;
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p, depth + 1);
      else if (/\.(jsx|tsx|vue|svelte|html|css|scss|less)$/i.test(e.name)) out.push(path.relative(root, p));
    }
  };
  walk(root, 0);
  return out;
}

function findTestEntries(root) {
  const out = [];
  const candidates = ['playwright.config.ts', 'playwright.config.js', 'vitest.config.ts', 'jest.config.js', 'tests', 'e2e'];
  for (const c of candidates) if (fs.existsSync(path.join(root, c))) out.push(c);
  return out;
}

function scanProject(root, { productType } = {}) {
  const projectConfig = cfg.loadProjectConfig(root);
  const designSpec = cfg.resolveProjectDesignSpec(root, projectConfig);
  const overrides = cfg.getPreferenceOverrides(root);
  const stack = detectStack(root);
  const pkg = readJsonSafe(path.join(root, 'package.json'));
  const result = {
    scanned_at: u.isoNow(),
    root,
    initialized: !!projectConfig,
    stack,
    project_config: projectConfig,
    design_spec: designSpec,
    preference_overrides: overrides,
    ui_files: listUiFiles(root),
    ui_file_count: countFiles(root),
    test_entries: findTestEntries(root),
    readme_present: fs.existsSync(path.join(root, 'README.md')),
    package_name: pkg ? pkg.name : null,
    requirements: projectConfig ? projectConfig.requirements || {} : {},
    product_type: (productType || (projectConfig && projectConfig.product_type) || 'auto'),
  };
  return result;
}

function inferProductType(scan) {
  if (scan.product_type && scan.product_type !== 'auto') return scan.product_type;
  const libs = scan.stack.framework.map((x) => x.toLowerCase());
  if (scan.stack.desktop.some((d) => /electron|tauri|pywebview|pyqt|pyside|swift|fyne|wails|native/i.test(d)) || scan.stack.type === 'desktop') return 'desktop';
  if (libs.some((l) => /react native|expo|flutter/.test(l))) return 'mobile';
  if (scan.requirements.product_type) return scan.requirements.product_type;
  if (scan.stack.type === 'unknown') return 'unknown';
  // Heuristic based on route/page naming, clearly labelled as heuristic.
  const names = scan.ui_files.join(' ').toLowerCase();
  if (/dashboard|admin|console|settings|editor|workspace/.test(names)) return 'dashboard';
  return 'web';
}

function safeProjectScanText(scan) {
  return {
    root: scan.root,
    initialized: scan.initialized,
    stack: scan.stack,
    project_config: scan.project_config,
    design_spec: scan.design_spec,
    preference_overrides: scan.preference_overrides,
    ui_file_count: scan.ui_file_count,
    test_entries: scan.test_entries,
    product_type: inferProductType(scan),
  };
}

module.exports = { detectStack, scanProject, inferProductType, findTestEntries, listUiFiles, safeProjectScanText };
