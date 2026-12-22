<script setup lang="ts">
import { projectPath, settingsReturn, workSection, workSections } from '~/utils/workspace'

const props = defineProps<{ pid: number }>()
const project = useProjectStore()
const route = useRoute()
const base = computed(() => '/project/' + props.pid)
const section = computed(() => route.path.slice(base.value.length + 1).split('/')[0])
const settings = computed(() => section.value === 'settings')
const current = computed(() => workSection(section.value))
const heading = ref<HTMLElement>()
watch(() => route.path, () => heading.value?.focus(), { flush: 'post' })
</script>

<template>
    <header class="space-y-3">
        <UButton v-if="settings" variant="link" class="px-0" icon="i-lucide-arrow-left"
            :to="settingsReturn(pid, route.query)">
            {{ $t(route.query.from === 'list' ? 'workspace.back' : 'ai.back') }}
        </UButton>
        <div class="flex flex-wrap items-center justify-between gap-2">
            <h1 ref="heading" tabindex="-1" class="min-w-0 wrap-anywhere focus:outline-none">
                {{ project.title }}
            </h1>
            <UButton v-if="!settings" variant="ghost" color="neutral" icon="i-lucide-settings"
                :to="{ path: base + '/settings', query: { from: current, cashboxId: route.query.cashboxId } }">
                {{ $t('look.settings') }}
            </UButton>
        </div>
        <nav v-if="!settings" class="flex flex-wrap gap-x-5 border-b border-default" :aria-label="$t('workspace.shared')">
            <NuxtLink v-for="name in workSections" :key="name" :to="projectPath(pid, name, route.query.cashboxId)"
                :aria-current="current === name ? 'page' : undefined"
                class="flex min-h-11 items-center border-b-2 text-sm font-medium hover:text-primary"
                :class="current === name ? 'border-primary text-primary' : 'border-transparent text-muted'">
                {{ $t('workspace.' + name) }}
            </NuxtLink>
        </nav>
    </header>
</template>
