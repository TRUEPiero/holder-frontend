<template>
    <Modal 
        :title="actionTitle"
        :description="t('transaction.transfer.description')" 
        v-model="isOpen"
    >
        <template #actions>
            <UCard class="Transfer__ActionBlock"
                :ui="{body: 'TransferAction__body'}"
            >
                <Button 
                    class="action"
                    icon="i-lucide-banknote-arrow-down"
                    color="neutral"
                    variant="subtle"
                    :label="t('look.income')"
                    @click.stop="income" 
                />
                <Button 
                    class="action"
                    icon="i-lucide-banknote-arrow-up"
                    color="neutral"
                    variant="subtle"
                    :label="t('look.out')"
                    @click.stop="expense" 
                />
            </UCard>
        </template>

        <template #headerActions><slot name="preferences" /></template>
        <template #body>
            <div v-if="cashboxStore.pending" role="status">
                <p>{{ t('ledger.' + cashboxStore.outcome) }}</p>
                <p>{{ cashboxStore.pending.amount }} ₽</p>
                <Button v-if="cashboxStore.outcome !== 'sending'" :disabled="loading"
                    :label="t('ledger.check')" @click="check" />
                <Button v-if="verified && cashboxStore.outcome === 'unknown' && canReplay(cashboxStore.pending, days)"
                    :disabled="loading" :label="t('ledger.retry')" @click="retry" />
            </div>
            <UForm v-else class="TransferForm" :state="state" :schema="schema" @submit="submit">
                <SelectCashbox
                    :label="t('look.from')" :items="fromItems"
                    :index="fromIndex"
                    @select="setFromId"
                />
                <SelectCashbox
                    :label="t('look.to')" :items="toItems"
                    :index="toIndex"
                    @select="setToId"
                />
                <p v-if="!pairValid" role="alert">{{ t('look.invalid') }}</p>
                <UFormField class="field" :label="t('transaction.transfer.form.amount')" name="amount" required>
                    <template #error="{ error }"><span v-if="typeof error === 'string'">{{ t(error) }}</span></template>
                    <AmountInput v-model="state.amount"/>
                </UFormField>
                <UFormField class="field" :label="t('transaction.transfer.form.description')" name="description">
                    <Input v-model="state.description"/>
                </UFormField>

                <UFormField class="field" :label="t('transaction.transfer.form.tag')" name="tag"> 
                    <UInputMenu class="w-full"
                        :items="tags"
                        v-model="tag"
                        create-item
                        @create="createTag"
                    />
                </UFormField>

                <div class="BaseModal__footer">
                    <Button type="button" variant="outline" :label="t('look.cancel')" @click="closeModal" />
                    <Button :disabled="loading || !pairValid" :label="actionTitle" type="submit"/>
                </div>
            </UForm>
        </template>
    </Modal>
</template>

<script setup lang="ts">
import Button from '~/components/shared/ui/button/index.vue'
import Input from '~/components/shared/ui/input/index.vue'
import AmountInput from '~/components/shared/ui/input/amount/index.vue'
import Modal from '~/components/shared/ui/modal/index.vue'

import { CashboxSelect as SelectCashbox, getByCashbox } from '~/components/entities/transaction'

import { useTags } from '../lib/tags';
import { useForm } from '../lib/form.js';
import { useCashboxes, validPair } from '../lib/cashboxes';
import { normalizeAmount, canReplay, executeIntent } from '../lib/transfer'

import { useModal } from '~/components/shared/lib/modal.js';

const props = defineProps<{
    projectId: number,
    cashboxId: number
}>()

const project = useProjectStore()
const generation = project.generation
const toast = useToast()
const cashboxStore = useCashboxStore();
const { t } = useI18n();

const days = Number(useRuntimeConfig().public.ledgerKeyDays)
const verified = ref(false)
const { state, schema, resetForm } = useForm();
const { isOpen, openModal, closeModal } = useModal();
const { tags, tag, createTag, fetchTags } = useTags(props.projectId);
const { fromId, toId, fromItems, toItems, fromIndex, toIndex, setActiveIds, setFromId, setToId } = useCashboxes(() => cashboxStore.cashboxes);

const pairValid = computed(() => validPair(cashboxStore.cashboxes, fromId.value, toId.value))
const actionTitle = computed(() => t(!fromId.value ? 'look.receive' : !toId.value ? 'look.pay' : 'look.move'))

const { loading, run } = useRequest();

const income = () => {
    setActiveIds('income', props.cashboxId)
    openModal()
}

const expense = () => {
    setActiveIds('expense', props.cashboxId)
    openModal()
}

function complete() {
    tag.value = undefined
    verified.value = false
    closeModal()
    resetForm()
}

async function submit() {
    if (loading.value || cashboxStore.pending) return
    const amount = normalizeAmount(state.amount)
    if (!amount || project.generation !== generation || project.id !== props.projectId ||
        !validPair(cashboxStore.cashboxes, fromId.value, toId.value)) {
        toast.add({ title: t('errors.input'), color: 'error' })
        return
    }
    const intent = {
        projectId: props.projectId, from: fromId.value, to: toId.value, amount,
        description: state.description, tag: tag.value, key: crypto.randomUUID(), started: Date.now()
    }
    if (await run(() => executeIntent(cashboxStore, intent))) complete()
}

async function check() {
    const intent = cashboxStore.pending
    if (!intent || loading.value || generation !== project.generation) return
    verified.value = false
    const ids = [intent.from, intent.to].filter(id => id > 0)
    const result = await run(() => Promise.all([
        cashboxStore.refresh(intent.projectId, ids),
        ...ids.map(id => getByCashbox(id, intent.projectId))
    ]))
    // Matching balances or recent amounts alone cannot prove the original write.
    verified.value = !!result && !ids.some(id => cashboxStore.stale.includes(id))
}

async function retry() {
    const intent = cashboxStore.pending
    if (!intent || !verified.value || loading.value || generation !== project.generation) return
    verified.value = false
    if (await run(() => executeIntent(cashboxStore, intent, days))) complete()
}

onMounted(async () => {
    await fetchTags();
})
</script>

<style src="~/assets/css/components/feature/transaction/transfer.scss"></style>
