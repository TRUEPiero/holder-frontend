<script setup lang="ts">
import { isInstant } from '~/components/entities/assistant'
import { formatCurrency } from '~/utils/formatCurrency'
const props = defineProps<{ value: unknown, field?: string }>()
const { t, te, locale } = useI18n()
const zone = inject('assistantZone', ref('UTC'))
const money = new Set(['pace','targetAmount','replacement','upper','annual','medianIncome','saved','amount','income','expense','net','gross','delta','gap','remaining','monthlyTarget',
    'priceEffect','countEffect','refundEffect','averageCheck','previousCheck','groupDelta','projectDelta','withoutLargest'])
const entries = computed(() => {
    const data = props.value
    if (!data || typeof data !== 'object' || isInstant(data)) return
    return Object.entries(data).filter(([key, item]) => !['userId','profileId','cardId','id','editorId'].includes(key)
        && item !== undefined && !(Array.isArray(item) && !item.length))
})
function label(key: string) {
    if (key === 'target') return t('ai.chosen')
    if (key === 'saved') return t('ai.savedMoney')
    return /^[a-zA-Z0-9_]+$/.test(key) && te('ai.' + key) ? t('ai.' + key) : key.replace(/([a-z])([A-Z])/g, '$1 $2')
}
const display = computed(() => {
    const value = props.value
    if (value == null) return '—'
    if (typeof value === 'boolean') return t(value ? 'ai.yes' : 'ai.no')
    if (isInstant(value)) {
        const timeZone = ['endDate','startDate','estimatedAt'].includes(props.field ?? '') ? 'UTC' : zone.value
        return value.toLocaleString(locale.value, { timeZone }) + ' · ' + timeZone
    }
    if (typeof value === 'string' && money.has(props.field ?? '') && /^-?\d+(\.\d+)?$/.test(value)) {
        const approximate = /\.\d{3}/.test(value)
        return (approximate ? '≈ ' : '') + formatCurrency(value, locale.value)
    }
    return typeof value === 'string' && !['title','path','categoryTitle'].includes(props.field ?? '') ? label(value) : String(value)
})
</script>

<template>
    <dl v-if="entries" class="space-y-2 text-sm wrap-anywhere">
        <div v-for="[key, item] in entries" :key="key" class="flex flex-wrap justify-between gap-x-4 gap-y-1">
            <dt v-if="!Array.isArray(value)" class="text-muted">{{ label(key) }}</dt>
            <dd :class="item && typeof item === 'object' && !isInstant(item) ? 'w-full border-s-2 border-accented ps-3' : 'font-medium tabular-nums'">
                <Facts :value="item" :field="key" />
            </dd>
        </div>
    </dl>
    <span v-else :title="typeof value === 'string' && display.startsWith('≈') ? value : undefined">{{ display }}</span>
</template>
