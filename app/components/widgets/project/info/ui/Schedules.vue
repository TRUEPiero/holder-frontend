<script setup lang="ts">
import { PersonalAlerts } from '~/components/features/personal-alerts'
import { ScheduleForm } from '~/components/features/budget-planning'
import { budgetMoney, budgetDate, listSchedules, listRuns, toggleSchedule, useBudgetPages, type Schedule } from '~/components/entities/budget'
import { failureKey } from '~/composables/request'
import { ApiFailure } from '~/composables/api'

const props = defineProps<{ pid: number, manage: boolean }>()
const emit = defineEmits<{ lock: [state: boolean], denied: [] }>()
const { t, locale } = useI18n()
const creating = ref(false)
const busy = ref(false)
const selected = ref<Schedule>()
const warning = ref('')
const { rows, loading, cursor, load, error } = useBudgetPages(after => listSchedules(props.pid, after))
const runs = useBudgetPages(after => {
    if (!selected.value) throw new Error('Missing schedule')
    return listRuns(props.pid, selected.value.id, after)
})
let alive = true
onScopeDispose(() => { alive = false })
watch([error, runs.error], errors => { if (errors.includes('errors.forbidden')) emit('denied') })
function back() {
    creating.value = false
    selected.value = undefined
    runs.reset()
    warning.value = ''
    void load()
}
function inspect(row: Schedule) {
    selected.value = row
    void runs.load()
}
async function toggle(row: Schedule) {
    if (!props.manage || busy.value || warning.value) return
    busy.value = true
    emit('lock', true)
    try {
        const updated = await toggleSchedule(props.pid, row)
        if (alive) inspect(updated)
    } catch (reason) {
        if (!alive) return
        const status = reason instanceof ApiFailure ? reason.status : 0
        if (status === 403) emit('denied')
        if (status === 403 || status === 404) back()
        warning.value = status === 409 ? 'plan.conflict' : !status || status >= 500 ? 'budget.unknown' : failureKey(reason)
    } finally {
        if (alive) {
            busy.value = false
            emit('lock', false)
        }
    }
}
onMounted(() => load())
</script>

<template>
    <ScheduleForm v-if="creating && manage" :pid="pid" @close="back" @lock="emit('lock', $event)" @denied="emit('denied')" />
    <div v-else-if="selected" class="space-y-3">
        <div class="flex flex-wrap justify-between gap-2">
            <UButton variant="ghost" icon="i-lucide-arrow-left" :disabled="busy" @click="back">{{ t('team.back') }}</UButton>
            <UButton v-if="manage && !warning" variant="soft" :loading="busy" @click="toggle(selected)">
                {{ t(selected.enabled ? 'plan.disable' : 'plan.enable') }}
            </UButton>
        </div>
        <p v-if="warning" role="alert" class="text-error">{{ t(warning) }}</p>
        <strong>{{ selected.title || t('plan.' + selected.kind) }} #{{ selected.targetId }}</strong>
        <p>{{ t(selected.enabled ? 'budget.enabled' : 'budget.disabled') }} · {{ t('plan.' + selected.frequency) }} · {{ t('plan.' + selected.mode) }}</p>
        <p>{{ t('plan.next') }} · {{ budgetDate(selected.nextStart, locale) }}</p>
        <p v-if="selected.reason">{{ selected.reason }}</p>
        <PersonalAlerts :pid="pid" kind="schedule" :id="selected.id" />
        <h3 class="font-semibold">{{ t('plan.runs') }}</h3>
        <UProgress v-if="runs.loading.value" />
        <p v-else-if="runs.error.value" role="alert">{{ t(runs.error.value) }} <UButton variant="link" @click="runs.load()">{{ t('summary.retry') }}</UButton></p>
        <p v-else-if="!runs.rows.value.length" class="text-muted">{{ t('plan.noRuns') }}</p>
        <div v-for="run in runs.rows.value" :key="run.id" class="text-sm space-y-1">
            <p>{{ budgetDate(run.periodStart, locale) }} – {{ budgetDate(run.periodEnd, locale) }}</p>
            <p>{{ t('plan.carry') }} · {{ budgetMoney(run.snapshot.carry, locale) }}</p>
            <b>{{ run.reason || budgetMoney(run.snapshot.amount, locale) }}</b>
        </div>
        <UButton v-if="runs.cursor.value" variant="link" @click="runs.load(true)">{{ t('budget.more') }}</UButton>
    </div>
    <div v-else class="space-y-3">
        <p v-if="warning" role="alert" class="text-error">{{ t(warning) }}</p>
        <UButton v-if="manage && !loading && !error" icon="i-lucide-plus" @click="creating = true">{{ t('plan.create') }}</UButton>
        <UProgress v-if="loading" />
        <p v-else-if="error" role="alert">{{ t(error) }} <UButton variant="link" @click="load()">{{ t('summary.retry') }}</UButton></p>
        <p v-else-if="!rows.length" class="text-muted">{{ t('plan.noRules') }}</p>
        <UButton v-for="row in rows" :key="row.id" variant="ghost" color="neutral" class="w-full flex-wrap justify-between text-left" @click="inspect(row)">
            <span>{{ t('plan.' + row.kind) }} #{{ row.targetId }} · {{ row.title }}
                <small class="block text-muted">{{ t('plan.' + row.frequency) }} · {{ budgetDate(row.nextStart, locale) }}</small>
            </span>
            <span>{{ t(row.enabled ? 'budget.enabled' : 'budget.disabled') }}</span>
        </UButton>
        <UButton v-if="cursor" variant="link" @click="load(true)">{{ t('budget.more') }}</UButton>
    </div>
</template>
