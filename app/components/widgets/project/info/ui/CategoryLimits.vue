<script setup lang="ts">
import { PersonalAlerts } from '~/components/features/personal-alerts'
import { failureKey } from '~/composables/request'
import { budgetProgress } from '../lib/insights'
import { LimitForm } from '~/components/features/budget-planning'
import {
    budgetAmount, budgetDate, budgetMoney, createLimit, listLimits, readLimit, updateLimit,
    useBudgetPages, type BudgetStatus, type CategoryLimit
} from '~/components/entities/budget'
import { ApiFailure } from '~/composables/api'

const { t, locale } = useI18n()
const props = defineProps<{ pid: number, canCreate: boolean, canUpdate: boolean }>()
const emit = defineEmits<{ lock: [state: boolean], denied: [] }>()
const status = ref<BudgetStatus>('active')
const filters = computed(() => ['active', 'planned', 'finished'].map(value => ({ value, label: t('plan.' + value) })))
const { rows, loading, error, cursor, load } = useBudgetPages(after => listLimits(props.pid, status.value, after))
const card = ref<CategoryLimit>()
const view = ref<'list' | 'create' | 'detail' | 'edit' | 'finish'>('list')
const amount = ref('')
const busy = ref(false)
const warning = ref('')
const needsRefresh = ref(false)
let alive = true
onScopeDispose(() => { alive = false })

function show(next: typeof view.value) {
    warning.value = ''
    needsRefresh.value = false
    view.value = next
    amount.value = card.value?.amount ?? ''
}
const budgetActions = computed(() => [
    { label: t('plan.edit'), icon: 'i-lucide-pencil', onSelect: () => show('edit') },
    ...(card.value?.status === 'active' ? [{
        label: t('plan.finish'), icon: 'i-lucide-circle-stop', color: 'error' as const,
        onSelect: () => show('finish')
    }] : [])
])

function back() {
    show('list')
    card.value = undefined
    void load()
}
function lock(state: boolean) {
    busy.value = state
    emit('lock', state)
}
async function inspect(id: number) {
    if (busy.value) return
    lock(true)
    try {
        const result = await readLimit(props.pid, id)
        if (!alive) return
        card.value = result
        status.value = result.status
        show('detail')
    } catch (reason) {
        if (!alive) return
        card.value = undefined
        show('list')
        warning.value = failureKey(reason)
        if (reason instanceof ApiFailure && reason.status === 403) emit('denied')
        void load()
    } finally {
        if (alive) lock(false)
    }
}
async function save(command: () => Promise<CategoryLimit>) {
    if (busy.value || needsRefresh.value) return
    lock(true)
    warning.value = ''
    try {
        const result = await command()
        if (!alive) return
        card.value = result
        status.value = result.status
        show('detail')
    } catch (reason) {
        if (!alive) return
        const code = reason instanceof ApiFailure ? reason.status : 0
        if (code === 403) emit('denied')
        if (code === 403 || code === 404) void load()
        needsRefresh.value = !code || code >= 500 || [403, 404, 409].includes(code)
        if (code === 403 || code === 404) {
            card.value = undefined
            view.value = 'list'
        }
        warning.value = !code || code >= 500 ? 'budget.unknown'
            : code === 409 ? 'plan.conflict' : failureKey(reason)
    } finally {
        if (alive) lock(false)
    }
}
function revise() {
    const row = card.value
    if (!row || !props.canUpdate) return
    const value = budgetAmount(amount.value)
    if (view.value === 'finish') void save(() => updateLimit(props.pid, row, { finish: true }))
    else if (view.value === 'edit' && value) void save(() => updateLimit(props.pid, row, { amount: value }))
}
watch(error, value => { if (value === 'errors.forbidden') emit('denied') })
onMounted(() => load())
</script>

