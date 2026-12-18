<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { getProjectSummary, type ProjectSummaryData } from '~/components/entities/project'
import { failureKey, useRequest } from '~/composables/request'
import { formatCurrency } from '~/utils/formatCurrency'
import { calendarDate, initialFilters, summaryQuery, widths, type Filters } from '../lib/summary'

const props = defineProps<{ projectId: number }>()
const store = useCashboxStore()
const { t, locale } = useI18n()
const zone = Intl.DateTimeFormat().resolvedOptions().timeZone
const draft = ref(initialFilters(new Date()))
const applied = ref<Filters>()
const result = ref<ProjectSummaryData>()
const { run, loading, failure } = useRequest()
const ids = computed(() => store.cashboxes.map(box => box.id))
const valid = computed(() => !!summaryQuery(draft.value, ids.value, new Date()))
const metrics = ['income', 'expense', 'net'] as const
const bars = computed(() => widths(result.value?.expensesByTag.map(group => group.amount) ?? []))
let revision = 0

function money(value: string) {
    const formatted = formatCurrency(value, locale.value)
    return /\.\d{3,}/.test(value) ? `≈ ${formatted} (${value} RUB)` : formatted
}

function dateTime(value: string | Date) {
    return new Date(value).toLocaleString(locale.value, { timeZone: zone })
}

async function load(filters: Filters, force = false) {
    const query = summaryQuery(filters, ids.value, new Date())
    if (!query) return
    const previous = applied.value
    if (previous && previous.from === filters.from && previous.to === filters.to
        && previous.all === filters.all && previous.ids.join() === (query.cashboxIds ?? '')
        && (loading.value || (!force && result.value))) return
    applied.value = { ...filters, ids: query.cashboxIds?.split(',').map(Number) ?? [] }
    const version = ++revision
    result.value = undefined
    const data = await run(() => getProjectSummary(props.projectId, query))
    if (version === revision) result.value = data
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
        <h2 id="summary-heading">{{ t('summary.title') }}</h2>
        <form @submit.prevent="load(draft)">
            <label>{{ t('summary.from') }}
                <input v-model="draft.from" type="date" required :max="calendarDate(new Date())">
            </label>
            <label>{{ t('summary.to') }}
                <input v-model="draft.to" type="date" required :max="calendarDate(new Date())">
            </label>
            <span>{{ zone }}</span>
            <label><input v-model="draft.all" type="checkbox"> {{ t('summary.all') }}</label>
            <fieldset v-if="!draft.all">
                <legend>{{ t('summary.choose') }}</legend>
                <label v-for="box in store.cashboxes" :key="box.id">
                    <input v-model="draft.ids" type="checkbox" :value="box.id"> {{ box.title }}
                </label>
            </fieldset>
            <UButton type="submit" :disabled="!valid">{{ t('summary.apply') }}</UButton>
            <UButton type="button" variant="outline" @click="reset">{{ t('summary.reset') }}</UButton>
        </form>
        <p v-if="!valid || !applied" role="alert">{{ t('summary.invalid') }}</p>
        <p v-if="applied && loading" role="status">{{ t('summary.loading') }}</p>
        <div v-else-if="applied && failure" role="alert">
            {{ t(failure.status === 422 ? 'summary.invalid' : failureKey(failure)) }}
            <UButton v-if="!failure.status || failure.status >= 500" @click="load(applied, true)">
                {{ t('summary.retry') }}
            </UButton>
        </div>
        <template v-else-if="result && applied">
            <p>{{ dateTime(result.start) }} – {{ dateTime(result.end) }} · {{ zone }}</p>
            <p>{{ applied.all ? t('summary.all') : store.cashboxes.filter(box => applied?.ids.includes(box.id)).map(box => box.title).join(', ') }}</p>
            <div class="balance">
                {{ t('summary.balance') }} {{ dateTime(result.balanceAsOf) }}
                <strong>{{ money(result.balance) }}</strong>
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
            <h3>{{ t('summary.tags') }}</h3>
            <p v-if="!bars.length">{{ t('summary.noTags') }}</p>
            <div v-for="(group, index) in result.expensesByTag" :key="group.tagId ?? 'none'">
                <div class="row"><span>{{ group.title ?? t('summary.untagged') }}</span><b>{{ money(group.amount) }}</b></div>
                <div class="track" aria-hidden="true">
                    <div :style="{ width: bars[index] + '%' }" :class="{ negative: group.amount.startsWith('-') }" />
                </div>
            </div>
            <UButton variant="soft" @click="load(applied, true)">{{ t('summary.refresh') }}</UButton>
        </template>
    </section>
</template>

<style scoped>
.summary { margin-block: 1rem; overflow-wrap: anywhere; font-variant-numeric: tabular-nums; }
.summary > * + * { margin-top: .75rem; }
h2, h3, dd { font-weight: 600; }
h2 { font-size: 1.2rem; }
h3 { padding-top: .6rem; border-top: 1px solid var(--ui-border); }
form, .row { display: flex; flex-wrap: wrap; align-items: center; gap: .65rem; }
.row { justify-content: space-between; }
fieldset { width: 100%; min-width: 0; max-height: 12rem; overflow: auto; }
label { display: block; min-width: 0; }
input[type=date] { display: block; max-width: 100%; border: 1px solid var(--ui-border); border-radius: .4rem; padding: .4rem; }
.balance, dl > div { background: var(--ui-bg-muted); border-radius: .75rem; padding: .85rem; }
strong { display: block; font-size: 1.6rem; }
dl { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(9rem, 100%), 1fr)); gap: .5rem; }
.track { background: var(--ui-bg-elevated); margin-top: .3rem; }
.track, .track div { height: .45rem; border-radius: 1rem; }
.track div { background: var(--ui-primary); }
.track .negative { background: var(--ui-warning); margin-left: auto; }
</style>
