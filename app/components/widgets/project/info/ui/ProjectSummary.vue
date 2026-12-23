<script setup lang="ts">
import ExpenseDetails from './ExpenseDetails.vue'
import type { ExpenseGroup } from '~/components/entities/project'
import { instant } from '~/utils/instant'
import SummaryDate from '~/components/shared/ui/CalendarField.vue'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { getProjectSummary, type ProjectSummaryData } from '~/components/entities/project'
import { failureKey, useRequest } from '~/composables/request'
import { formatCurrency } from '~/utils/formatCurrency'
import { calendarDate, initialFilters, summaryQuery, widths, type Filters } from '../lib/summary'

const props = defineProps<{ projectId: number }>()
const store = useCashboxStore()
const accounts = computed(() => store.cashboxes.map(box => ({ value: String(box.id), label: box.title })))
const { t, locale } = useI18n()
const zone = Intl.DateTimeFormat().resolvedOptions().timeZone
const draft = ref(initialFilters(new Date()))
const selectedAccounts = computed({
    get: () => draft.value.ids.map(String),
    set(values: string[]) {
        const selected = new Set(values)
        draft.value.ids = store.cashboxes.filter(box => selected.has(String(box.id))).map(box => box.id)
    }
})
const detail = ref<ExpenseGroup>()
const snapshot = ref<ExpenseGroup['period']>()
const applied = ref<Filters>()
const result = ref<ProjectSummaryData>()
const { run, loading, failure } = useRequest()
const ids = computed(() => store.cashboxes.map(box => box.id))
const valid = computed(() => !!summaryQuery(draft.value, ids.value, new Date()))
const metrics = ['income', 'expense', 'net'] as const
const bars = computed(() => widths(result.value?.expensesByTag.map(group => group.amount) ?? []))
const categoryBars = computed(() => widths(result.value?.expensesByCategory?.map(group => group.amount) ?? []))
let revision = 0
onBeforeUnmount(() => { revision++ })

function money(value: string) {
    const formatted = formatCurrency(value, locale.value)
    return /\.\d{3,}/.test(value) ? `≈ ${formatted} (${value} RUB)` : formatted
}

function dateTime(value: string | Date) {
    return new Date(instant(value)).toLocaleString(locale.value, {
        timeZone: zone, dateStyle: 'medium', timeStyle: 'short'
    })
}

function period(start: string | Date, end: string | Date) {
    const format = new Intl.DateTimeFormat(locale.value, { timeZone: zone, dateStyle: 'medium' })
    return format.formatRange(instant(start), instant(end))
}

async function load(filters: Filters, force = false) {
    const now = new Date()
    const query = summaryQuery(filters, ids.value, now)
    if (!query) return
    const previous = applied.value
    if (previous && previous.from === filters.from && previous.to === filters.to
        && previous.all === filters.all && previous.ids.join() === (query.cashboxIds ?? '')
        && (loading.value || (!force && result.value))) return
    applied.value = { ...filters, ids: query.cashboxIds?.split(',').map(Number) ?? [] }
    detail.value = undefined
    snapshot.value = query
    const version = ++revision
    result.value = undefined
    const data = await run(async () => {
        // The API rejects even a slightly future end. Keep the exact snapshot time
        // (including recent transfers) and allow for small client/server clock skew.
        if (query.end === now.toISOString()) {
            await new Promise(resolve => setTimeout(resolve, 200))
            if (version !== revision) return
        }
        return getProjectSummary(props.projectId, { ...query, includeClassification: 'true' })
    })
    if (version !== revision) return
    result.value = data
    // Historical balances cannot be compared to the current account list.
    if (!data || !filters.all || filters.to !== initialFilters(new Date()).to || !store.cashboxes.length) return
    const balances = new Map(store.cashboxes.map(box => [box.id, box.balance]))
    if (balances.size !== data.cashboxes.length || data.cashboxes.some(box => balances.get(box.id) !== box.balance)) {
        store.setNeedReload(true)
    }
}

function reset() {
    draft.value = initialFilters(new Date())
    void load(draft.value)
}

