<script setup lang="ts">
import { projectPath } from '~/utils/workspace'
import ProjectInfo from '../../info/ui/ProjectInfo.vue'

const props = defineProps<{ projectId: number, section: 'overview' | 'operations' | 'budgets' }>()
const accounts = useCashboxStore()
const route = useRoute()
const loaded = ref(false)
const requested = computed(() => parseProjectId(route.query.cashboxId))
const selected = computed(() => loaded.value && props.section !== 'overview'
    ? accounts.cashboxes.find(box => box.id === requested.value)
    : undefined)

watch(selected, box => accounts.setActive(box), { immediate: true })

function ready() {
    loaded.value = true
}

function select() {
    const section = props.section === 'budgets' ? 'budgets' : 'operations'
    return navigateTo(projectPath(props.projectId, section, String(accounts.activeId)))
}
</script>

<template>
    <div class="ProjectDetail">
        <div class="ProjectPane" :class="{ 'max-lg:order-last': section === 'operations' && !selected }">
            <ProjectInfo :project-id="projectId" :section="section" :cashbox="selected" @select="select" />
        </div>
        <aside class="AccountsPane"><slot :select="select" :ready="ready" /></aside>
    </div>
</template>

<style src="~/assets/css/components/widgets/project/detail.scss"></style>
