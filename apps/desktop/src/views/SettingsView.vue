<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import LanguageSetting from '../features/settings/LanguageSetting.vue';
import ThemeSetting from '../features/settings/ThemeSetting.vue';
import UpdateChannelSetting from '../features/settings/UpdateChannelSetting.vue';
import AutoConnectSetting from '../features/settings/AutoConnectSetting.vue';
import { useSettingsStore } from '../stores/settings';

const { t } = useI18n();
useSettingsStore();
</script>

<template>
  <div class="settings-view">
    <h2>{{ t('settings.title') }}</h2>

    <section class="settings-section">
      <h3 class="section-title">
        {{ t('settings.sectionAppearance') }}
      </h3>
      <div class="settings-group">
        <ThemeSetting />
        <LanguageSetting />
      </div>
    </section>

    <section class="settings-section">
      <h3 class="section-title">
        {{ t('settings.sectionCluster') }}
      </h3>
      <div class="settings-group">
        <AutoConnectSetting />
      </div>
    </section>

    <section class="settings-section">
      <h3 class="section-title">
        {{ t('settings.sectionUpdate') }}
      </h3>
      <div class="settings-group">
        <UpdateChannelSetting />
      </div>
    </section>
  </div>
</template>

<style scoped>
.settings-view {
  padding: var(--space-6);
  max-width: 600px;
}

.settings-view h2 {
  font-size: var(--font-size-lg);
  color: var(--color-text-primary);
  margin-bottom: var(--space-6);
}

.settings-section {
  margin-bottom: var(--space-6);
}

.section-title {
  font-size: var(--font-size-xs);
  font-weight: 600;
  color: var(--color-text-secondary);
  text-transform: uppercase;
  letter-spacing: 0.04em;
  margin-bottom: var(--space-2);
}

.settings-group {
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  padding: 0 var(--space-4);
}
</style>
