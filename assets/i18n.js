/* Shared, dependency-free localization. Classic scripts also work over file://. */
(() => {
  'use strict';

  const STORAGE_KEY = 'tomato-lab-language';
  const catalogs = {
    en: {
      'language.label': '語言 / Language',
      'app.name': 'Burger Lab',
      'nav.label': 'Main navigation',
      'nav.projects': 'Projects',
      'nav.results': 'Results',
      'nav.gacha': 'Gacha',
      'sync.loading': 'Loading data…',
      'sync.local': 'Data saved in this browser',
      'sync.cloud': 'Data saved to your Claude account',
      'common.undo': 'Undo'
    },
    'zh-TW': {
      'language.label': '語言 / Language',
      'app.name': '蟹堡研究室',
      'nav.label': '主要頁面',
      'nav.projects': '專案',
      'nav.results': '成果',
      'nav.gacha': '扭蛋',
      'sync.loading': '讀取資料中…',
      'sync.local': '資料存在這個瀏覽器',
      'sync.cloud': '資料已存到你的 Claude 帳號',
      'common.undo': '復原'
    }
  };

  function normalize(value) {
    if (typeof value !== 'string') return null;
    const language = value.toLowerCase().split(/[-_]/)[0];
    return language === 'en' ? 'en' : language === 'zh' ? 'zh-TW' : null;
  }

  function preferredLocale() {
    for (const language of navigator.languages || [navigator.language]) {
      const supported = normalize(language);
      if (supported) return supported;
    }
    return 'zh-TW';
  }

  function savedLocale() {
    try { return normalize(localStorage.getItem(STORAGE_KEY)); }
    catch (_) { return null; }
  }

  let locale = savedLocale() || preferredLocale();

  function message(key) {
    return catalogs[locale][key] ?? catalogs['zh-TW'][key] ?? catalogs.en[key];
  }

  function t(key, params = {}) {
    const template = message(key) ?? key;
    return String(template).replace(/\{(\w+)\}/g, (token, name) =>
      Object.prototype.hasOwnProperty.call(params, name) ? String(params[name]) : token);
  }

  function apply(root = document) {
    document.documentElement.lang = locale === 'zh-TW' ? 'zh-Hant' : 'en';
    if (root === document && message('document.title')) document.title = t('document.title');
    const bindings = {
      'data-i18n': null,
      'data-i18n-placeholder': 'placeholder',
      'data-i18n-aria-label': 'aria-label',
      'data-i18n-title': 'title'
    };
    for (const [binding, attribute] of Object.entries(bindings)) {
      const nodes = [...root.querySelectorAll('[' + binding + ']')];
      if (root.matches?.('[' + binding + ']')) nodes.unshift(root);
      for (const node of nodes) {
        const value = t(node.getAttribute(binding));
        if (attribute) node.setAttribute(attribute, value);
        else node.textContent = value;
      }
    }
    root.querySelectorAll('[data-language-select]').forEach(select => { select.value = locale; });
  }

  function setLocale(value, persist = true) {
    const next = normalize(value);
    if (!next) return false;
    if (persist) {
      try { localStorage.setItem(STORAGE_KEY, next); } catch (_) { /* Private browsing still works. */ }
    }
    if (next === locale) return true;
    const previousLocale = locale;
    locale = next;
    apply();
    window.dispatchEvent(new CustomEvent('languagechange', { detail: { locale, previousLocale } }));
    return true;
  }

  window.LabI18n = Object.freeze({
    get locale() { return locale; },
    t,
    apply,
    setLocale,
    register(translations) {
      for (const language of Object.keys(catalogs)) {
        for (const [key, value] of Object.entries(translations[language] || {})) {
          if (typeof value === 'string') catalogs[language][key] = value;
        }
      }
      apply();
    },
    formatNumber(value) { return new Intl.NumberFormat(locale).format(value); },
    sampleText(record, field = 'name') {
      const key = record?.i18n?.[field];
      return key && message(key) != null ? t(key) : (record?.[field] ?? '');
    }
  });

  document.documentElement.lang = locale === 'zh-TW' ? 'zh-Hant' : 'en';
  document.addEventListener('DOMContentLoaded', () => apply());
  document.addEventListener('change', event => {
    if (event.target.matches('[data-language-select]')) setLocale(event.target.value);
  });
  window.addEventListener('storage', event => {
    if (event.key === STORAGE_KEY || event.key === null) {
      setLocale(savedLocale() || preferredLocale(), false);
    }
  });
})();
