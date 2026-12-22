<template>
    <div class="ProjectSettings">
        <Loader v-if="loading && !groups.length" class="w-[250px]" />
        <p v-if="failure" role="alert">{{ $t(failureKey(failure)) }}</p>
        <p v-if="!canWrite && !loading && !failure">{{ $t('settings.readOnly') }}</p>
        <p v-if="!failure && !loading && !groups.length">{{ $t('workspace.empty') }}</p>
        <div v-if="groups.length && failure?.status !== 403" class="SettingGroups">
            <section v-for="group in groups" :key="group.id" class="SettingGroup">
                <h2 class="SettingGroup__header">{{ group.title }}</h2>
                <GroupSettings :settings="fields.filter(field => field.groupId === group.id)"
                    :disabled="!canWrite || loading" @change="change" />
            </section>
            <div v-if="canWrite" class="ActionBlock">
                <Button :disabled="loading || !changes.length"
                    :label="$t('settings.save')" @click="save" />
            </div>
        </div>
    </div>
</template>

<script setup lang="ts">
import Loader from '~/components/shared/ui/loader/index.vue'
import Button from '~/components/shared/ui/button/index.vue'
import { GroupSettings } from '~/components/features/settings'
import { getGroups, getSettings, updateSettings, changedFields, type Group, type Setting, type Value } from '~/components/entities/setting'

const props = defineProps<{ projectId: number }>()
const { t } = useI18n()
const project = useProjectStore()
const { loading, run, failure } = useRequest()
const groups = ref<Group[]>([])
const original = ref<Setting[]>([])
const fields = ref<Setting[]>([])
const canWrite = computed(() => project.isOwner && project.id === props.projectId)
const changes = computed(() => changedFields(original.value, fields.value))

function allowLeave() {
    return !canWrite.value || !changes.value.length || window.confirm(t('workspace.discard'))
}
onBeforeRouteLeave(allowLeave)
onBeforeRouteUpdate(allowLeave)

function replace(settings: Setting[]) {
    original.value = settings
    fields.value = settings.map(field => ({ ...field }))
}

function change(id: number, value: Value) {
    const field = fields.value.find(item => item.id === id)
    if (canWrite.value && field && !field.isDisabled) field.value = value
}

async function save() {
    if (!canWrite.value || loading.value || !changes.value.length) return
    const saved = await run(() => updateSettings(props.projectId, changes.value))
    if (saved) replace(saved.data)
    else if (failure.value?.status === 403) replace([])
}

onMounted(async () => {
    const id = props.projectId
    const result = await run(() => Promise.all([getGroups('project', id), getSettings(id)]))
    if (!result) return
    const [list, settings] = result
    groups.value = list.data
    replace(settings.data)
})
</script>

<style src="~/assets/css/components/widgets/project/settings.scss"></style>
