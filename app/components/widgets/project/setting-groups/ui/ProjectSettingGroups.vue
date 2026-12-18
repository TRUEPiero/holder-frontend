<template>
    <div class="ProjectSettings">
        <h2 v-if="!embedded" class="SectionTitle">{{ $t('look.settings') }}</h2>
        <p class="mb-4 text-muted">{{ title }}</p>
        <UCard :ui="embedded ? { root: 'ring-0 overflow-visible', body: 'p-0 sm:p-0' } : {}">
            <Loader v-if="loading && !groups.length" class="w-[250px]" />
            <p v-if="failure" role="alert">{{ $t(failureKey(failure)) }}</p>
            <p v-if="!canWrite && !loading && !failure">{{ $t('settings.readOnly') }}</p>
            <div class="SettingGroups">
                <section v-for="group in groups" :key="group.id" class="SettingGroup">
                    <h2 class="SettingGroup__header">{{ group.title }}</h2>
                    <GroupSettings :settings="fields.filter(field => field.groupId === group.id)"
                        :disabled="!canWrite || loading" @change="change" />
                </section>
                <div class="ActionBlock">
                    <Button :label="$t('settings.close')" variant="subtle" @click="emit('close')" />
                    <Button v-if="canWrite" :disabled="loading || !changes.length"
                        :label="$t('settings.save')" @click="save" />
                </div>
            </div>
        </UCard>
    </div>
</template>

<script setup lang="ts">
import Loader from '~/components/shared/ui/loader/index.vue'
import Button from '~/components/shared/ui/button/index.vue'
import { GroupSettings } from '~/components/features/settings'
import { getById } from '~/components/entities/project'
import { getGroups, getSettings, updateSettings, changedFields, type Group, type Setting, type Value } from '~/components/entities/setting'

const emit = defineEmits(['close'])
const props = defineProps<{ projectId: number, embedded?: boolean }>()
const user = useUserStore()
const { loading, run, failure } = useRequest()
const groups = ref<Group[]>([])
const original = ref<Setting[]>([])
const fields = ref<Setting[]>([])
const title = ref('')
const ownerId = ref<number>()
// Membership names alone do not prove both required permissions.
const canWrite = computed(() => !!user.user && ownerId.value === user.user.id)
const changes = computed(() => changedFields(original.value, fields.value))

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
}

onMounted(async () => {
    const id = props.projectId
    const result = await run(() => Promise.all([getById(id), getGroups('project', id), getSettings(id)]))
    if (!result) return
    const [project, list, settings] = result
    groups.value = list.data
    title.value = project.data.title
    ownerId.value = project.data.ownerId
    replace(settings.data)
})
</script>

<style src="~/assets/css/components/widgets/project/settings.scss"></style>
