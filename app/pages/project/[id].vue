<script setup lang="ts">
import { getById } from '~/components/entities/project'
import { projectRole } from '~/components/entities/membership'
import { ProjectNavigation } from '~/components/widgets/project'

const route = useRoute()
const project = useProjectStore()
const user = useUserStore()
const { failure, loading, run } = useRequest()
const pid = computed(() => parseProjectId(route.params.id))
let generation = project.enter(pid.value)

const accessDenied = computed(() => failure.value && [401, 403, 404].includes(failure.value.status))
const unavailable = computed(() => failure.value && (!project.current || accessDenied.value))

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
    if (result) {
        const returning = project.current?.id === id
        project.setProject(result.data, scope, result.role)
        if (returning) project.focusRevision++
    } else if (accessDenied.value) {
        generation = project.enter(id)
    }
}

// A tab switch can dispatch both visibilitychange and focus for one return.
let away = false
function background() {
    away = true
}
function resume() {
    if (document.hidden || !away) return
    away = false
    if (!loading.value) void load()
}
function visibility() {
    if (document.hidden) background()
    else resume()
}

watch(pid, id => {
    generation = project.enter(id)
    void load()
}, { flush: 'sync' })
onMounted(() => {
    window.addEventListener('blur', background)
    window.addEventListener('focus', resume)
    document.addEventListener('visibilitychange', visibility)
    void load()
})
onBeforeUnmount(() => {
    window.removeEventListener('blur', background)
    window.removeEventListener('focus', resume)
    document.removeEventListener('visibilitychange', visibility)
    project.leave(generation)
})
</script>

<template>
    <div v-if="!pid || unavailable" class="space-y-3">
        <p role="alert">{{ $t(failure ? failureKey(failure) : 'errors.missing') }}</p>
        <UButton to="/project/list" variant="link">{{ $t('workspace.back') }}</UButton>
        <UButton v-if="pid" @click="load">{{ $t('summary.retry') }}</UButton>
    </div>
    <div v-else-if="project.current?.id === pid && user.user" :key="project.generation" class="space-y-5">
        <ProjectNavigation :pid="pid" />
        <div v-if="failure" role="alert">
            {{ $t(failureKey(failure)) }}
            <UButton variant="link" @click="load">{{ $t('summary.retry') }}</UButton>
        </div>
        <NuxtPage />
    </div>
    <UProgress v-else />
</template>
