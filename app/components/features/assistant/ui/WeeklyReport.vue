<script setup lang="ts">
import { lastMonday, shiftDate, weekly, useAssistantRequest } from '~/components/entities/assistant'
import CalendarField from '~/components/shared/ui/CalendarField.vue'
import { formatCurrency } from '~/utils/formatCurrency'

const props = defineProps<{ pid: number, zone: string }>()
const { t, locale } = useI18n()
const { run, busy, error } = useAssistantRequest()
const max = lastMonday(props.zone)
const start = ref(max)
const reports = shallowRef<Awaited<ReturnType<typeof weekly>>[]>([])
const valid = computed(() => start.value <= max && new Date(start.value).getUTCDay() === 1)
async function load() {
    reports.value = []
    if (!valid.value) return
    const dates = Array.from({ length: 5 }, (_, i) => shiftDate(start.value, -7 * i))
    const result = await run(() => Promise.all(dates.map(date => weekly(props.pid, date))))
    if (result) reports.value = result
}
onMounted(load)
</script>

<template>
    <section class="space-y-4">
        <h2 class="text-lg font-semibold">{{ t('ai.weeklyReport') }} · {{ zone }}</h2>
        <div class="flex flex-wrap items-end gap-3">
            <CalendarField v-model="start" :label="t('ai.weekStart')" :max="max" />
            <UButton :disabled="!valid" :loading="busy" @click="load">{{ t('ai.retry') }}</UButton>
        </div>
        <p v-if="!valid || error" role="alert">{{ t(error || 'ai.invalid') }}</p>
        <p v-if="reports.length">{{ t('ai.compare') }}</p>
        <div v-for="(row, i) of reports" :key="row.period.from.toISOString()" class="grid gap-2 rounded-xl p-3 sm:grid-cols-3"
            :class="i === 0 ? 'bg-primary/10' : 'bg-muted'">
            <strong>{{ row.period.from.toLocaleDateString(locale, { timeZone: zone }) }} –
                {{ new Date(+row.period.to - 1).toLocaleDateString(locale, { timeZone: zone }) }}</strong>
            <p>{{ t('ai.income') }} · {{ formatCurrency(row.income, locale) }}</p>
            <p>{{ t('ai.expense') }} · {{ formatCurrency(row.expense, locale) }}</p>
            <small v-if="!row.complete">{{ t('ai.partial') }}</small>
            <small v-if="row.income === '0' && row.expense === '0'">{{ t('ai.noActivity') }}</small>
        </div>
    </section>
</template>
