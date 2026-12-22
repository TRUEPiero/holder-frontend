<script setup lang="ts">
import { Facts } from '~/components/features/assistant'
import { formatCurrency } from '~/utils/formatCurrency'

const props = defineProps<{
    report: Record<string, unknown>
    categories: { value: number, label: string }[]
}>()
const { t, locale } = useI18n()
const sections = ['weekly', 'monthly', 'habits', 'stability'] as const
const selected = ref<typeof sections[number]>('weekly')
const rows = computed(() => {
    const data = props.report[selected.value]
    if (!Array.isArray(data)) return []
    return data.filter(isRecord)
})
const categoryNames = computed(() => new Map(props.categories.map(row => [row.value, row.label])))
function category(id: unknown) {
    if (typeof id !== 'number') return t('catalog.none')
    return categoryNames.value.get(id)?.replace(/ #\d+$/, '') ?? t('ai.category') + ' #' + id
}
function money(value: unknown) {
    return typeof value === 'string' || typeof value === 'number' ? formatCurrency(value, locale.value) : '—'
}
function details(row: Record<string, unknown>) {
    return Object.fromEntries(Object.entries(row).filter(([key]) => !['categoryId', 'expense', 'delta'].includes(key)))
}
function isRecord(value: unknown): value is Record<string, unknown> {
    return !!value && typeof value === 'object' && !Array.isArray(value)
}
const habits = computed(() => {
    const data = props.report.habits
    if (!isRecord(data)) return
    const { contributions, ...metrics } = data
    return { metrics, contributions: Array.isArray(contributions) ? contributions.filter(isRecord) : [] }
})
</script>

<template>
    <div class="AnalysisReport">
        <div class="flex flex-wrap items-center justify-between gap-3">
            <div class="flex flex-wrap gap-1">
                <UButton v-for="key in sections" :key="key" :aria-pressed="selected === key"
                    :variant="selected === key ? 'soft' : 'ghost'" @click="selected = key">
                    {{ t('ai.analysis.' + key) }}
                </UButton>
            </div>
            <UBadge v-if="report.quality === 'sufficient' || report.quality === 'partial'"
                :color="report.quality === 'partial' ? 'warning' : 'neutral'" variant="soft">
                {{ t('ai.' + report.quality) }}
            </UBadge>
        </div>
        <div v-if="selected === 'weekly' || selected === 'monthly'" :key="selected">
            <p v-if="!rows.length" class="text-sm text-muted">{{ t('ai.empty') }}</p>
            <template v-else>
                <div class="AnalysisLine text-sm text-muted">
                    <span>{{ t('ai.category') }}</span>
                    <span>{{ t('ai.expense') }}</span>
                    <span>{{ t('ai.delta') }}</span>
                </div>
                <details v-for="(row, index) in rows" :key="index">
                    <summary class="AnalysisLine">
                        <span class="font-medium">{{ category(row.categoryId) }}</span>
                        <strong>{{ money(row.expense) }}</strong>
                        <span>{{ money(row.delta) }}</span>
                        <UIcon name="i-lucide-chevron-down" />
                    </summary>
                    <Facts :value="details(row)" />
                </details>
            </template>
        </div>
        <div v-else-if="selected === 'habits' && habits" class="space-y-4">
            <Facts :value="habits.metrics" />
            <h3 v-if="habits.contributions.length" class="font-semibold">{{ t('ai.contributions') }}</h3>
            <div v-for="(item, i) in habits.contributions" :key="i" class="flex justify-between gap-4">
                <span>{{ category(item?.categoryId) }}</span>
                <strong>{{ money(item?.amount) }}</strong>
            </div>
        </div>
        <Facts v-else-if="selected === 'stability' && report.stability" :value="report.stability" />
        <p v-else class="text-muted">{{ t('ai.insufficient_history') }}</p>
    </div>
</template>

<style scoped>
.AnalysisReport {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 16px;
    font-variant-numeric: tabular-nums;
}
.AnalysisLine {
    display: grid;
    grid-template-columns: minmax(0, 1.4fr) repeat(2, minmax(0, 1fr)) 16px;
    align-items: center;
    gap: 12px;
    padding: 12px 8px;
    text-align: right;
}
.AnalysisLine > :first-child { text-align: left; }
details { border-top: 1px solid var(--assistant-line); }
summary { cursor: pointer; }
summary::-webkit-details-marker { display: none; }
summary:hover { background: var(--field-surface); }
details[open] summary > :last-child { transform: rotate(180deg); }
details > dl { padding: 12px; background: var(--field-surface); }
@media (max-width: 639px) {
    .AnalysisLine { grid-template-columns: repeat(2, minmax(0, 1fr)) 16px; gap: 6px; font-size: .875rem; }
    .AnalysisLine > :first-child { grid-column: 1 / -1; }
    div.AnalysisLine > :first-child { display: none; }
    .AnalysisLine > :nth-child(2) { text-align: left; }
}
</style>
