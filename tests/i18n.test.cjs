const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');

const root = join(__dirname, '..');
const runtime = readFileSync(join(root, 'assets/i18n.js'), 'utf8');
const preference = 'tomato-lab-language';

function boot({ languages = ['en-US'], saved, blocked = false } = {}) {
  const storage = new Map(saved ? [[preference, saved]] : []);
  const events = {};
  const nodes = [];
  const document = {
    documentElement: {},
    title: '',
    querySelectorAll(selector) {
      const attr = selector.slice(1, -1);
      return nodes.filter(node => Object.hasOwn(node.attrs, attr));
    },
    addEventListener(type, callback) { (events[type] ||= []).push(callback); }
  };
  const window = {
    addEventListener(type, callback) { (events[type] ||= []).push(callback); },
    dispatchEvent(event) { for (const callback of events[event.type] || []) callback(event); }
  };
  const context = vm.createContext({
    document, window, navigator: { languages }, Intl,
    CustomEvent: class { constructor(type, init) { this.type = type; this.detail = init.detail; } },
    localStorage: {
      getItem(key) { if (blocked) throw new Error('Storage disabled'); return storage.get(key) ?? null; },
      setItem(key, value) { if (blocked) throw new Error('Storage disabled'); storage.set(key, value); }
    }
  });
  vm.runInContext(runtime, context);
  context.LabI18n = window.LabI18n;
  return { api: window.LabI18n, storage, document, nodes, window, context };
}

test('first visit uses the first supported browser language', () => {
  assert.equal(boot().api.locale, 'en');
  assert.equal(boot({ languages: ['ja', 'zh-Hant-TW', 'en'] }).api.locale, 'zh-TW');
  assert.equal(boot({ languages: ['fr', 'en-GB', 'zh-TW'] }).api.locale, 'en');
  assert.equal(boot({ languages: ['de'] }).api.locale, 'zh-TW');
});

test('remembered language takes priority and an invalid preference is ignored', () => {
  assert.equal(boot({ saved: 'zh-TW' }).api.locale, 'zh-TW');
  assert.equal(boot({ languages: ['zh-TW'], saved: 'en' }).api.locale, 'en');
  assert.equal(boot({ saved: 'invalid' }).api.locale, 'en');
});

test('switching updates accessible UI, HTML language, title and storage immediately', () => {
  const { api, nodes, document, storage, window } = boot();
  const node = attrs => ({ attrs, getAttribute(key) { return this.attrs[key]; }, setAttribute(key, value) { this.attrs[key] = value; } });
  const label = node({ 'data-i18n': 'nav.projects' });
  const input = node({ 'data-i18n-placeholder': 'nav.projects', 'data-i18n-aria-label': 'nav.label' });
  const select = node({ 'data-language-select': '' });
  nodes.push(label, input, select);
  api.register({ en: { 'document.title': 'Burger Lab' }, 'zh-TW': { 'document.title': '蟹堡研究室' } });
  let changes = 0;
  window.addEventListener('languagechange', () => changes++);
  api.setLocale('zh-TW');
  assert.equal(document.documentElement.lang, 'zh-Hant');
  assert.equal(document.title, '蟹堡研究室');
  assert.equal(label.textContent, '專案');
  assert.equal(input.attrs.placeholder, '專案');
  assert.equal(input.attrs['aria-label'], '主要頁面');
  assert.equal(select.value, 'zh-TW');
  assert.equal(storage.get(preference), 'zh-TW');
  assert.equal(changes, 1);
  api.setLocale('zh-TW');
  assert.equal(changes, 1);
  assert.equal(api.setLocale('fr'), false);
  assert.equal(api.locale, 'zh-TW');
});

test('language switching works when browser storage is unavailable', () => {
  const { api } = boot({ blocked: true });
  assert.equal(api.setLocale('zh-TW'), true);
  assert.equal(api.t('nav.projects'), '專案');
  assert.equal(api.setLocale('en'), true);
  assert.equal(api.t('nav.projects'), 'Projects');
});

test('language preference synchronizes across tabs and storage clearing', () => {
  const { api, window, storage } = boot();
  storage.set(preference, 'zh-TW');
  window.dispatchEvent({ type: 'storage', key: preference });
  assert.equal(api.locale, 'zh-TW');
  storage.clear();
  window.dispatchEvent({ type: 'storage', key: null });
  assert.equal(api.locale, 'en');
});

test('interpolation preserves user text literally and missing translations fall back', () => {
  const { api } = boot();
  api.register({ en: { greeting: 'Hello, {name}! {count}' }, 'zh-TW': { fallback: '備用文字' } });
  assert.equal(api.t('greeting', { name: '$& <研究>', count: 0 }), 'Hello, $& <研究>! 0');
  assert.equal(api.t('fallback'), '備用文字');
  assert.equal(api.t('unknown.key'), 'unknown.key');
});

test('sample translations never rewrite records or translate user-authored content', () => {
  const { api } = boot();
  api.register({ en: { 'sample.name': 'Thesis' }, 'zh-TW': { 'sample.name': '論文' } });
  const sample = { name: '論文', i18n: { name: 'sample.name' } };
  const user = { name: 'My 論文' };
  const original = JSON.stringify(sample);
  assert.equal(api.sampleText(sample), 'Thesis');
  assert.equal(api.sampleText(user), 'My 論文');
  api.setLocale('zh-TW');
  assert.equal(api.sampleText(sample), '論文');
  assert.equal(api.sampleText(user), 'My 論文');
  assert.equal(JSON.stringify(sample), original);
});

for (const stage of ['stage1', 'stage2', 'stage3']) {
  test(`${stage} has matching English/Traditional Chinese keys and interpolation parameters`, () => {
    let translations;
    vm.runInNewContext(readFileSync(join(root, stage, 'translations.js'), 'utf8'), {
      LabI18n: { register(value) { translations = value; } }
    });
    assert.deepEqual(Object.keys(translations.en).sort(), Object.keys(translations['zh-TW']).sort());
    for (const key of Object.keys(translations.en)) {
      const placeholders = value => [...value.matchAll(/\{(\w+)\}/g)].map(match => match[1]).sort();
      assert.ok(translations.en[key].length, `${key}: English translation is empty`);
      assert.ok(translations['zh-TW'][key].length, `${key}: Chinese translation is empty`);
      assert.deepEqual(placeholders(translations.en[key]), placeholders(translations['zh-TW'][key]), `${key}: parameters differ`);
    }
    const { context, api } = boot();
    vm.runInContext(readFileSync(join(root, stage, 'translations.js'), 'utf8'), context);
    const html = readFileSync(join(root, stage, 'index.html'), 'utf8');
    const keys = [...html.matchAll(/\bt\(['"]([^'"]+)['"]\s*[,)]/g), ...html.matchAll(/data-i18n(?:-placeholder|-aria-label|-title)?="([^"$]+)"/g)].map(match => match[1]);
    for (const locale of ['en', 'zh-TW']) {
      api.setLocale(locale);
      for (const key of keys) assert.notEqual(api.t(key), key, `${locale}: missing ${key}`);
    }
  });
}
