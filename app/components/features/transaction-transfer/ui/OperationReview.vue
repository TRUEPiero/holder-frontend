<script setup lang="ts">
import type { TransferIntent } from '~/components/entities/transaction'
import { formatCurrency } from '~/utils/formatCurrency'

const props = defineProps<{ intent: TransferIntent, busy: boolean }>()
defineEmits<{ back: [], confirm: [] }>()
const { t, locale } = useI18n()
const boxes = useCashboxStore()
const box = (id: number) => id ? boxes.cashboxes.find(row => row.id === id)?.title + ' #' + id : t('look.external')
const details = computed(() => [
    [t('look.from'), box(props.intent.from)],
    [t('look.to'), box(props.intent.to)],
    [t('transaction.transfer.form.description'), props.intent.description],
    [t('catalog.label'), props.intent.categoryTitle],
    [t('transaction.transfer.form.tag'), props.intent.tag]
])
</script>

<template>
    <div class="space-y-5 wrap-anywhere">
        <div>
            <p class="text-sm text-muted">{{ t(!intent.from ? 'look.receive' : !intent.to ? 'look.pay' : 'look.move') }}</p>
            <strong class="text-2xl tabular-nums">{{ formatCurrency(intent.amount, locale) }}</strong>
        </div>
        <dl class="space-y-2 text-sm">
            <template v-for="[label, value] in details" :key="label">
                <div v-if="value" class="flex flex-wrap justify-between gap-2">
                    <dt class="text-muted">{{ label }}</dt><dd class="font-medium">{{ value }}</dd>
                </div>
            </template>
        </dl>
        <div class="flex flex-wrap justify-end gap-2">
            <UButton variant="ghost" :disabled="busy" @click="$emit('back')">{{ t('team.back') }}</UButton>
            <UButton :loading="busy" @click="$emit('confirm')">{{ t('reuse.confirm') }}</UButton>
        </div>
    </div>
</template>
