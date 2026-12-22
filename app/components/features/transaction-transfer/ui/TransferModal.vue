<template>
    <Modal
        @after:leave="resetPanel"
        :title="review ? t('reuse.confirmationTitle') : favorites ? t('reuse.title') : actionTitle"
        :description="t('transaction.transfer.description')" 
        :dismissible="!favoriteWriting && !loading" :close="!favoriteWriting && !loading"
        v-model="isOpen"
    >
        <template #actions>
            <div class="TransferActions">
                <UButton type="button" icon="i-lucide-arrow-down-left" variant="soft" @click.stop="income">
                    {{ t('look.income') }}
                </UButton>
                <UButton type="button" icon="i-lucide-arrow-up-right" @click.stop="expense">
                    {{ t('look.out') }}
                </UButton>
                <UButton type="button" variant="ghost" icon="i-lucide-bookmark" @click.stop="openFavorites">
                    {{ t('reuse.title') }}
                </UButton>
            </div>
        </template>

        <template #body>
            <div v-if="cashboxStore.pending" role="status">
                <p>{{ t('ledger.' + cashboxStore.outcome) }}</p>
                <p>{{ cashboxStore.pending.amount }} ₽</p>
                <Button v-if="cashboxStore.outcome !== 'sending'" :disabled="loading"
                    :label="t('ledger.check')" @click="check" />
                <Button v-if="verified && cashboxStore.outcome === 'unknown' && canReplay(cashboxStore.pending, days)"
                    :disabled="loading" :label="t('ledger.retry')" @click="retry" />
            </div>
            <OperationReview v-else-if="review" :intent="review" :busy="loading" @back="review.repeatOf ? closeModal() : review = undefined" @confirm="confirm" />
            <FavoritePanel v-if="favorites" v-show="!review && !cashboxStore.pending"
                :pid="projectId" :cid="cashboxId" :conflict="favoriteConflict" @review="previewFavorite" @writing="favoriteWriting = $event" />
            <UForm v-if="!cashboxStore.pending && !review && !favorites" class="TransferForm" :state="state" :schema="schema" @submit="submit">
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

                <UFormField v-if="external" class="field" :label="t('catalog.label')">
                    <USelect v-model="categoryId" class="w-full" :items="categoryOptions"
                        :loading="project.categoryLoading" :disabled="loading || project.categoryLoading" />
                    <div v-if="project.categoryError !== null" role="alert">
                        {{ t(failureKey(new ApiFailure(project.categoryError))) }}
                        <UButton type="button" variant="link" @click="project.loadCategories()">{{ t('summary.retry') }}</UButton>
                    </div>
                    <p v-if="categoryRejected" role="alert" class="text-sm text-error">{{ t('catalog.unavailable') }}</p>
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
                    <Button :disabled="loading || !pairValid || (external && project.categoryLoading)" :label="t('reuse.review')" type="submit"/>
                </div>
            </UForm>
        </template>
    </Modal>
</template>

<script setup lang="ts">
import FavoritePanel from './FavoritePanel.vue'
import OperationReview from './OperationReview.vue'
import type { TransferIntent } from '~/components/entities/transaction'
import { ApiFailure } from '~/composables/api'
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

const emit = defineEmits<{ posted: [cashboxId: number] }>()
const project = useProjectStore()
const generation = project.generation
const toast = useToast()
const cashboxStore = useCashboxStore();
const { t } = useI18n();

const days = Number(useRuntimeConfig().public.ledgerKeyDays)
const verified = ref(false)
const review = shallowRef<TransferIntent>()
const favorites = ref(false)
const favoriteConflict = ref(0)
const favoriteWriting = ref(false)
const { state, schema, resetForm } = useForm();
const { isOpen, openModal, closeModal } = useModal();
const { tags, tag, createTag, fetchTags } = useTags(props.projectId);
const { fromId, toId, fromItems, toItems, fromIndex, toIndex, setActiveIds, setFromId, setToId } = useCashboxes(() => cashboxStore.cashboxes);

const pairValid = computed(() => validPair(cashboxStore.cashboxes, fromId.value, toId.value))
const actionTitle = computed(() => t(!fromId.value ? 'look.receive' : !toId.value ? 'look.pay' : 'look.move'))

