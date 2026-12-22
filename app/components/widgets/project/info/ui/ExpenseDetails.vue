<script setup lang="ts">
import { expenses, type ExpenseGroup } from '~/components/entities/project'
import { useRequest, failureKey } from '~/composables/request'
import { formatCurrency } from '~/utils/formatCurrency'
import { onMounted, ref } from 'vue'

const props = defineProps<{ group: ExpenseGroup }>()
defineEmits<{ close: [], refresh: [] }>()
const { t, locale } = useI18n()
const { loading, failure, run } = useRequest()
const result = ref<Awaited<ReturnType<typeof expenses>>>()

async function load() {
    if (loading.value) return
    const response = await run(() => expenses(props.group, result.value))
    if (response) result.value = response
}
onMounted(load)
</script>

<template>
    <UModal open :title="group.title" @update:open="$emit('close')">
        <template #body>
            <div v-if="failure" role="alert">
                {{ t(failure.status === 409 ? 'expenseChanged' : failureKey(failure)) }}
                <UButton variant="link" @click="failure.status === 409 ? $emit('refresh') : load()">
                    {{ t(failure.status === 409 ? 'summary.refresh' : 'summary.retry') }}
                </UButton>
            </div>
            <template v-else-if="result">
                <strong>{{ formatCurrency(result.total, locale) }} · {{ result.data.length }}/{{ result.count }}</strong>
                <p v-if="!result.count">{{ t('summary.empty') }}</p>
                <div v-for="row in result.data" :key="row.id" class="flex flex-wrap justify-between gap-2 py-3 border-b border-default wrap-anywhere">
                    <div>{{ row.description || '#' + row.id }}
                        <p class="text-sm text-muted">{{ new Date(row.createdAt).toLocaleString(locale) }} · {{ t('plan.cashbox') }} #{{ row.cashboxId }}</p>
                        <small v-if="row.originalId">{{ t('activity.compensation') }} #{{ row.originalId }}</small>
                    </div>
                    <b>{{ formatCurrency(row.signedExpense, locale) }}</b>
                </div>
                <UButton v-if="result.nextCursor" variant="ghost" :disabled="loading" @click="load">{{ t('expenseMore') }}</UButton>
            </template>
            <UProgress v-if="loading" />
        </template>
    </UModal>
</template>
