<script setup lang="ts">
import { ProjectDetail } from '~/components/widgets/project'
import { CashboxList } from '~/components/widgets/cashbox'

const project = useProjectStore()
</script>

<template>
    <ProjectDetail v-if="project.id" v-slot="{ select, ready }" :project-id="project.id" section="operations">
        <CashboxList :project-id="project.id" @selected="select" @ready="ready" />
    </ProjectDetail>
</template>
