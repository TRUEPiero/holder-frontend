<script setup lang="ts">
import { modes, palettes, useAppearance } from '~/composables/appearance'

const { t } = useI18n()
const { mode, palette } = useAppearance()
const icons = { system: 'i-lucide-monitor', light: 'i-lucide-sun', dark: 'i-lucide-moon' }
const modeItems = computed(() => modes.map(value => ({ value, label: t('look.' + value), icon: icons[value] })))
const paletteItems = computed(() => palettes.map(value => ({ value, label: t('look.' + value) })))
</script>

<template>
    <div class="Appearance">
        <URadioGroup v-model="mode" :legend="t('look.mode')" :items="modeItems">
            <template #label="{ item }">
                <UIcon :name="item.icon" class="size-5" /> {{ item.label }}
            </template>
        </URadioGroup>
        <URadioGroup v-model="palette" :legend="t('look.palette')" :items="paletteItems">
            <template #label="{ item }">
                <span class="swatch" :class="item.value" /> {{ item.label }}
            </template>
        </URadioGroup>
    </div>
</template>

<style scoped>
.Appearance { display: grid; gap: 24px; }
.Appearance :deep([data-slot=item]) { align-items: center; padding-inline: 12px; border-radius: var(--control-radius); }
.Appearance :deep([data-slot=item]:hover) { background: var(--canvas); }
.Appearance :deep([data-slot=item]:has([aria-checked=true])) { background: var(--tint); }
.Appearance :deep([data-slot=wrapper]) { flex: 1; }
.Appearance :deep([data-slot=label]) { display: flex; align-items: center; gap: 12px; min-height: 44px; cursor: pointer; }
.swatch { width: 22px; height: 22px; border-radius: 50%; }
.cobalt { background: linear-gradient(135deg,#91b4ff 50%,#2454c6 50%); }
.indigo { background: linear-gradient(135deg,#baabff 50%,#5b43b5 50%); }
.terracotta { background: linear-gradient(135deg,#f6a486 50%,#9f4329 50%); }
</style>
