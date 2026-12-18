<script setup lang="ts">
import { modes, palettes, useAppearance } from '~/composables/appearance'

const { t } = useI18n()
const { mode, palette } = useAppearance()
const icons = { system: 'i-lucide-monitor', light: 'i-lucide-sun', dark: 'i-lucide-moon' }
const id = useId()
</script>

<template>
    <div class="Appearance">
        <fieldset>
            <legend>{{ t('look.mode') }}</legend>
            <label v-for="name in modes" :key="name">
                <UIcon :name="icons[name]" />
                {{ t('look.' + name) }}
                <input v-model="mode" :name="id + '-mode'" type="radio" :value="name">
            </label>
        </fieldset>
        <fieldset>
            <legend>{{ t('look.palette') }}</legend>
            <label v-for="name in palettes" :key="name">
                <span class="swatch" :class="name" />
                {{ t('look.' + name) }}
                <input v-model="palette" :name="id + '-palette'" type="radio" :value="name">
            </label>
        </fieldset>
    </div>
</template>

<style scoped>
.Appearance { display: grid; gap: 24px; }
legend { font-size: .875rem; font-weight: 600; margin-bottom: 8px; }
fieldset { min-width: 0; }
label { display: flex; padding: 0 12px; align-items: center; gap: 12px; min-height: 44px; cursor: pointer; border-radius: var(--control-radius); }
label:hover { background: var(--canvas); }
label:has(:checked) { background: var(--tint); }
input { margin-left: auto; width: 18px; height: 18px; }
.swatch { width: 22px; height: 22px; border-radius: 50%; }
.cobalt { background: linear-gradient(135deg,#91b4ff 50%,#2454c6 50%); }
.indigo { background: linear-gradient(135deg,#baabff 50%,#5b43b5 50%); }
.terracotta { background: linear-gradient(135deg,#f6a486 50%,#9f4329 50%); }
</style>
