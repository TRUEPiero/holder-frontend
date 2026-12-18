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
                {{ label }}
            </button>
        </div>
        <p v-if="failed" role="alert">{{ t('language.error') }}</p>
    </div>
</template>

<style scoped>
.language-switch { max-width: 100%; overflow-wrap: anywhere; }
[role=group] { display: flex; gap: 4px; padding: 4px; border-radius: var(--inner-radius); background: var(--canvas); }
button { flex: 1; border-radius: var(--control-radius); font-size: .875rem; }
button[aria-pressed=true] { background: var(--ui-bg); color: var(--accent); font-weight: 600; box-shadow: 0 1px 3px var(--line); }
button:focus-visible { outline: 2px solid var(--ui-primary); }
[role=alert] { font-size: .8rem; }
</style>
