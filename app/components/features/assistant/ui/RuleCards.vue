<script setup lang="ts">
import type { Catalog, CategoryOption, Condition, Payload } from '~/components/entities/assistant'
import { formatCurrency } from '~/utils/formatCurrency'
import { comparisonSymbols } from '../rules'

const props = defineProps<{ rules: Payload['customRules'], categories: CategoryOption[], metrics: Catalog['metrics'] }>()
const { t, te, locale } = useI18n()
const label = (name: string) => te('ai.' + name) ? t('ai.' + name) : name
const names = computed(() => new Map(props.categories.map(item => [item.value, item.label])))

function describe(node: Condition, scope: string): string {
    if ('metric' in node) {
        const type = props.metrics[scope]?.[node.metric]
        const value = type === 'money' && !/\.\d{3}/.test(String(node.value))
            ? formatCurrency(node.value, locale.value) : node.value
        return [label(node.metric), comparisonSymbols[node.op] ?? node.op, value].join(' ')
    }
    const items = 'all' in node ? node.all : node.any
    const mode = 'all' in node ? t('ai.every') : t('ai.one')
    return mode + ' (' + items.map(item => describe(item, scope)).join(' · ') + ')'
}
</script>

<template>
    <section class="space-y-3 border-t border-default pt-5">
        <h3 class="font-semibold">{{ t('ai.customRules') }}</h3>
        <div class="grid gap-3 lg:grid-cols-2">
            <article v-for="rule in rules" :key="rule.key" class="flex min-w-0 flex-col gap-3 rounded-xl bg-muted p-4 text-sm">
                <header class="flex flex-wrap items-start justify-between gap-2">
                    <div>
                        <h4 class="font-semibold">{{ label(rule.template) }}</h4>
                        <span class="text-xs text-muted">{{ rule.key }}</span>
                    </div>
                    <UBadge variant="soft" :color="rule.enabled ? 'primary' : 'neutral'">
                        {{ t(rule.enabled ? 'ai.enabled' : 'ai.disabled') }}
                    </UBadge>
                </header>
                <div>
                    <p class="font-medium">{{ describe(rule.condition, rule.scope) }}</p>
                    <p class="mt-1 text-muted">
                        {{ label(rule.scope === 'budget' ? 'budgetScope' : rule.scope) }} · {{ label(rule.period) }}
                    </p>
                    <p v-if="rule.categoryIds.length" class="mt-1">
                        {{ rule.categoryIds.map(id => names.get(id) ?? '#' + id).join(', ') }}
                    </p>
                </div>
                <footer class="mt-auto flex flex-wrap gap-x-5 gap-y-1 text-muted">
                    <span>{{ t('ai.priority') }} · {{ rule.priority }}</span>
                    <span>{{ t('ai.cooldownDays') }} · {{ rule.cooldownDays }}</span>
                </footer>
            </article>
        </div>
    </section>
</template>