<template>
    <div class="space-y-4">
        <div v-if="warning" role="alert" class="text-sm text-error">
            {{ t(warning) }}
            <UButton v-if="needsRefresh" variant="link" @click="card ? inspect(card.id) : back()">{{ t('budget.check') }}</UButton>
        </div>
        <LimitForm v-if="view === 'create' && canCreate" :busy="busy || needsRefresh"
            @cancel="back" @submit="input => save(() => createLimit(pid, input))" />
        <template v-else-if="card">
            <div class="flex items-center justify-between gap-2">
                <UButton v-if="view === 'detail'" variant="ghost" color="neutral" icon="i-lucide-arrow-left"
                    :aria-label="t('team.back')" :title="t('team.back')" :disabled="busy" @click="back" />
                <strong class="min-w-0 flex-1 wrap-anywhere">{{ card.title }}</strong>
                <UBadge variant="soft">{{ t('plan.' + card.status) }}</UBadge>
                <UDropdownMenu v-if="view === 'detail' && canUpdate && card.status !== 'finished'"
                    :items="budgetActions" :content="{ align: 'end', sideOffset: 6 }">
                    <UButton variant="ghost" color="neutral" icon="i-lucide-ellipsis" :disabled="busy"
                        :aria-label="t('plan.actions')" :title="t('plan.actions')" />
                </UDropdownMenu>
            </div>
            <p class="text-sm text-muted">{{ budgetDate(card.startDate, locale) }} – {{ budgetDate(card.finishedAt ?? card.endDate, locale) }}</p>
            <dl class="space-y-2">
                <div v-for="field in (['amount', 'spent', 'remaining'] as const)" :key="field" class="flex flex-wrap justify-between gap-1">
                    <dt>{{ t('plan.' + field) }}</dt>
                    <dd class="font-semibold" :class="{ 'text-error': field === 'remaining' && card.remaining.startsWith('-') }">
                        {{ budgetMoney(card[field], locale) }}
                    </dd>
                </div>
            </dl>
            <p class="text-sm">{{ t('budget.used', { percent: budgetProgress(card.usedPercent, locale).label }) }} · {{ card.dailyRecommendation === null
                ? t('budget.noDaily') : t('budget.daily') + ' ' + budgetMoney(card.dailyRecommendation, locale) }}</p>
            <UForm v-if="view === 'edit' || view === 'finish'" :state="{ amount }" class="space-y-3" @submit="revise">
                <p v-if="view === 'finish'">{{ t('plan.confirm') }}</p>
                <UFormField v-else :label="t('budget.amount')" :error="!budgetAmount(amount) ? t('budget.invalid') : undefined">
                    <UInput v-model="amount" class="w-full" inputmode="decimal" :disabled="busy" />
                </UFormField>
                <div class="flex flex-wrap justify-end gap-2">
                    <UButton variant="ghost" :disabled="busy" @click="needsRefresh ? back() : show('detail')">{{ t('look.cancel') }}</UButton>
                    <UButton type="submit" :color="view === 'finish' ? 'error' : 'primary'" :loading="busy" :disabled="needsRefresh || (view === 'edit' && !budgetAmount(amount))">
                        {{ t(view === 'edit' ? 'catalog.save' : 'plan.finish') }}
                    </UButton>
                </div>
            </UForm>
            <PersonalAlerts v-else-if="card.status !== 'finished'" :pid="pid" kind="category" :id="card.id" />
        </template>
        <template v-else>
            <div class="flex flex-wrap items-center justify-between gap-2">
                <USelect v-model="status" :items="filters" :disabled="busy" :aria-label="t('plan.status')" @change="load()" />
                <UButton v-if="canCreate && !loading && !error && !needsRefresh" icon="i-lucide-plus" :disabled="busy" @click="show('create')">{{ t('budget.create') }}</UButton>
            </div>
            <UProgress v-if="loading || busy" />
            <p v-if="error" role="alert">{{ t(error) }} <UButton variant="link" @click="load()">{{ t('summary.retry') }}</UButton></p>
            <p v-else-if="!loading && !rows.length" class="text-muted">{{ t('plan.empty') }}</p>
            <ul class="divide-y divide-default">
                <li v-for="row in rows" :key="row.id">
                    <UButton variant="ghost" color="neutral" class="w-full flex-wrap justify-between py-3" :disabled="busy" @click="inspect(row.id)">
                        <span class="text-left">{{ row.title }}<small class="block text-muted">{{ budgetDate(row.startDate, locale) }} – {{ budgetDate(row.finishedAt ?? row.endDate, locale) }}</small></span>
                        <strong>{{ budgetMoney(row.amount, locale) }}</strong>
                    </UButton>
                </li>
            </ul>
            <UButton v-if="cursor" variant="link" :disabled="loading" @click="load(true)">{{ t('budget.more') }}</UButton>
        </template>
    </div>
</template>
