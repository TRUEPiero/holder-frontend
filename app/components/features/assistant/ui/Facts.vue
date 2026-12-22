<script setup lang="ts">
import { isInstant } from '~/components/entities/assistant'
import { formatCurrency } from '~/utils/formatCurrency'
const props = defineProps<{ value: unknown, field?: string }>()
const { t, te, locale } = useI18n()
const zone = inject('assistantZone', ref('UTC'))
const money = new Set(['baseline','rounding','regular','special','pace','targetAmount','replacement','upper','annual','medianIncome','saved','amount','income','expense','net','gross','delta','gap','remaining','monthlyTarget',
    'priceEffect','countEffect','refundEffect','averageCheck','previousCheck','groupDelta','projectDelta','withoutLargest'])
const grouped = (value: unknown) => !!value && typeof value === 'object' && !isInstant(value)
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
    if (props.field === 'specialDays' && typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 7) {
        // The API numbers days from Monday (1) through Sunday (7).
        return new Date(Date.UTC(2024, 0, value)).toLocaleDateString(locale.value, { weekday: 'long', timeZone: 'UTC' })
    }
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
    <dl v-if="entries" class="AssistantFacts wrap-anywhere" :class="{ FactArray: Array.isArray(value) }">
        <div v-for="[key, item] in entries" :key="key">
            <dt v-if="!Array.isArray(value)" :class="grouped(item) ? 'FactTitle' : 'text-muted'">{{ label(key) }}</dt>
            <dd :class="grouped(item) ? 'FactGroup' : 'FactValue'">
                <Facts :value="item" :field="Array.isArray(value) ? field : key" />
            </dd>
        </div>
    </dl>
    <span v-else :title="typeof value === 'string' && display.startsWith('≈') ? value : undefined">{{ display }}</span>
</template>
