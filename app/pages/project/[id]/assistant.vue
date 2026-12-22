<script setup lang="ts">
import { AssistantWorkspace } from '~/components/widgets/assistant'
const project = useProjectStore()
</script>

<template>
    <AssistantWorkspace v-if="project.id" :pid="project.id" />
</template>
