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
        <div class="flex flex-wrap items-end justify-between gap-4">
            <div>
                <h2 class="text-lg font-semibold">{{ t('ai.weeklyReport') }} · {{ zone }}</h2>
                <p class="text-sm text-muted">{{ t('ai.compare') }}</p>
            </div>
            <div class="flex flex-wrap items-end gap-2">
                <CalendarField v-model="start" :label="t('ai.weekStart')" :max="max" />
                <UButton variant="soft" icon="i-lucide-refresh-cw" :disabled="!valid" :loading="busy" @click="load">
                    {{ t('ai.retry') }}
                </UButton>
            </div>
        </div>
        <p v-if="!valid || error" role="alert">{{ t(error || 'ai.invalid') }}</p>
        <table v-if="reports.length" class="AssistantReport">
            <thead>
                <tr>
                    <th scope="col">{{ t('ai.period') }}</th>
                    <th scope="col">{{ t('ai.income') }}</th>
                    <th scope="col">{{ t('ai.expense') }}</th>
                </tr>
            </thead>
            <tbody>
                <tr v-for="row in reports" :key="row.period.from.toISOString()">
                    <th scope="row">
                        {{ row.period.from.toLocaleDateString(locale, { timeZone: zone }) }} –
                        {{ new Date(+row.period.to - 1).toLocaleDateString(locale, { timeZone: zone }) }}
                        <small v-if="!row.complete" class="block text-muted">{{ t('ai.partial') }}</small>
                        <small v-if="row.income === '0' && row.expense === '0'" class="block text-muted">{{ t('ai.noActivity') }}</small>
                    </th>
                    <td v-for="key in (['income', 'expense'] as const)" :key="key">
                        <span class="sm:hidden text-muted text-xs">{{ t('ai.' + key) }}</span>
                        <strong>{{ formatCurrency(row[key], locale) }}</strong>
                    </td>
                </tr>
            </tbody>
        </table>
    </section>
</template>
