<script setup lang="ts">
import { ProjectBasics, BudgetPlanning } from '~/components/widgets/project'
import { AssistantWorkspace } from '~/components/widgets/assistant'
import { CategoryManager } from '~/components/features/category-manager'
import { Members } from '~/components/features/membership'
import { PersonalAlerts } from '~/components/features/personal-alerts'
import { ProjectTags } from '~/components/features/project-tags'

const route = useRoute()
const project = useProjectStore()
const pid = computed(() => parseProjectId(route.params.id))
const { t } = useI18n()
const panel = computed(() => String(route.params.panel || 'general'))
const groups = [
    { name: 'shared', items: ['general', 'members', 'categories', 'tags'] },
    { name: 'automation', items: ['rules', 'schedules'] },
    { name: 'personal', items: ['notifications', 'assistant'] }
]
const label = (name: string) => t('workspace.' + (name === 'assistant' ? 'preferences' : name))
const options = computed(() => groups.flatMap(group => group.items.map(value => ({
    label: label(value), value, group: group.name
}))))
const active = computed(() => options.value.find(item => item.value === panel.value))
function link(name: string) {
    const { from, page, cashboxId } = route.query
    return {
        path: '/project/' + pid.value + '/settings' + (name === 'general' ? '' : '/' + name),
        query: { from, page, cashboxId }
    }
}
const target = computed(() => {
    const kind = route.query.kind
    const id = parseProjectId(route.query.target)
    if (!id) return {}
    if (kind === 'cashbox') return { cid: id }
    if (kind === 'category' || kind === 'schedule') return { kind, id } as const
    return {}
})
</script>

<template>
    <div v-if="pid" class="grid items-start gap-5 md:grid-cols-[15rem_minmax(0,1fr)]">
        <nav class="hidden space-y-6 md:block" :aria-label="t('look.settings')">
            <div v-for="group in groups" :key="group.name" class="space-y-1">
                <h2 class="px-3 text-xs font-semibold uppercase tracking-wide text-muted">{{ t('workspace.' + group.name) }}</h2>
                <NuxtLink v-for="name in group.items" :key="name" :to="link(name)"
                    class="block rounded-lg px-3 py-3 text-sm font-medium hover:bg-elevated"
                    :class="{ 'bg-primary/10 text-primary': name === panel }"
                    :aria-current="panel === name ? 'page' : undefined">{{ label(name) }}</NuxtLink>
            </div>
        </nav>
        <USelect class="w-full md:hidden" :aria-label="t('workspace.pick')" :items="options"
            :model-value="panel" @update:model-value="navigateTo(link($event))" />
        <UCard v-if="active" :key="[panel, project.role, route.query.kind, route.query.target].join(':')" class="min-w-0 wrap-anywhere">
            <h2 class="sr-only md:not-sr-only md:text-xl md:font-semibold">{{ active.label }}</h2>
            <p class="mb-6 mt-1 text-sm text-muted">{{ t(active.group === 'personal' ? 'workspace.privateHint' : 'workspace.sharedHint') }}</p>
            <ProjectBasics v-if="panel === 'general'" :pid="pid" />
            <Members v-else-if="panel === 'members'" :project-id="pid" />
            <CategoryManager v-else-if="panel === 'categories'" />
            <ProjectTags v-else-if="panel === 'tags'" :pid="pid" />
            <BudgetPlanning v-else-if="panel === 'schedules'" :pid="pid" schedules />
            <PersonalAlerts v-else-if="panel === 'notifications'" :pid="pid" inline v-bind="target" />
            <AssistantWorkspace v-else :pid="pid" :mode="panel === 'rules' ? 'rules' : 'preferences'" />
        </UCard>
        <p v-else role="alert">{{ t('errors.missing') }}</p>
    </div>
</template>
