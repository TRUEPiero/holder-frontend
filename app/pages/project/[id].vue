<template>
    <ProjectDetail v-slot="{ onSelect, onEmpty }" v-if="id" :key="id" :project-id="id">
        <CashboxList @empty="onEmpty" @selected="onSelect" :project-id="id" />
    </ProjectDetail>
    <p v-else role="alert">{{ $t('errors.missing') }}</p>
</template>

<script setup lang="ts">
    import { ProjectDetail } from '~/components/widgets/project'

    import { CashboxList } from '~/components/widgets/cashbox'

    const route = useRoute()
    const project = useProjectStore()
    const id = computed(() => parseProjectId(route.params.id))
    let generation = project.enter(id.value)
    watch(id, value => {
        generation = project.enter(value)
    }, { flush: 'sync' })
    onBeforeUnmount(() => {
        project.leave(generation)
    })
</script>
