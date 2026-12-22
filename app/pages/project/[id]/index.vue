<script setup lang="ts">
import { ProjectDetail } from '~/components/widgets/project'
import { CashboxList } from '~/components/widgets/cashbox'

// All three URLs share one mounted workspace. Only the section content changes.
definePageMeta({
    path: '/project/:id/:section(operations|budgets)?',
    key: route => 'workspace-' + route.params.id
})
const route = useRoute()
const section = computed(() => {
    const name = route.params.section
    return name === 'operations' || name === 'budgets' ? name : 'overview'
})
const project = useProjectStore()
</script>

<template>
    <ProjectDetail v-if="project.id" v-slot="{ select, ready }" :project-id="project.id" :section="section">
        <CashboxList :project-id="project.id" @selected="select" @ready="ready" />
    </ProjectDetail>
</template>
