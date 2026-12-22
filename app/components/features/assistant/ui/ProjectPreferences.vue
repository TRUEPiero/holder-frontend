<script setup lang="ts">
import { changed, saveSettings, strategies, topics, useAssistantRequest, type Settings, type CategoryOption } from '~/components/entities/assistant'

const props = defineProps<{ pid: number, value: Settings, categories: CategoryOption[] }>()
const emit = defineEmits<{ saved: [value: Settings], reload: [] }>()
const { t, locale } = useI18n()
const { busy, write, error } = useAssistantRequest()
const form = ref(structuredClone(toRaw(props.value)))
const labels = (values: string[]) => values.map(value => ({ value, label: t('ai.' + value) }))
const days = computed(() => Array.from({ length: 7 }, (_, i) => ({
    value: i + 1, label: new Intl.DateTimeFormat(locale.value, { weekday: 'long' }).format(new Date(2024, 0, i + 1))
})))
const valid = computed(() => /^([01]\d|2[0-3]):[0-5]\d$/.test(form.value.weeklyTime))
async function submit(enabled: boolean) {
    const patch = changed(props.value, { ...form.value, enabled })
    const body = enabled ? patch : { revision: props.value.revision, enabled: false }
    const result = await write(body, key => saveSettings(props.pid, body, key))
    if (result) emit('saved', result)
}
</script>

<template>
    <fieldset class="space-y-5" :disabled="busy">
        <p class="max-w-2xl text-muted">{{ t('ai.intro') }}</p>
        <template v-if="value.enabled">
            <UFormField :label="t('ai.strategy')"><USelect v-model="form.strategy" :items="labels(strategies)" /></UFormField>
            <p v-if="form.strategy === 'debt'">{{ t('ai.debtHint') }}</p>
            <UFormField :label="t('ai.topics')" :help="t('ai.topicHint')">
                <UCheckboxGroup v-model="form.allowedTopics" :items="labels(topics)" />
            </UFormField>
            <UFormField :label="t('ai.exclude')">
                <USelectMenu v-model="form.excludedCategoryIds" multiple value-key="value" :items="categories" class="w-full" />
            </UFormField>
            <h3 class="font-semibold">Telegram · {{ value.effectiveSettings.zone }}</h3>
            <p v-if="!value.effectiveSettings.dailyLimit">{{ t('ai.silent') }}</p>
            <p v-if="!value.capabilities.telegram">{{ t('alerts.unlinked') }}</p>
            <template v-else>
                <UCheckbox v-model="form.weeklyEnabled" :label="t('ai.weekly')" />
                <div v-if="form.weeklyEnabled" class="flex flex-wrap gap-3">
                    <UFormField :label="t('ai.day')"><USelect v-model="form.weeklyDay" :items="days" /></UFormField>
                    <UFormField :label="t('ai.time')" :error="valid ? undefined : t('ai.invalid')">
                        <UInput v-model="form.weeklyTime" maxlength="5" />
                    </UFormField>
                </div>
                <UFormField :label="t('ai.urgent')"><UCheckboxGroup v-model="form.urgentTypes" :items="labels(['A04','A06','D01'])" /></UFormField>
            </template>
            <NuxtLink class="block text-primary" to="/user/settings">{{ t('ai.personal') }}</NuxtLink>
        </template>
        <p v-if="error" role="alert">{{ t(error) }} <UButton variant="link" @click="emit('reload')">{{ t('ai.recheck') }}</UButton></p>
        <div class="flex flex-wrap gap-2">
            <UButton :loading="busy" :disabled="!valid || value.enabled && JSON.stringify(form) === JSON.stringify(value)"
                @click="submit(true)">{{ t(value.enabled ? 'ai.saveButton' : 'ai.enable') }}</UButton>
            <UButton v-if="value.enabled" color="error" variant="ghost" @click="submit(false)">{{ t('ai.disable') }}</UButton>
        </div>
    </fieldset>
</template>
