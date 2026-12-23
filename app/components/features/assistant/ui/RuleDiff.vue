<script setup lang="ts">
import type { Condition, Payload } from '~/components/entities/assistant'
const props = defineProps<{ before: Payload, after: Payload }>()
const { t, te } = useI18n()
const label = (name: string) => te('ai.'+name) ? t('ai.'+name) : name
function format(value: unknown): string {
    if (typeof value === 'boolean') return t(value ? 'ai.enabled' : 'rp.disabled')
    if (Array.isArray(value)) return value.join(', ') || '—'
    if (typeof value === 'string') return label(value)
    return String(value)
}
function conditionText(node: Condition): string {
    if ('metric' in node) {
        const operators: Record<string,string> = { gt: '>', gte: '≥', lt: '<', lte: '≤', eq: '=' }
        return [label(node.metric), operators[node.op] ?? node.op, node.value].join(' ')
    }
    const group = 'all' in node ? node.all : node.any
    const join = 'all' in node ? ' ∧ ' : ' ∨ '
    return '(' + group.map(conditionText).join(join) + ')'
}

function fields(data: Payload) {
    const result = new Map<string,string>()
    for (const [code,row] of Object.entries(data.overrides)) {
        for (const [key,value] of Object.entries(row)) result.set(label(code)+' · '+label(key),format(value))
    }
    for (const rule of data.customRules) {
        for (const [key,value] of Object.entries(rule)) {
            if (key === 'key') continue
            const text = key === 'condition' ? conditionText(rule.condition) : format(value)
            result.set(label(rule.template)+' · '+rule.key+' · '+label(key),text)
        }
    }
    return result
}
const changes = computed(() => {
    const before = fields(props.before)
    const after = fields(props.after)
    return [...new Set([...before.keys(),...after.keys()])].filter(key => before.get(key) !== after.get(key))
        .map(key => ({ key, from: before.get(key) ?? t('rp.reset'), to: after.get(key) ?? t('rp.reset') }))
})
</script>
<template>
    <dl v-if="changes.length" class="divide-y divide-default text-sm wrap-anywhere">
        <div v-for="row in changes" :key="row.key" class="flex flex-wrap justify-between gap-x-4 gap-y-1 py-2">
            <dt class="text-muted">{{ row.key }}</dt>
            <dd class="min-w-0 tabular-nums">{{ row.from }} → <strong>{{ row.to }}</strong></dd>
        </div>
    </dl>
    <p v-else>{{ t('rp.same') }}</p>
</template>
