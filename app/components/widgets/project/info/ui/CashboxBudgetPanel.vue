<script setup lang="ts">
import { PersonalAlerts } from '~/components/features/personal-alerts'
import { CreateBudget } from '~/components/features/budget-create'
import { failureKey } from '~/composables/request'
import { formatCurrency } from '~/utils/formatCurrency'
import { useBudget } from '../model/useBudget'
import { budgetDayUnit, budgetProgress } from '../lib/insights'

const props = defineProps<{ projectId: number, cashboxId: number }>()
const project = useProjectStore()
const { t, locale } = useI18n()
const { isCurrent, active, insights, history, expanded, limit, denied, uncertain, refresh, periods, reconcile,
    loading, failure, listing, listFailure } = useBudget(props.projectId, props.cashboxId)
const zone = Intl.DateTimeFormat().resolvedOptions().timeZone
const progress = computed(() => insights.value && budgetProgress(insights.value.usedPercent, locale.value))
const days = computed(() => new Intl.DateTimeFormat(locale.value, {
    day: 'numeric', month: 'short', year: 'numeric', timeZone: zone
}))
const dates = computed(() => new Intl.DateTimeFormat(locale.value, { dateStyle: 'medium', timeStyle: 'short', timeZone: zone }))
function period(start: Date, end: Date) {
    const fullDays = start.getHours() === 0 && start.getMinutes() === 0 && start.getSeconds() === 0
        && start.getMilliseconds() === 0 && end.getHours() === 23 && end.getMinutes() === 59 && end.getSeconds() === 59
    return (fullDays ? days : dates).value.formatRange(start, end)
}
function money(value: string) {
    return /e|\.\d{3}/i.test(value) ? value + ' RUB' : formatCurrency(value, locale.value)
}
const remainingLabel = computed(() => {
    const value = active.value?.remaining ?? ''
    if (/^-?0+(\.0+)?(e[+-]?\d+)?$/i.test(value)) return 'budget.exhausted'
    return value.startsWith('-') ? 'budget.over' : 'budget.left'
})
function toggle() {
    expanded.value = !expanded.value
    if (expanded.value) void periods()
}
</script>

