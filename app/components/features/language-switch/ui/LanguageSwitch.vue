<script setup lang="ts">
const { locale, t } = useI18n()
const { select, busy, failed } = useNuxtApp().$language
const languages = { ru: 'Русский', en: 'English' } as const
</script>

<template>
    <div class="language-switch">
        <div role="group" :aria-label="t('language.label')" :aria-busy="busy">
            <button v-for="(label, code) in languages" :key="code" type="button"
                :lang="code" :aria-label="label" :title="label"
                :aria-pressed="locale === code" :aria-disabled="busy"
                @click="select(code)">
                {{ code.toUpperCase() }}
            </button>
        </div>
        <p v-if="failed" role="alert">{{ t('language.error') }}</p>
    </div>
</template>

<style scoped>
.language-switch { max-width: 100%; overflow-wrap: anywhere; }
[role=group] { display: inline-flex; gap: .125rem; padding: .125rem; border-radius: .6rem; background: var(--ui-bg-elevated); }
button { min-width: 2rem; min-height: 2rem; border-radius: .45rem; font-size: .75rem; cursor: pointer; }
button[aria-pressed=true] { background: var(--ui-bg); color: var(--ui-text-highlighted); font-weight: 700; text-decoration: underline; text-underline-offset: .2rem; }
button:focus-visible { outline: 2px solid var(--ui-primary); }
[role=alert] { font-size: .8rem; }
</style>