watch(ids, available => {
    if (applied.value?.ids.some(id => !available.includes(id))) {
        revision++
        result.value = undefined
        applied.value = undefined
    }
})
onMounted(() => load(draft.value))
</script>

<template>
    <section class="summary" aria-labelledby="summary-heading">
        <div class="row">
            <h2 id="summary-heading">{{ t('summary.title') }}</h2>
            <div class="flex items-center gap-1">
                <UButton v-if="result && applied && !loading && !failure" icon="i-lucide-refresh-cw"
                    variant="ghost" :aria-label="t('summary.refresh')" :title="t('summary.refresh')"
                    @click="load(applied, true)" />
            </div>
        </div>
        <details class="Filters">
            <summary><UIcon name="i-lucide-sliders-horizontal" /> {{ t('look.filters') }}
                <UIcon class="chevron" name="i-lucide-chevron-down" />
            </summary>
            <form @submit.prevent="load(draft)">
                <div class="Dates">
                    <SummaryDate v-model="draft.from" :label="t('summary.from')" :max="calendarDate(new Date())" />
                    <SummaryDate v-model="draft.to" :label="t('summary.to')" :max="calendarDate(new Date())" />
                </div>
                <span class="text-sm text-muted">{{ zone }}</span>
                <UCheckbox v-model="draft.all" :label="t('summary.all')" />
                <UCheckboxGroup v-if="!draft.all" v-model="selectedAccounts" class="FilterAccounts"
                    :legend="t('summary.choose')" :items="accounts" />
                <div class="FilterActions">
                    <UButton type="submit" :disabled="!valid">{{ t('summary.apply') }}</UButton>
                    <UButton type="button" variant="outline" @click="reset">{{ t('summary.reset') }}</UButton>
                </div>
            </form>
        </details>
        <p v-if="!valid || !applied" role="alert">{{ t('summary.invalid') }}</p>
        <p v-if="applied && loading" role="status">{{ t('summary.loading') }}</p>
        <div v-else-if="applied && failure" role="alert">
            {{ t(failure.status === 422 ? 'summary.invalid' : failureKey(failure)) }}
            <UButton v-if="!failure.status || failure.status === 422 || failure.status >= 500" @click="load(applied, true)">
                {{ t('summary.retry') }}
            </UButton>
        </div>
        <template v-else-if="result && applied">
            <div class="balance">
                <div class="balance-heading">
                    <UIcon name="i-lucide-wallet" />
                    {{ t('summary.balance') }} {{ dateTime(result.balanceAsOf) }}
                </div>
                <strong>{{ money(result.balance) }}</strong>
                <p>{{ applied.all ? t('summary.all') : store.cashboxes.filter(box => applied?.ids.includes(box.id)).map(box => box.title).join(', ') }}</p>
            </div>
            <div class="row period">
                <span>{{ t('look.period') }} · {{ period(result.start, result.end) }}</span>
                <span>{{ zone }}</span>
            </div>
            <dl>
                <div v-for="key in metrics" :key="key">
                    <dt>{{ t('summary.' + key) }}</dt><dd>{{ money(result[key]) }}</dd>
                </div>
            </dl>
            <p>{{ t('summary.count') }} · {{ result.operationCount }}</p>
            <p v-if="!result.operationCount">{{ t('summary.empty') }}</p>
            <h3>{{ t('summary.accounts') }}</h3>
            <p v-if="!result.cashboxes.length">{{ t('summary.none') }}</p>
            <div v-for="box in result.cashboxes" :key="box.id" class="row">
                <span>{{ box.title }}</span><b>{{ money(box.balance) }}</b>
            </div>
            <template v-if="result.expensesByCategory">
                <h3>{{ t('activity.categories') }}</h3>
                <p v-if="!result.expensesByCategory.length">{{ t('summary.noTags') }}</p>
                <div v-for="(group, index) in result.expensesByCategory" :key="group.categoryId ?? 'other'">
                    <div class="row"><span>{{ group.title ?? t('activity.other') }}</span><b>{{ money(group.amount) }}</b></div>
                    <div class="track" aria-hidden="true">
                        <div :style="{ width: categoryBars[index] + '%' }" :class="{ negative: group.amount.startsWith('-') }" />
                    </div>
                </div>
            </template>
            <h3>{{ t('summary.tags') }}</h3>
            <p v-if="!bars.length">{{ t('summary.noTags') }}</p>
            <div v-for="(group, index) in result.expensesByTag" :key="group.tagId ?? 'none'">
                <button v-if="snapshot" type="button" class="row w-full text-left hover:text-primary focus-visible:outline-primary"
                    @click="detail = { pid: projectId, period: snapshot, tagId: group.tagId, title: group.title ?? t('summary.untagged'), amount: group.amount }">
                    <span>{{ group.title ?? t('summary.untagged') }}</span>
                    <b>{{ money(group.amount) }} <UIcon name="i-lucide-chevron-right" class="align-middle" /></b>
                </button>
                <div class="track" aria-hidden="true">
                    <div :style="{ width: bars[index] + '%' }" :class="{ negative: group.amount.startsWith('-') }" />
                </div>
            </div>
        </template>
        <ExpenseDetails v-if="detail && result && applied" :group="detail" @close="detail = undefined"
            @refresh="load(applied, true)" />
    </section>