<template>
    <section class="Budget" :aria-label="t('budget.heading')">
        <header class="flex items-center justify-between gap-2">
            <h2 class="font-semibold">{{ t('budget.heading') }}<span v-if="active?.title"> · {{ active.title }}</span></h2>
            <UButton v-if="!denied" variant="ghost" color="neutral" icon="i-lucide-refresh-cw"
                :aria-label="t('summary.refresh')" :title="t('summary.refresh')"
                :loading="loading" @click="refresh()" />
        </header>
        <p v-if="denied" role="alert">{{ t('errors.forbidden') }}</p>
        <template v-else>
            <p v-if="uncertain" role="status">{{ t('budget.stale') }}</p>
            <p v-if="loading" role="status">{{ t('budget.loading') }}</p>
            <p v-else-if="failure" role="alert">{{ t(failureKey(failure)) }}</p>
            <p v-else-if="active === null">{{ t('budget.empty') }}</p>
            <div v-else-if="active">
                <small :title="t('budget.zone', { zone })">
                    {{ period(active.startDate, active.endDate) }} · {{ t('budget.local') }}
                </small>
                <p v-if="active.description" class="note">{{ active.description }}</p>
                <dl>
                    <div><dt>{{ t('budget.limit') }}</dt><dd>{{ money(active.amount) }}</dd></div>
                    <div><dt>{{ t('budget.spent') }}</dt><dd>{{ money(active.spent) }}</dd></div>
                    <div><dt>{{ t(remainingLabel) }}</dt><dd>{{ money(active.remaining) }}</dd></div>
                </dl>
                <div v-if="insights && progress" class="BudgetInsights">
                    <UProgress :model-value="progress.value" :max="100" size="sm" aria-hidden="true"
                        :color="remainingLabel === 'budget.over' ? 'error' : 'primary'" />
                    <div class="InsightValues">
                        <span>{{ t('budget.used', { percent: progress.label }) }}</span>
                        <span>{{ t('budget.days.' + budgetDayUnit(insights.remainingDays, locale),
                            { days: insights.remainingDays }) }} (UTC)</span>
                        <span v-if="insights.dailyRecommendation === null">{{ t('budget.noDaily') }}</span>
                        <span v-else>{{ t('budget.daily') }} <b>{{ money(insights.dailyRecommendation) }}</b></span>
                    </div>
                </div>
                <small v-else-if="insights === null" role="status">{{ t('budget.insightsUnavailable') }}</small>
            </div>
            <div class="BudgetActions">
                <PersonalAlerts :pid="projectId" :cid="cashboxId" />
                <CreateBudget v-if="project.canEdit" :is-current="isCurrent" :project-id="projectId" :cashbox-id="cashboxId" @reconcile="reconcile" />
                <button type="button" class="HistoryToggle" :aria-expanded="expanded" @click="toggle">
                    {{ t('budget.history') }}
                    <UIcon name="i-lucide-chevron-down" :class="{ 'rotate-180': expanded }" />
                </button>
            </div>
            <div v-if="expanded">
                <p v-if="listing" role="status">{{ t('budget.loading') }}</p>
                <div v-else-if="listFailure" role="alert">
                    {{ t(failureKey(listFailure)) }}
                    <UButton variant="outline" @click="periods(true)">{{ t('summary.refresh') }}</UButton>
                </div>
                <template v-else-if="history">
                    <p v-if="!history.length">{{ t('budget.none') }}</p>
                    <ol v-else>
                        <li v-for="(row, index) in history.slice(0, limit)" :key="index">
                            <div>
                                <strong v-if="row.title">{{ row.title }}</strong>
                                <span v-if="row.description" class="note">{{ row.title ? ' · ' : '' }}{{ row.description }}</span>
                                <small :title="t('budget.zone', { zone })">{{ period(row.startDate, row.endDate) }}</small>
                            </div>
                            <div class="HistoryLimit">
                                <b><span class="sr-only">{{ t('budget.limit') }} </span>{{ money(row.amount) }}</b>
                                <small>{{ t(row.isActive ? 'budget.enabled' : 'budget.disabled') }}</small>
                            </div>
                        </li>
                    </ol>
                    <UButton v-if="limit < history.length" variant="outline" @click="limit += 5">{{ t('budget.more') }}</UButton>
                </template>
            </div>
        </template>
    </section>
</template>

<style scoped>
.Budget { border-top: 1px solid var(--line); padding-top: 12px; overflow-wrap: anywhere; }
h2 { font-size: 1.125rem; }
h2 span { font-weight: 500; }
small { display: block; }
small, dt, .note { color: var(--secondary-ink); font-size: .875rem; }
dl { display: grid; grid-template-columns: repeat(auto-fit,minmax(min(180px,100%),1fr)); gap: 14px; margin-block: 20px 12px; }
dd, b { font-weight: 600; font-variant-numeric: tabular-nums; }
dd { font-size: 1.125rem; margin-top: 2px; }
.BudgetInsights { margin-block: 16px 8px; }
.InsightValues {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 4px 20px;
    margin-top: 8px;
    color: var(--secondary-ink);
    font-size: .875rem;
}
.InsightValues b { color: var(--ink); }
@media (min-width: 768px) {
    .InsightValues span:last-child { margin-inline-start: auto; }
}
.BudgetActions, li { display: flex; flex-wrap: wrap; align-items: center; gap: 0 20px; font-size: .875rem; }
.BudgetActions > :first-child { min-width: 0; max-width: 100%; }
.HistoryToggle { display: inline-flex; gap: 6px; align-items: center; font-weight: 500; border-radius: 4px; }
.HistoryToggle:hover { color: var(--accent); }
li { border-top: 1px solid var(--line); justify-content: space-between; padding-block: 12px; row-gap: 4px; }
.HistoryLimit { text-align: end; margin-inline-start: auto; }
@media (max-width: 600px) {
    .BudgetActions { justify-content: space-between; column-gap: 8px; }
    dl { grid-template-columns: minmax(0, 1fr); gap: 8px; }
    dl div { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: baseline; gap: 0 8px; }
    dd { font-size: 1rem; text-align: end; margin-inline-start: auto; }
}
</style>
