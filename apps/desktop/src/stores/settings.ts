import { defineStore } from 'pinia';
import { ref, watch } from 'vue';
import { i18n } from '../i18n';

export type Theme = 'light' | 'dark' | 'system';
export type Language = 'ko' | 'en';

const STORAGE_THEME = 'kide:theme';
const STORAGE_LANG = 'kide:language';

function resolveTheme(pref: Theme): 'light' | 'dark' {
  if (pref === 'system') {
    return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  }
  return pref;
}

function applyTheme(pref: Theme) {
  document.documentElement.dataset.theme = resolveTheme(pref);
}

export const useSettingsStore = defineStore('settings', () => {
  const savedTheme = (localStorage.getItem(STORAGE_THEME) as Theme | null) ?? 'system';
  const savedLang = (localStorage.getItem(STORAGE_LANG) as Language | null) ?? 'ko';

  const theme = ref<Theme>(savedTheme);
  const language = ref<Language>(savedLang);

  applyTheme(theme.value);
  i18n.global.locale.value = language.value;

  let mediaQuery: MediaQueryList | null = null;

  function onSystemThemeChange() {
    if (theme.value === 'system') {
      applyTheme('system');
    }
  }

  function setupSystemWatcher() {
    mediaQuery?.removeEventListener('change', onSystemThemeChange);
    if (theme.value === 'system') {
      mediaQuery = window.matchMedia('(prefers-color-scheme: light)');
      mediaQuery.addEventListener('change', onSystemThemeChange);
    }
  }

  setupSystemWatcher();

  watch(theme, (val) => {
    localStorage.setItem(STORAGE_THEME, val);
    applyTheme(val);
    setupSystemWatcher();
  });

  watch(language, (val) => {
    localStorage.setItem(STORAGE_LANG, val);
    i18n.global.locale.value = val;
  });

  function setTheme(val: Theme) {
    theme.value = val;
  }

  function setLanguage(val: Language) {
    language.value = val;
  }

  return { theme, language, setTheme, setLanguage };
});
