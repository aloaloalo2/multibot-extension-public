const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));
const shipped = fs.readdirSync(root).filter(name => /\.(js|html|css)$/.test(name));

test('the background boots with its three workers and no network', async () => {
  const listeners = [];
  const event = { addListener: fn => listeners.push(fn) };
  const chrome = {
    storage: { local: { get: async () => ({}) }, session: { get: async () => ({}), remove: async () => {} }, onChanged: event },
    runtime: { onMessage: event },
    debugger: { onDetach: event },
    downloads: { onCreated: event, onChanged: event },
    tabs: { onRemoved: event, onUpdated: event, onActivated: event, get: async id => ({ id }), query: async () => [] },
    action: {},
  };
  const imported = [];
  const ctx = vm.createContext({ chrome, URL, console, setTimeout, clearTimeout,
    fetch: () => { throw Error('unexpected network during boot'); } });
  ctx.importScripts = (...files) => files.forEach(file => {
    imported.push(file);
    vm.runInContext(fs.readFileSync(path.join(root, file), 'utf8'), ctx, { filename: file });
  });
  vm.runInContext(fs.readFileSync(path.join(root, manifest.background.service_worker), 'utf8'), ctx, { filename: 'background.js' });
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(imported, ['yt-studio-summary-worker.js', 'videokey-music-worker.js', 'videokey-competitors-worker.js']);
  assert.ok(listeners.length > 0);
});

// The public version is the YouTube manager and the studio's two helpers, nothing else (author, 12 December 2026).
test('the manifest asks for YouTube and the local studio only', () => {
  assert.deepEqual(manifest.host_permissions, ['https://www.youtube.com/*', 'https://studio.youtube.com/*', 'http://127.0.0.1:8770/*']);
  assert.deepEqual(manifest.permissions, ['tabs', 'storage', 'downloads', 'debugger']);
  for (const entry of manifest.content_scripts)
    for (const match of entry.matches) assert.match(match, /^https:\/\/(www|studio)\.youtube\.com\/\*$/);
});

test('every file the manifest and the popup name is shipped', () => {
  const named = [manifest.background.service_worker, manifest.action.default_popup,
    ...Object.values(manifest.icons), ...manifest.content_scripts.flatMap(entry => [...entry.js, ...(entry.css || [])])];
  for (const file of named) assert.ok(fs.existsSync(path.join(root, file)), file);
  const popup = fs.readFileSync(path.join(root, 'popup.html'), 'utf8');
  for (const [, file] of popup.matchAll(/<script src="([^"]+)"/g)) assert.ok(fs.existsSync(path.join(root, file)), file);
  for (const id of fs.readFileSync(path.join(root, 'popup.js'), 'utf8').matchAll(/getElementById\("([^"]+)"\)/g))
    assert.ok(popup.includes(`id="${id[1]}"`), id[1]);
});

test('the code reaches no address but YouTube and the studio on this computer', () => {
  const allowed = /^https?:\/\/(www\.youtube\.com|studio\.youtube\.com|youtube\.com|127\.0\.0\.1:8770|www\.w3\.org|x)(\/|$)/;
  for (const name of shipped) {
    const text = fs.readFileSync(path.join(root, name), 'utf8');
    for (const [address] of text.matchAll(/https?:\/\/[A-Za-z0-9.:-]+/g)) assert.match(address, allowed, `${name}: ${address}`);
    assert.doesNotMatch(text, /\beval\(|new Function\(|chrome\.scripting|chrome\.cookies|chrome\.webRequest|chrome\.history/, name);
  }
});
