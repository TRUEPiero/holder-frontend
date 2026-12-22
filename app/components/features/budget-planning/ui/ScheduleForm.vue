<script setup lang="ts">
import {
    budgetAmount, budgetDate, budgetMoney, createSchedule, listSources, previewSchedule,
    useBudgetPages, type ScheduleInput, type SourceKind
} from '~/components/entities/budget'
import { ApiFailure } from '~/composables/api'
import { failureKey } from '~/composables/request'

const props = defineProps<{ pid: number }>()
const emit = defineEmits<{ close: [], denied: [], lock: [state: boolean] }>()
const { t, locale } = useI18n()
const kind = ref<SourceKind>('category')
const source = ref<number>()
const frequency = ref<ScheduleInput['frequency']>('month')
const mode = ref<ScheduleInput['mode']>('calendar')
const carry = ref(false)
const cap = ref('')
const busy = ref(false)
const uncertain = ref(false)
const warning = ref('')
const zone = Intl.DateTimeFormat().resolvedOptions().timeZone
const { rows, cursor, load, loading, error } = useBudgetPages(after => listSources(props.pid, kind.value, after))
const options = computed(() => rows.value.map(row => ({
    value: row.id, label: row.title + ' · ' + budgetDate(row.endDate, locale.value) + ' · #' + row.id
})))
const choices = (values: string[]) => values.map(value => ({ value, label: t('plan.' + value) }))
const invalid = computed(() => carry.value && !!cap.value && !budgetAmount(cap.value))
const snapshot = shallowRef<{
    input: ScheduleInput
    key: string
    result: Awaited<ReturnType<typeof previewSchedule>>
}>()
let alive = true
onScopeDispose(() => { alive = false })
watch(kind, () => {
    source.value = undefined
    void load()
}, { immediate: true })
watch([kind, source, frequency, mode, carry, cap], () => {
    snapshot.value = undefined
    warning.value = ''
}, { flush: 'sync' })
watch(error, value => { if (value === 'errors.forbidden') emit('denied') })

async function submit() {
    if (busy.value || invalid.value || !source.value || !rows.value.some(row => row.id === source.value)) return
    const saved = snapshot.value
    busy.value = true
    emit('lock', true)
    warning.value = ''
    try {
        if (saved) {
            await createSchedule(props.pid, saved.input, saved.key)
            if (alive) emit('close')
            return
        }
        const input = {
            kind: kind.value, sourceBudgetId: source.value, frequency: frequency.value, mode: mode.value,
            carryEnabled: carry.value, carryCap: carry.value && cap.value ? budgetAmount(cap.value) ?? null : null
        }
        const result = await previewSchedule(props.pid, input)
        if (alive) snapshot.value = { input, result, key: crypto.randomUUID() }
    } catch (reason) {
        if (!alive) return
        const status = reason instanceof ApiFailure ? reason.status : 0
        if (status === 403) emit('denied')
        if (status === 404) {
            source.value = undefined
            void load()
        }
        uncertain.value = !!saved && (!status || status >= 500)
        if (!uncertain.value) snapshot.value = undefined
        warning.value = uncertain.value ? 'budget.unknown' : status === 409 ? 'plan.conflict' : failureKey(reason)
    } finally {
        if (alive) {
            busy.value = false
            emit('lock', false)
        }
    }
}
</script>

<template>
    <div class="space-y-3">
        <UFormField :label="t('plan.kind')">
            <USelect v-model="kind" class="w-full" :items="choices(['category','cashbox'])" :disabled="busy || uncertain" />
        </UFormField>
        <UProgress v-if="loading" />
        <p v-else-if="error" role="alert">{{ t(error) }} <UButton variant="link" @click="load()">{{ t('summary.retry') }}</UButton></p>
        <p v-else-if="!rows.length">{{ t('plan.noSources') }}</p>
        <template v-if="rows.length">
            <UFormField :label="t('plan.source')">
                <USelect v-model="source" :items="options" :placeholder="t('plan.choose')" class="w-full" :disabled="busy || uncertain" />
            </UFormField>
            <UButton v-if="cursor" variant="link" :disabled="loading || busy || uncertain" @click="load(true)">{{ t('budget.more') }}</UButton>
            <div class="grid gap-3 sm:grid-cols-2">
                <UFormField :label="t('plan.frequency')">
                    <USelect v-model="frequency" class="w-full" :items="choices(['week','month','quarter','year'])" :disabled="busy || uncertain" />
                </UFormField>
                <UFormField :label="t('plan.mode')">
                    <USelect v-model="mode" class="w-full" :items="choices(['calendar','anchor'])" :disabled="busy || uncertain" />
                </UFormField>
            </div>
            <USwitch v-model="carry" :label="t('plan.carryEnabled')" :disabled="busy || uncertain" />
            <UFormField v-if="carry" :label="t('plan.cap')" :error="invalid ? t('budget.invalid') : undefined">
                <UInput v-model="cap" inputmode="decimal" class="w-full" :disabled="busy || uncertain" />
            </UFormField>
            <section v-if="snapshot" aria-live="polite" class="rounded-lg bg-elevated p-3 space-y-1 text-sm">
                <strong>{{ budgetDate(snapshot.result.nextStart, locale) }} – {{ budgetDate(snapshot.result.endDate, locale) }}</strong>
                <p class="text-muted">{{ t('budget.zone', { zone }) }}</p>
                <div v-for="field in (['baseAmount','remaining','carry','amount'] as const)" :key="field" class="flex flex-wrap justify-between gap-1">
                    <span>{{ t('plan.' + field) }}</span><b>{{ budgetMoney(snapshot.result[field], locale) }}</b>
                </div>
            </section>
        </template>
        <p v-if="warning" role="alert" class="text-error">{{ t(warning) }}</p>
        <div class="flex justify-end gap-2 flex-wrap">
            <UButton variant="ghost" :disabled="busy" @click="emit('close')">{{ t(uncertain ? 'budget.check' : 'look.cancel') }}</UButton>
            <UButton :loading="busy" :disabled="invalid || !source || loading || !!error" @click="submit">
                {{ t(uncertain ? 'summary.retry' : snapshot ? 'plan.create' : 'plan.preview') }}
            </UButton>
        </div>
    </div>
</template>
