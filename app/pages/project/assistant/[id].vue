<script setup lang="ts">
import { AssistantWorkspace } from '~/components/widgets/assistant'
const project = useProjectStore()
const user = useUserStore()
const route = useRoute()
const id = computed(() => parseProjectId(route.params.id))
let generation = project.enter(id.value)
watch(id, value => {
    generation = project.enter(value)
}, { flush: 'sync' })
onBeforeUnmount(() => {
    project.leave(generation)
})
</script>

<template>
    <AssistantWorkspace v-if="id && user.user && project.id === id" :key="project.generation" :pid="id" />
    <p v-else role="alert">{{ $t('errors.missing') }}</p>
</template>
