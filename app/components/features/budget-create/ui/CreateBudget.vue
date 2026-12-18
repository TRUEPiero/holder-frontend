<script setup lang="ts">
import CalendarField from '~/components/shared/ui/CalendarField.vue'
import { createBudget } from '~/components/entities/budget'
import { ApiFailure } from '~/composables/api'
import { budgetAmount, budgetDays, localDay } from '../lib/input'

const props = defineProps<{ projectId: number, cashboxId: number, isCurrent: () => boolean }>()
const emit = defineEmits<{ reconcile: [showHistory: boolean] }>()
const { t } = useI18n()
const zone = Intl.DateTimeFormat().resolvedOptions().timeZone
const open = ref(false)
const busy = ref(false)
const message = ref('')
const errorText = ref<HTMLElement>()
const titleField = ref<{ inputRef?: HTMLInputElement }>()
const id = useId()
let disposed = false
onScopeDispose(() => { disposed = true })
function blank() {
    const now = new Date()
    return { title: '', description: '', amount: '', from: localDay(now),
        to: localDay(new Date(now.getFullYear(), now.getMonth() + 1, 0)) }
}
const draft = reactive(blank())
const amount = computed(() => budgetAmount(draft.amount))
const days = computed(() => budgetDays(draft.from, draft.to))
const locked = computed(() => busy.value || message.value === 'unknown')
const invalidAmount = computed(() => (!!draft.amount && !amount.value) || message.value === 'invalid')
const dateError = computed(() => message.value === 'overlap' ? 'overlap'
    : !days.value || message.value === 'dates' ? 'dates' : '')
watch(() => [draft.from, draft.to], () => {
    if (message.value === 'overlap' || message.value === 'dates') message.value = ''
})
watch(() => draft.amount, () => {
    if (message.value === 'invalid') message.value = ''
})
function setOpen(value: boolean) {
    if (locked.value) return
    Object.assign(draft, blank())
    message.value = ''
    open.value = value
}
async function submit() {
    const { projectId, cashboxId } = props
    if (locked.value || invalidAmount.value || dateError.value || !open.value || !amount.value || !days.value || !props.isCurrent()) return
    busy.value = true
    message.value = ''
    try {
        await createBudget(projectId, cashboxId, { ...days.value, amount: amount.value,
            title: draft.title.trim(), description: draft.description.trim() })
        if (disposed || !props.isCurrent()) return
        Object.assign(draft, blank())
        open.value = false
        message.value = 'created'
        emit('reconcile', false)
    } catch (error) {
        if (disposed || !props.isCurrent()) return
        const failure = error instanceof ApiFailure ? error : undefined
        const status = failure?.status
        if (status === 403) {
            open.value = false
            Object.assign(draft, blank())
            message.value = 'forbidden'
        } else if (status === 409) {
            message.value = 'overlap'
            emit('reconcile', true)
        } else if (failure?.code === 'DATE_NOT_VALID') message.value = 'dates'
        else if (failure?.code === 'INVALID_AMOUNT') message.value = 'invalid'
        else if (status === 422 || status === 400) message.value = 'input'
        else if (status === 401) message.value = 'session'
        else if (status === 404 && failure?.code !== 'BUDGET_NOT_CREATED') message.value = 'missing'
        else {
            message.value = 'unknown'
            emit('reconcile', true)
        }
        await nextTick()
        errorText.value?.scrollIntoView({ block: 'nearest' })
    } finally { busy.value = false }
}
</script>

<template>
    <div class="BudgetCreate">
        <p v-if="message === 'created'" role="status">{{ t('budget.created') }}</p>
        <p v-if="message === 'forbidden'" role="alert">{{ t('budget.forbidden') }}</p>
        <UModal v-else :open="open" :title="t('budget.create')" :dismissible="!locked" :close="!locked"
            :ui="{ content: 'max-w-lg', body: 'min-h-0 overflow-y-auto' }"
            @update:open="setOpen" @after:enter="titleField?.inputRef?.focus()">
            <button type="button" class="NewBudget">
                <UIcon name="i-lucide-plus" /> {{ t('budget.create') }}
            </button>
            <template #body>
                <form class="BudgetForm" @submit.prevent="submit">
                    <fieldset :disabled="locked">
                        <UFormField :label="t('budget.name')">
                            <UInput ref="titleField" v-model="draft.title" class="w-full" />
                        </UFormField>
                        <UFormField :label="t('budget.description')">
                            <UInput v-model="draft.description" class="w-full" />
                        </UFormField>
                        <UFormField :label="t('budget.amount')" required :error="invalidAmount && t('budget.invalid')">
                            <UInput v-model="draft.amount" class="w-full" required inputmode="decimal" />
                        </UFormField>
                        <div>
                            <div class="Dates" role="group" :aria-invalid="!!dateError"
                                :aria-describedby="dateError ? id + '-dates' : undefined">
                                <CalendarField v-model="draft.from" :label="t('summary.from')" />
                                <CalendarField v-model="draft.to" :label="t('summary.to')" />
                            </div>
                            <p v-if="dateError" ref="errorText" :id="id + '-dates'" role="alert">
                                {{ t('budget.' + dateError) }}
                            </p>
                            <small>{{ t('budget.zone', { zone }) }}</small>
                        </div>
                    </fieldset>
                    <p v-if="message && !dateError && !invalidAmount && open" role="alert">{{ t('budget.' + message) }}</p>
                    <div v-if="message === 'unknown'" class="actions">
                        <UButton type="button" variant="ghost" @click="message = ''; setOpen(false)">{{ t('budget.discard') }}</UButton>
                        <UButton type="button" @click="emit('reconcile', true)">{{ t('budget.check') }}</UButton>
                    </div>
                    <div v-else class="actions">
                        <UButton type="button" variant="ghost" color="neutral" :disabled="busy" @click="setOpen(false)">
                            {{ t('look.cancel') }}
                        </UButton>
                        <UButton type="submit" :loading="busy" :disabled="locked || !amount || invalidAmount || !!dateError">
                            {{ t('budget.create') }}
                        </UButton>
                    </div>
                </form>
            </template>
        </UModal>
    </div>
</template>

<style scoped>
.NewBudget { display: inline-flex; gap: 6px; align-items: center; color: var(--accent); font-weight: 600; }
fieldset, .Dates { display: grid; min-width: 0; gap: 12px; }
.BudgetForm { font-size: .875rem; }
.BudgetForm p, small { display: block; margin-top: 6px; }
.Dates[aria-invalid=true] :deep(button) { box-shadow: inset 0 0 0 1px var(--ui-error); }
.actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8px; margin-top: 20px; }
.Dates { grid-template-columns: repeat(auto-fit,minmax(min(150px,100%),1fr)); }
small { color: var(--secondary-ink); }
</style>
