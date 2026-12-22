<script setup lang="ts">
import type { Condition, Catalog, Leaf } from '~/components/entities/assistant'
const props = defineProps<{ metrics: Record<string, string>, catalog: Catalog, depth: number, full: boolean }>()
const node = defineModel<Condition>({ required: true })
const { t, te } = useI18n()
const children = computed(() => 'all' in node.value ? node.value.all : 'any' in node.value ? node.value.any : [])
const mode = computed(() => 'any' in node.value ? 'any' : 'all')
const metrics = computed(() => Object.keys(props.metrics).map(value => ({
    label: te('ai.' + value) ? t('ai.' + value) : value, value
})))
const symbols: Record<string,string> = { gt: '>', gte: '≥', eq: '=', lt: '<', lte: '≤' }
const leaf = (metric = Object.keys(props.metrics)[0] ?? ''): Leaf => ({
    metric, op: 'gt', value: props.metrics[metric] === 'integer' ? 0 : '0'
})
function add(group: boolean) {
    const next = group ? { all: [leaf()] } : leaf()
    if ('metric' in node.value) node.value = { all: [node.value, next] }
    else children.value.push(next)
}
function update(value: string | number) {
    const row = node.value
    if ('metric' in row) row.value = props.metrics[row.metric] === 'integer' && /^\d+$/.test(String(value))
        ? Number(value) : String(value).replace(',', '.')
}
</script>

<template>
    <div class="space-y-2 border-s-2 border-accented ps-3">
        <div v-if="'metric' in node" class="flex flex-wrap items-center gap-2">
            <USelect :model-value="node.metric" :items="metrics" :aria-label="t('ai.metric')" @update:model-value="node = leaf($event)" />
            <USelect v-model="node.op" :items="catalog.operators.map(value => ({ value, label: symbols[value] || value }))" :aria-label="t('ai.op')" />
            <UInput :model-value="String(node.value)" inputmode="decimal" class="w-32" :aria-label="t('ai.value')" @update:model-value="update" />
            <small>{{ t('ai.' + props.metrics[node.metric]) }}</small>
        </div>
        <template v-else>
            <USelect :model-value="mode" :aria-label="t('ai.condition')" :items="[{ value: 'all', label: t('ai.every') }, { value: 'any', label: t('ai.one') }]"
                @update:model-value="node = $event === 'all' ? { all: children } : { any: children }" />
            <div v-for="(child,i) in children" :key="i" class="flex items-start gap-1">
                <RuleCondition class="min-w-0 flex-1" :model-value="child" :metrics="props.metrics" :catalog="catalog"
                    :depth="depth+1" :full="full" @update:model-value="children[i] = $event" />
                <UButton v-if="children.length > 1" color="error" variant="ghost" icon="i-lucide-x" :aria-label="t('ai.delete')" @click="children.splice(i,1)" />
            </div>
        </template>
        <template v-if="!full && depth < 2 && (depth === 0 || !('metric' in node))">
            <UButton variant="link" @click="add(false)">+ {{ t('ai.condition') }}</UButton>
            <UButton v-if="!depth" variant="link" @click="add(true)">{{ t('ai.addGroup') }}</UButton>
        </template>
    </div>
</template>
