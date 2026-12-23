<script setup lang="ts">
import type { GrowthReport } from '~/components/entities/assistant'
import { formatCurrency } from '~/utils/formatCurrency'
import Facts from './Facts.vue'

const props = defineProps<{ report: GrowthReport }>()
const { t, te, locale } = useI18n()
const period = computed(() => {
    const current = props.report.windows[0]
    if (!current) return ''
    const dates = new Intl.DateTimeFormat(locale.value, { timeZone: current.zone, dateStyle: 'medium' })
    // The upper bound is the start of the next day in the assistant's time zone.
    return dates.formatRange(current.from, new Date(+current.to - 1)) + ' · ' + current.zone
})
const rows = computed(() => props.report.top.map(row => {
    const { categoryId, categoryTitle, expense, baseline, delta, growthPercent, codes, ...details } = row
    const name = categoryTitle || (categoryId === null ? t('catalog.none') : t('ai.category') + ' #' + categoryId)
    return {
        categoryId, name, expense, baseline, delta, codes, details,
        percent: growthPercent === null ? null : new Intl.NumberFormat(locale.value).format(Number(growthPercent))
    }
}))
const money = (value: string) => (/\.\d{3}/.test(value) ? '≈ ' : '') + formatCurrency(value, locale.value)
</script>

<template>
    <section class="space-y-3 wrap-anywhere">
        <h4 class="font-semibold">{{ period }}</h4>
        <p class="text-sm text-muted">
            {{ t('ai.growthComparison') }}
            <span v-if="report.truncated">{{ t('ai.growthShort') }}</span>
        </p>
        <article v-for="row in rows" :key="row.categoryId ?? 'none'" class="space-y-3 rounded-xl bg-default p-4">
            <div class="flex flex-wrap items-center gap-2">
                <h5 class="font-semibold">{{ row.name }}</h5>
                <UBadge v-for="code in row.codes" :key="code" variant="soft">
                    {{ te('ai.' + code) ? t('ai.' + code) : code }}
                </UBadge>
            </div>
            <dl class="grid gap-3 tabular-nums sm:grid-cols-3">
                <div>
                    <dt class="text-sm text-muted">{{ t('ai.delta') }}</dt>
                    <dd class="font-semibold" :title="row.delta">
                        {{ money(row.delta) }} <span v-if="row.percent !== null">({{ row.percent }}%)</span>
                    </dd>
                </div>
                <div>
                    <dt class="text-sm text-muted">{{ t('ai.expense') }}</dt>
                    <dd :title="row.expense">{{ money(row.expense) }}</dd>
                </div>
                <div>
                    <dt class="text-sm text-muted">{{ t('ai.growthAverage') }}</dt>
                    <dd :title="row.baseline">{{ money(row.baseline) }}</dd>
                </div>
            </dl>
            <details v-if="Object.keys(row.details).length" class="AssistantDisclosure">
                <summary>{{ t('ai.growthDetails') }}<UIcon name="i-lucide-chevron-down" /></summary>
                <Facts :value="row.details" />
            </details>
        </article>
        <p v-if="report.other !== '0'" class="text-sm" :title="report.other">
            {{ t('ai.growthOther') }} · {{ money(report.other) }}
        </p>
    </section>
</template>