const { loading, failure, run } = useRequest()
const external = computed(() => !fromId.value || !toId.value)
const categoryId = ref(0)
const categoryRejected = ref(false)
const categoryOptions = computed(() => [
    { label: t('catalog.none'), value: 0 },
    ...project.categoryTree.flatMap(root => [
        { label: root.title, value: root.id },
        ...root.children.map(child => ({ label: root.title + ' / ' + child.title, value: child.id }))
    ])
])

// Keep the outgoing panel mounted until the dialog has finished fading out.
function resetPanel() {
    if (isOpen.value) return
    favoriteWriting.value = false
    review.value = undefined
    favorites.value = false
    verified.value = false
}

watch(isOpen, visible => {
    if (visible && !cashboxStore.pending) void project.loadCategories()
})
watch(external, value => {
    if (!value) categoryId.value = 0
})
watch(categoryId, id => {
    if (id) categoryRejected.value = false
})
watch(categoryOptions, options => {
    if (categoryId.value && !options.some(item => item.value === categoryId.value)) {
        categoryId.value = 0
        categoryRejected.value = true
    }
})

const income = () => {
    resetPanel()
    setActiveIds('income', props.cashboxId)
    openModal()
}

const expense = () => {
    resetPanel()
    setActiveIds('expense', props.cashboxId)
    openModal()
}

function complete(intent: TransferIntent) {
    if (intent.favorite) emit('posted', intent.from || intent.to)
    categoryId.value = 0
    categoryRejected.value = false
    tag.value = undefined
    verified.value = false
    closeModal()
    resetForm()
}

function openRepeat(intent: TransferIntent) {
    if (!intent.repeatOf || intent.projectId !== props.projectId || !project.canEdit ||
        generation !== project.generation || cashboxStore.pending || isOpen.value) return
    resetPanel()
    review.value = intent
    openModal()
}
defineExpose({ openRepeat })

function openFavorites() {
    resetPanel()
    favorites.value = true
    openModal()
}

function previewFavorite(intent: TransferIntent) {
    if (!review.value && !cashboxStore.pending) review.value = Object.freeze(intent)
}

function submit() {
    if (review.value || !isOpen.value || favorites.value || loading.value || cashboxStore.pending || (external.value && project.categoryLoading)) return
    const amount = normalizeAmount(state.amount)
    if (!amount || project.generation !== generation || project.id !== props.projectId ||
        !validPair(cashboxStore.cashboxes, fromId.value, toId.value)) {
        toast.add({ title: t('errors.input'), color: 'error' })
        return
    }
    review.value = Object.freeze({
        categoryTitle: external.value && categoryId.value
            ? categoryOptions.value.find(item => item.value === categoryId.value)?.label : undefined,
        projectId: props.projectId, from: fromId.value, to: toId.value, amount,
        categoryId: external.value && categoryId.value ? categoryId.value : undefined,
        description: state.description, tag: tag.value, key: crypto.randomUUID(), started: Date.now()
    })
}

async function confirm() {
    const intent = review.value
    if (!intent || !isOpen.value || loading.value || cashboxStore.pending || !project.canEdit ||
        generation !== project.generation || project.id !== props.projectId) return
    if (!validPair(cashboxStore.cashboxes, intent.from, intent.to)) {
        review.value = undefined
        if (intent.favorite) favoriteConflict.value++
        toast.add({ title: t('look.invalid'), color: 'error' })
        return
    }
    if (!intent.favorite && !intent.repeatOf && intent.categoryId !== (categoryId.value || undefined)) {
        review.value = undefined
        return
    }
    const success = await run(() => executeIntent(cashboxStore, intent))
    if (success) return complete(intent)
    review.value = undefined
    if (generation !== project.generation || cashboxStore.pending) return
    if (failure.value?.status === 403) {
        project.role = null
        return
    }
    if (intent.repeatOf) {
        closeModal()
        return
    }
    if (intent.favorite) {
        favoriteConflict.value++
        return
    }
    const categoryMissing = failure.value?.code === 'CLASSIFICATION_CONFLICT' || failure.value?.status === 404
    if (intent.categoryId && categoryMissing) {
        categoryId.value = 0
        categoryRejected.value = true
        await project.loadCategories()
    }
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
    if (await run(() => executeIntent(cashboxStore, intent, days))) complete(intent)
}

onMounted(async () => {
    await fetchTags();
})
</script>

<style src="~/assets/css/components/feature/transaction/transfer.scss"></style>
