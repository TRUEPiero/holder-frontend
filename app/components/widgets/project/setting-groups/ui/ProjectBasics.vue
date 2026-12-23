<script setup lang="ts">
import { DeleteProject } from '~/components/features/project-delete'
import { UpdateProject } from '~/components/features/project-update'
import { getById } from '~/components/entities/project'
import ProjectSettingGroups from './ProjectSettingGroups.vue'

const props = defineProps<{ pid: number }>()
const route = useRoute()
const project = useProjectStore()
const editing = ref(false)
const removing = ref(false)
const { run } = useRequest()

async function reload() {
    editing.value = false
    const generation = project.generation
    const result = await run(() => getById(props.pid))
    if (result) project.setProject(result.data, generation, project.role)
}

function deleted() {
    removing.value = false
    project.enter(null)
    return navigateTo('/project/list?page=' + (parseProjectId(route.query.page) ?? 1), { replace: true })
}

onMounted(() => {
    const action = route.query.action
    if (action === 'rename' || action === 'remove') document.getElementById(action)?.focus()
})
</script>

<template>
    <div v-if="project.current" class="w-full min-w-0 space-y-6">
        <div class="flex flex-wrap items-center gap-2">
            <strong class="wrap-anywhere">{{ project.title }}</strong>
            <UButton v-if="project.canEdit" id="rename" icon="i-lucide-pencil" variant="ghost" size="sm" @click="editing = true">
                {{ $t('project.table.actions.edit') }}
            </UButton>
        </div>
        <ProjectSettingGroups :project-id="pid" />
        <div v-if="project.isOwner" class="flex flex-wrap items-center justify-between gap-3 border-t border-default pt-5">
            <p class="text-sm text-muted">{{ $t('workspace.removeHint') }}</p>
            <UButton id="remove" icon="i-lucide-trash-2" color="error" variant="ghost" @click="removing = true">
                {{ $t('project.delete.header') }}
            </UButton>
            <DeleteProject v-model="removing" :project-id="pid" :title="project.current.title"
                @close="removing = false" @delete="deleted" />
        </div>
        <UpdateProject v-if="project.canEdit && editing" v-model="editing" :project="project.current"
            @close="editing = false" @edit="reload" />
    </div>
</template>
