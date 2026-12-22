<script setup lang="ts">
import { getById } from '~/components/entities/project'
import { projectRole } from '~/components/entities/membership'
import { ProjectNavigation } from '~/components/widgets/project'

const route = useRoute()
const project = useProjectStore()
const user = useUserStore()
const { failure, run } = useRequest()
const pid = computed(() => parseProjectId(route.params.id))
let generation = project.enter(pid.value)

async function load() {
    const id = pid.value
    const scope = generation
    const uid = user.user?.id
    if (!id || !uid || project.generation !== scope) return
    const result = await run(async () => {
        const { data } = await getById(id)
        const role = await projectRole(id, data.ownerId, uid).catch(() => null)
        return { data, role }
    })
    if (scope !== project.generation || uid !== user.user?.id) return
    if (result) project.setProject(result.data, scope, result.role)
    else if (failure.value) generation = project.enter(id)
}

watch(pid, id => {
    generation = project.enter(id)
    void load()
}, { flush: 'sync' })
onMounted(() => {
    window.addEventListener('focus', load)
    void load()
})
onBeforeUnmount(() => {
    window.removeEventListener('focus', load)
    project.leave(generation)
})
</script>

<template>
    <div v-if="!pid || failure" class="space-y-3">
        <p role="alert">{{ $t(failure ? failureKey(failure) : 'errors.missing') }}</p>
        <UButton to="/project/list" variant="link">{{ $t('workspace.back') }}</UButton>
        <UButton v-if="pid" @click="load">{{ $t('summary.retry') }}</UButton>
    </div>
    <div v-else-if="project.current?.id === pid && user.user" :key="project.generation" class="space-y-5">
        <ProjectNavigation :pid="pid" />
        <NuxtPage />
    </div>
    <UProgress v-else />
</template>
