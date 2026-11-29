import { defineStore } from 'pinia';
import { ref, watch } from 'vue';
import { i18n } from '../i18n';

export type Theme = 'light' | 'dark' | 'system';
export type Language = 'ko' | 'en';
export type UpdateChannel = 'stable' | 'beta';

const STORAGE_THEME = 'kide:theme';
const STORAGE_LANG = 'kide:language';
const STORAGE_UPDATE_CHANNEL = 'kide:update-channel';
const STORAGE_AUTO_CONNECT = 'kide:auto-connect';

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
  const savedChannel = (localStorage.getItem(STORAGE_UPDATE_CHANNEL) as UpdateChannel | null) ?? 'stable';

  const theme = ref<Theme>(savedTheme);
  const language = ref<Language>(savedLang);
  const updateChannel = ref<UpdateChannel>(savedChannel);
  /** Connect the last used cluster on start-up. On unless turned off. */
  const autoConnect = ref<boolean>(localStorage.getItem(STORAGE_AUTO_CONNECT) !== 'false');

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

  watch(updateChannel, (val) => {
    localStorage.setItem(STORAGE_UPDATE_CHANNEL, val);
  });

  watch(autoConnect, (val) => {
    localStorage.setItem(STORAGE_AUTO_CONNECT, String(val));
  });

  function setTheme(val: Theme) {
    theme.value = val;
  }

  function setLanguage(val: Language) {
    language.value = val;
  }

  function setUpdateChannel(val: UpdateChannel) {
    updateChannel.value = val;
  }

  function setAutoConnect(val: boolean) {
    autoConnect.value = val;
  }

  return {
    theme,
    language,
    updateChannel,
    autoConnect,
    setTheme,
    setLanguage,
    setUpdateChannel,
    setAutoConnect,
  };
});