</template>

<style scoped>
.summary { margin-block: 1rem; overflow-wrap: anywhere; font-variant-numeric: tabular-nums; }
.summary > * + * { margin-top: 8px; }
h2, h3, dd { font-weight: 600; }
h2 { font-size: 1.2rem; }
.summary > .Filters { margin-top: 0; }
.period { row-gap: 4px; }
h3 { padding-top: .6rem; border-top: 1px solid var(--ui-border); }
.row { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; }
.row { justify-content: space-between; }
.FilterAccounts { min-width: 0; max-height: 12rem; overflow: auto; padding: 4px; overflow-wrap: anywhere; }
.Dates { display: grid; grid-template-columns: repeat(auto-fit,minmax(min(144px,100%),1fr)); gap: 12px; }
form { display: grid; gap: 12px; padding: 16px; background: var(--canvas); border-radius: var(--inner-radius); }
.FilterActions { display: flex; flex-wrap: wrap; gap: 8px; }
.Filters { border-radius: var(--inner-radius); }
summary { display: flex; align-items: center; gap: .6rem; color: var(--accent); min-height: 44px; cursor: pointer; font-weight: 600; }
.chevron { margin-left: auto; font-size: 18px; }
details[open] .chevron { transform: rotate(180deg); }
.balance { position: relative; isolation: isolate; overflow: hidden; background: var(--accent); color: var(--accent-text); padding: clamp(16px, 1.5vw, 24px); border-radius: var(--inner-radius); font-size: .9rem; }
.balance::after { content: ''; position: absolute; z-index: -1; width: 250px; height: 250px; border: 1px solid currentColor; border-radius: 50%; right: -120px; top: -40px; box-shadow: 0 0 0 24px transparent, 0 0 0 25px, 0 0 0 50px var(--accent), 0 0 0 51px; opacity: .16; }
.balance-heading { display: flex; align-items: center; gap: 8px; }
.balance-heading span { flex-shrink: 0; font-size: 20px; }
strong { display: block; font-size: clamp(1.7rem, 3vw, 2.25rem); letter-spacing: -.025em; margin: 8px 0; }
dl { display: grid; grid-template-columns: repeat(3,minmax(0,1fr)); gap: 12px; }
dl > div { background: var(--canvas); border-radius: var(--inner-radius); padding: 12px; }
dt, .period { color: var(--secondary-ink); font-size: .875rem; }
dd { font-size: 1.125rem; }
@media (max-width: 650px) {
    .summary > * + * { margin-top: 6px; }
    .balance { padding: 12px; }
    strong { margin: 4px 0; }
    dl { grid-template-columns: 1fr; gap: 4px; }
    dl > div { display: flex; justify-content: space-between; gap: 8px; flex-wrap: wrap; padding: 8px 12px; }
}
.track { background: var(--ui-bg-elevated); margin-top: .3rem; }
.track, .track div { height: .45rem; border-radius: 1rem; }
.track div { background: var(--ui-primary); }
.track .negative { background: var(--ui-warning); margin-left: auto; }
</style>
