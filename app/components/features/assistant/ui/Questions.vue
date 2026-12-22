<script setup lang="ts">
import { ask, simulate, intents, useAssistantRequest, type CategoryOption, type Question } from '~/components/entities/assistant'
import Facts from './Facts.vue'

const props = defineProps<{ pid: number, categories: CategoryOption[] }>()
const { t, locale } = useI18n()
const { run, busy, error } = useAssistantRequest()
const mode = ref('question')
const text = ref('')
const intent = ref('spending')
const category = ref(0)
const period = ref('today')
const months = ref(1)
const target = ref('5000')
const count = ref(1)
const cost = ref('')
const excluded = ref<number[]>([])
const answer = shallowRef<Awaited<ReturnType<typeof ask>>>()
const calculation = shallowRef<Awaited<ReturnType<typeof simulate>>>()
const language = () => locale.value === 'ru' ? 'ru' as const : 'en' as const
const labels = (keys: string[]) => keys.map(value => ({ value, label: t('ai.' + value) }))
const categories = computed(() => [{ label: t('ai.any'), value: 0 }, ...props.categories])
const money = (value: string) => /^\d{1,35}([.,]\d{1,30})?$/.test(value)
const valid = computed(() => {
    if (mode.value === 'replace') return category.value > 0 && Number.isInteger(count.value)
        && count.value >= 0 && (!cost.value || money(cost.value))
    if (mode.value === 'target') return money(target.value)
    if (text.value.trim()) return text.value.length <= 256
    if (intent.value === 'target') return money(target.value)
    return period.value !== 'months' || Number.isInteger(months.value) && months.value >= 1 && months.value <= 12
})

function clear() {
    answer.value = calculation.value = undefined
    error.value = ''
}
watch([text, mode, intent, category, target, excluded, count, cost], clear, { deep: true })
watch([months, period], () => { if (answer.value?.status !== 'clarify') clear() })
async function submit(choice?: number) {
    if (!valid.value || busy.value) return
    clear()
    const monthlyTarget = target.value.replace(',', '.')
    if (mode.value !== 'question') {
        const input = mode.value === 'target' ? { monthlyTarget, excludedCategoryIds: [...excluded.value] }
            : { categoryId: category.value, targetCount: count.value,
                ...(cost.value ? { replacementCost: cost.value.replace(',', '.') } : {}) }
        calculation.value = await run(() => simulate(props.pid, input))
        return
    }
    const input: Question = { locale: language() }
    if (text.value.trim() && !choice) input.text = text.value.trim()
    else {
        input.intent = choice ? 'spending' : intent.value
        if (input.intent === 'target') input.monthlyTarget = monthlyTarget
        if (input.intent === 'spending') {
            if (choice || category.value) input.categoryId = choice || category.value
            if (period.value === 'months') input.months = months.value
            else input.period = period.value
        }
    }
    answer.value = await run(() => ask(props.pid, input))
}
</script>

<template>
    <div class="space-y-5">
        <fieldset :disabled="busy" class="space-y-4">
            <div class="flex flex-wrap gap-2">
                <UButton v-for="name in ['question','replace','target']" :key="name" :aria-pressed="mode === name"
                    :variant="mode === name ? 'soft' : 'ghost'" @click="mode = name">{{ t('ai.' + (name === 'target' ? 'targetMode' : name)) }}</UButton>
            </div>
            <template v-if="mode === 'question'">
                <p class="text-sm text-muted">{{ t('ai.structured') }}</p>
                <UTextarea v-model="text" :disabled="busy" class="w-full" :aria-label="t('ai.question')" :placeholder="t('ai.spending')" />
                <div class="grid gap-1 sm:grid-cols-2">
                    <UButton v-for="item in intents" :key="item" :variant="!text && intent === item ? 'soft' : 'ghost'"
                        class="whitespace-normal text-left" @click="text = ''; intent = item">{{ t('ai.' + item) }}</UButton>
                </div>
            </template>
            <p v-else class="text-sm text-muted">{{ t('ai.simulationHint') }}</p>
            <template v-if="mode === 'question' && ((!text && intent === 'spending') || answer?.status === 'clarify')">
                <UFormField :label="t('ai.period')">
                    <USelect v-model="period" :items="labels(['today','yesterday','week','lastWeek','month','lastMonth','months'])" />
                </UFormField>
                <UInputNumber v-if="period === 'months'" v-model="months" :min="1" :max="12" :aria-label="t('ai.months')" />
                <UFormField v-if="!text" :label="t('ai.category')">
                    <USelectMenu v-model="category" :items="categories" value-key="value" class="w-full" />
                </UFormField>
            </template>
            <UFormField v-if="mode === 'target' || mode === 'question' && !text && intent === 'target'" :label="t('ai.monthlyTarget')">
                <UInput v-model="target" inputmode="decimal" />
            </UFormField>
            <UFormField v-if="mode === 'target'" :label="t('ai.exclude')">
                <USelectMenu v-model="excluded" multiple value-key="value" :items="props.categories" class="w-full" />
            </UFormField>
            <template v-if="mode === 'replace'">
                <UFormField :label="t('ai.category')"><USelectMenu v-model="category" :items="props.categories" value-key="value" class="w-full" /></UFormField>
                <UFormField :label="t('ai.targetCount')"><UInputNumber v-model="count" :min="0" /></UFormField>
                <UFormField :label="t('ai.replacementCost')"><UInput v-model="cost" inputmode="decimal" /></UFormField>
            </template>
            <p v-if="!valid" class="text-error">{{ t('ai.invalid') }}</p>
            <UButton :loading="busy" :disabled="!valid" @click="submit()">{{ t(mode === 'question' ? 'ai.ask' : 'ai.calculate') }}</UButton>
        </fieldset>
        <p v-if="error" role="alert">{{ t(error) }}</p>
        <div v-if="answer" class="space-y-3 rounded-xl bg-muted p-4" aria-live="polite">
            <h3 class="font-semibold">{{ t('ai.' + answer.status) }}</h3>
            <p v-if="answer.reason && $te('ai.' + answer.reason)">{{ t('ai.' + answer.reason) }}</p>
            <p v-if="answer.choices?.length">{{ t('ai.askPeriod') }}</p>
            <UButton v-for="item in answer.choices" :key="item.id" variant="soft" @click="submit(item.id)">{{ item.path }} #{{ item.id }}</UButton>
            <UButton v-if="answer.choices" variant="ghost" @click="text = ''; clear()">{{ t('ai.cancel') }}</UButton>
            <Facts v-if="answer.parameters" :value="answer.parameters" />
            <Facts v-if="answer.current" :value="answer.current" />
        </div>
        <div v-if="calculation" class="rounded-xl bg-muted p-4">
            <p v-if="calculation.goal === null">{{ t('ai.insufficient_history') }}</p>
            <Facts v-else :value="calculation" />
            <p v-if="calculation.net === null">{{ t('ai.unknownNet') }}</p>
        </div>
    </div>
</template>
