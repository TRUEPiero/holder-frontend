<script setup lang="ts">
import { LanguageSwitch } from '~/components/features/language-switch'
import { AppearancePicker } from '~/components/features/appearance'

defineProps<{ controlled?: boolean }>()
const open = defineModel<boolean>('open', { default: false })
const { t } = useI18n()
</script>

<template>
    <UModal v-model:open="open" :title="t('look.preferences')" :ui="{ content: 'max-w-md', body: 'space-y-6' }">
        <UButton v-if="!controlled" type="button" class="PreferencesButton" icon="i-lucide-settings-2"
            variant="ghost" color="neutral" :aria-label="t('look.preferences')"
            :title="t('look.preferences')" />
        <template #body>
            <div>
                <h3 class="mb-2 text-sm font-semibold">{{ t('language.label') }}</h3>
                <LanguageSwitch />
            </div>
            <AppearancePicker />
        </template>
    </UModal>
</template>
