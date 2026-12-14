// The extension's language (user, 13 December 2026: «а розширення не вміє змінювати мову… додай букви і як зазвичай»).
// The same eight languages and the same order as the studio's menu. The texts are written in Russian or Ukrainian; the
// dictionaries in i18n-data.js are keyed by them, as the studio's are keyed by Ukrainian. The language is the author's
// own choice in the popup's menu, else the studio's language on this computer, else the computer's language.
// Pages of the extension (the popup, the recorder) are translated whole by a DOM translator; the scripts that put
// badges on YouTube, Studio, Classroom and Meet call vkT() on their own texts only, so a site's own words stay as they are.
(() => {
  'use strict';
  if (globalThis.vkI18n) return;
  const LANGUAGES = [
    { code: 'en', name: 'English', flag: '🇬🇧', locale: 'en-US' },
    { code: 'pl', name: 'Polski', flag: '🇵🇱', locale: 'pl-PL' },
    { code: 'de', name: 'Deutsch', flag: '🇩🇪', locale: 'de-DE' },
    { code: 'fr', name: 'Français', flag: '🇫🇷', locale: 'fr-FR' },
    { code: 'it', name: 'Italiano', flag: '🇮🇹', locale: 'it-IT' },
    { code: 'es', name: 'Español', flag: '🇪🇸', locale: 'es-ES' },
    { code: 'uk', name: 'Українська', flag: '🇺🇦', locale: 'uk-UA' },
    { code: 'ru', name: 'Русский', flag: '🇷🇺', locale: 'ru-RU' },
  ];
  const CHOSEN = 'videokey-ui-language';          // the author's pick in the popup's menu
  const STUDIO = 'videokey-studio-language';      // the studio's language, read by the popup while the studio runs
  const CYR = /[А-Яа-яЁёІіЇїЄєҐґ]/;
  const ATTRS = ['title', 'placeholder', 'aria-label', 'alt'];
  const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'INPUT', 'NOSCRIPT', 'CODE', 'PRE']);
  const known = code => LANGUAGES.some(item => item.code === code);
  function systemLanguage() {
    for (const tag of navigator.languages || [navigator.language]) {
      const code = String(tag || '').toLowerCase().split(/[-_]/)[0];
      if (known(code)) return code;
    }
    return 'en';
  }
  let lang = systemLanguage();
  try { const cached = localStorage.getItem(CHOSEN); if (location.protocol === 'chrome-extension:' && known(cached)) lang = cached; } catch {}
  let exact = new Map(), patterns = [], fragments = null, fragmentValues = new Map(), cache = new Map();
  const escapeRe = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  function compile(dict) {
    exact = new Map(); patterns = []; fragmentValues = new Map(); cache = new Map(); fragments = null;
    const frags = [];
    for (const [key, value] of Object.entries(dict || {})) {
      if (typeof value !== 'string' || !value || key === value) continue;
      const clean = key.replace(/\s+/g, ' ').trim();
      if (/\{\d+\}/.test(clean)) {
        const parts = clean.split(/\{(\d+)\}/);
        const literal = parts.filter((_, i) => i % 2 === 0).join('').trim().length;
        let source = '^';
        const order = [];
        for (let i = 0; i < parts.length; i++) {
          if (i % 2) { source += literal < 8 ? '([^А-Яа-яЁёІіЇїЄєҐґ]+?)' : '(.+?)'; order.push(Number(parts[i])); }
          else source += escapeRe(parts[i]).replace(/ /g, '\\s+');
        }
        const anchor = parts.filter((_, i) => i % 2 === 0).sort((a, b) => b.length - a.length)[0] || '';
        patterns.push({ re: new RegExp(source + '$', 's'), order, value: value.replace(/\s+/g, ' ').trim(), anchor: anchor.trim(), length: clean.length });
      } else {
        const shown = value.replace(/\s+/g, ' ').trim();
        exact.set(clean, shown);
        if (clean.length >= 8) { frags.push(clean); fragmentValues.set(clean, shown); }
      }
    }
    patterns.sort((a, b) => b.length - a.length);
    frags.sort((a, b) => b.length - a.length);
    if (frags.length) fragments = new RegExp('(?<![\\p{L}\\d])(?:' + frags.map(escapeRe).join('|') + ')(?![\\p{L}\\d])', 'gu');
  }

  function translateCore(core, depth) {
    if (exact.has(core)) return exact.get(core);
    for (const pattern of patterns) {
      if (pattern.anchor && !core.includes(pattern.anchor)) continue;
      const match = pattern.re.exec(core);
      if (!match) continue;
      const captured = match.slice(1).map(value => depth < 3 ? translate(value, depth + 1) : value);
      return pattern.value.replace(/\{(\d+)\}/g, (_, index) => {
        const slot = pattern.order.indexOf(Number(index));
        return slot >= 0 ? captured[slot] : '';
      });
    }
    if (depth < 3 && /[.!?…] \S/.test(core)) {
      const joined = core.split(/(?<=[.!?…]) +/).map(part => CYR.test(part) ? translate(part, depth + 1) : part).join(' ');
      if (joined !== core) return joined;
    }
    if (depth < 3 && /( · |: )/.test(core)) {
      const joined = core.split(/( · |: )/).map((part, i) => i % 2 || !CYR.test(part) ? part : translate(part, depth + 1)).join('');
      if (joined !== core) return joined;
    }
    if (fragments) {
      fragments.lastIndex = 0;
      const replaced = core.replace(fragments, found => fragmentValues.get(found) || found);
      if (replaced !== core) return replaced;
    }
    return core;
  }

  // a text of several lines (the Flow log) is translated line by line
  function translate(text, depth = 0) {
    if (typeof text !== 'string' || !CYR.test(text) || !exact.size && !patterns.length) return text;
    if (depth === 0 && text.includes('\n')) return text.split('\n').map(line => translate(line, 0)).join('\n');
    const lead = text.match(/^\s*/)[0], tail = text.match(/\s*$/)[0];
    const core = text.slice(lead.length, text.length - tail.length).replace(/\s+/g, ' ');
    if (!core) return text;
    let result = depth === 0 ? cache.get(core) : undefined;
    if (result === undefined) {
      result = translateCore(core, depth);
      if (depth === 0) { if (cache.size > 4000) cache.clear(); cache.set(core, result); }
    }
    // a text with nothing to translate keeps its own spaces (the non-breaking one after a section's emoji)
    return result === core ? text : lead + result + tail;
  }

  // ---- the DOM translator, for the extension's own pages ----
  const originals = new WeakMap(), attrOriginals = new WeakMap();
  const skipped = el => {
    for (let node = el; node && node.nodeType === 1; node = node.parentElement)
      if (SKIP_TAGS.has(node.tagName) || node.isContentEditable || node.hasAttribute('data-no-i18n')) return true;
    return false;
  };
  function doText(node) {
    const value = node.data, record = originals.get(node);
    let source = value;
    if (record) { if (value === record.shown) source = record.orig; else originals.delete(node); }
    if (!CYR.test(source) || skipped(node.parentElement)) return;
    const shown = translate(source);
    if (shown !== value) { node.data = shown; originals.set(node, { orig: source, shown }); }
  }
  function doAttrs(el) {
    if (!el.getAttribute || skipped(el)) return;
    let records = attrOriginals.get(el);
    for (const name of ATTRS) {
      const value = el.getAttribute(name);
      if (value === null) continue;
      const record = records?.[name];
      let source = value;
      if (record) { if (value === record.shown) source = record.orig; else delete records[name]; }
      if (!CYR.test(source)) continue;
      const shown = translate(source);
      if (shown !== value) {
        if (!records) { records = {}; attrOriginals.set(el, records); }
        records[name] = { orig: source, shown };
        el.setAttribute(name, shown);
      }
    }
  }
  function walk(root) {
    if (!root) return;
    if (root.nodeType === 3) { doText(root); return; }
    if (root.nodeType !== 1 && root.nodeType !== 9 && root.nodeType !== 11) return;
    if (root.nodeType === 1) { if (root.tagName === 'SCRIPT' || root.tagName === 'STYLE') return; doAttrs(root); }
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
      acceptNode: node => node.nodeType === 1 && (node.tagName === 'SCRIPT' || node.tagName === 'STYLE') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT,
    });
    for (let node = walker.nextNode(); node; node = walker.nextNode()) node.nodeType === 3 ? doText(node) : doAttrs(node);
  }
  let observer = null;
  function translatePage() {
    if (!document.documentElement) return;
    document.documentElement.lang = lang;
    walk(document.documentElement);
    if (document.title) document.title = translate(document.title);
    if (observer) return;
    observer = new MutationObserver(records => {
      for (const record of records) {
        if (record.type === 'characterData') doText(record.target);
        else if (record.type === 'attributes') doAttrs(record.target);
        else for (const added of record.addedNodes) walk(added);
      }
    });
    observer.observe(document.documentElement, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
    for (const name of ['alert', 'confirm', 'prompt']) {
      const native = window[name].bind(window);
      window[name] = (message, ...rest) => native(translate(String(message ?? '')), ...rest);
    }
  }

  const listeners = new Set();
  function use(code) {
    if (!known(code)) return;
    const changed = code !== lang;
    lang = code;
    compile((globalThis.VK_I18N_DATA || {})[code]);
    try { if (location.protocol === 'chrome-extension:') localStorage.setItem(CHOSEN, code); } catch {}
    try { if (document.documentElement) document.documentElement.dataset.videokeyLanguage = code; } catch {}
    if (observer) {
      // back to the source, then into the new language
      for (const el of document.querySelectorAll('*')) {
        const records = attrOriginals.get(el);
        if (records) for (const [name, record] of Object.entries(records)) if (el.getAttribute(name) === record.shown) el.setAttribute(name, record.orig);
      }
      const texts = document.createTreeWalker(document.documentElement, NodeFilter.SHOW_TEXT);
      for (let node = texts.nextNode(); node; node = texts.nextNode()) { const record = originals.get(node); if (record && node.data === record.shown) node.data = record.orig; }
      walk(document.documentElement);
      document.documentElement.lang = lang;
    }
    if (changed) for (const listener of listeners) { try { listener(code); } catch {} }
  }
  function resolve(stored) { return known(stored?.[CHOSEN]) ? stored[CHOSEN] : known(stored?.[STUDIO]) ? stored[STUDIO] : systemLanguage(); }

  compile((globalThis.VK_I18N_DATA || {})[lang]);
  const storage = globalThis.chrome?.storage?.local;
  if (storage) {
    storage.get([CHOSEN, STUDIO], stored => use(resolve(stored)));
    chrome.storage.onChanged?.addListener((changes, area) => {
      if (area === 'local' && (changes[CHOSEN] || changes[STUDIO])) storage.get([CHOSEN, STUDIO], stored => use(resolve(stored)));
    });
  } else {
    // a script in the page's own world: the extension's script beside it says the language
    const read = () => use(document.documentElement?.dataset.videokeyLanguage || lang);
    read();
    if (document.documentElement) new MutationObserver(read).observe(document.documentElement, { attributes: true, attributeFilter: ['data-videokey-language'] });
  }

  // the extension's own pages are translated whole, once they are built and whenever they change
  if (location.protocol === 'chrome-extension:' && typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', translatePage, { once: true }); else translatePage();
  }
  globalThis.vkT = text => translate(text);
  globalThis.vkI18n = {
    languages: LANGUAGES, get lang() { return lang; }, translatePage,
    locale: () => (LANGUAGES.find(item => item.code === lang) || LANGUAGES[0]).locale,
    choose: code => { if (known(code) && storage) storage.set({ [CHOSEN]: code }); else use(code); },
    // the studio's language, read while it runs, for an author who has not picked one here
    studio: code => { if (known(code) && storage) storage.set({ [STUDIO]: code }); },
    onChange: listener => listeners.add(listener),
  };
})();
