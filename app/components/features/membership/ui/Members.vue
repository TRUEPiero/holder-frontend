<script setup lang="ts">
import { listMembers, listRoles, inviteMember, editMember } from '~/components/entities/membership'
import { ApiFailure } from '~/composables/api'

const props = defineProps<{ projectId: number }>()
const { t } = useI18n()
const user = useUserStore()
const project = useProjectStore()
const manage = computed(() => project.id === props.projectId && project.isOwner)
const open = ref(false)
const fields = reactive({ email: '' })
const members = ref<Awaited<ReturnType<typeof listMembers>>>([])
const roles = ref<Awaited<ReturnType<typeof listRoles>>>([])
const busy = ref(false)
const error = ref('')
const inviteError = ref('')
const notice = ref('')
const pending = ref<{ id: number, name: string, current: string, role: number | null }>()
const confirmation = computed(() => manage.value ? pending.value : undefined)
const modalTitle = computed(() => {
    if (!confirmation.value) return t('team.title')
    return confirmation.value.role === null ? t('team.removeTitle') : t('team.changeTitle')
})

function roleLabel(name: string) {
    switch (name.toLowerCase()) {
        case 'owner': return t('team.owner')
        case 'editor': return t('team.editor')
        case 'viewer': return t('team.viewer')
        default: return name
    }
}

let alive = true
onBeforeUnmount(() => { alive = false })

async function load() {
    members.value = []
    roles.value = []
    const [people, choices] = await Promise.allSettled([
        listMembers(props.projectId), manage.value ? listRoles(props.projectId) : Promise.resolve([])
    ])
    if (people.status === 'fulfilled') members.value = people.value
    else error.value = failureKey(people.reason)
    if (choices.status === 'fulfilled') roles.value = choices.value
    else error.value ||= failureKey(choices.reason)
}

async function run(action: 'load' | 'send' | 'edit') {
    if (busy.value || (action !== 'load' && !manage.value)) return
    busy.value = true
    error.value = notice.value = ''
    try {
        if (action === 'send') {
            inviteError.value = ''
            await inviteMember(props.projectId, fields.email.trim())
            fields.email = ''
            notice.value = 'team.sent'
        } else {
            if (action === 'edit' && pending.value) {
                await editMember(props.projectId, pending.value.id, pending.value.role)
                pending.value = undefined
            }
            if (alive) await load()
        }
    } catch (reason) {
        if (action === 'send') {
            const status = reason instanceof ApiFailure ? reason.status : 0
            if (status === 429) inviteError.value = 'team.rateLimit'
            else if (status === 503) inviteError.value = 'team.deliveryFailed'
            else if (status === 404) inviteError.value = 'team.notFound'
            else inviteError.value = failureKey(reason)
        } else error.value = failureKey(reason)
        pending.value = undefined
    } finally {
        busy.value = false
    }
}

watch(() => fields.email, () => { inviteError.value = notice.value = '' }, { flush: 'sync' })
watch(open, value => {
    inviteError.value = ''
    pending.value = undefined
    fields.email = ''
    if (value) void run('load')
})
</script>

<template>
    <UModal v-model:open="open" :title="modalTitle" :close="!busy" :dismissible="!busy">
        <UButton variant="ghost" icon="i-lucide-users" :label="t('team.title')" />
        <template #body>
            <div v-if="confirmation" class="space-y-4">
                <div aria-live="polite" class="space-y-1">
                    <p class="font-semibold wrap-anywhere">{{ confirmation.name }}</p>
                    <p v-if="confirmation.role === null" class="text-sm text-muted">{{ t('team.loss') }}</p>
                    <p v-else class="flex flex-wrap items-center gap-2 text-sm text-muted">
                        {{ roleLabel(confirmation.current) }}
                        <UIcon name="i-lucide-arrow-right" aria-hidden="true" />
                        <strong class="text-primary">{{ roleLabel(roles.find(r => r.id === confirmation?.role)?.name ?? '') }}</strong>
                    </p>
                </div>
                <div class="flex flex-wrap justify-end gap-2">
                    <UButton color="neutral" variant="ghost" :disabled="busy" @click="pending = undefined">{{ t('team.cancel') }}</UButton>
                    <UButton :color="confirmation.role === null ? 'error' : 'primary'" :loading="busy" @click="run('edit')">
                        {{ confirmation.role === null ? t('team.removeAction') : t('team.changeAction') }}
                    </UButton>
                </div>
            </div>
            <div v-else class="space-y-4">
                <UForm v-if="manage" :state="fields" class="flex flex-wrap gap-2" @submit="run('send')">
                    <UInput v-model="fields.email" class="grow" type="email" placeholder="Email" aria-label="Email"
                        :disabled="busy" :aria-invalid="!!inviteError" required maxlength="254" />
                    <UButton type="submit" :disabled="busy || !fields.email.trim()">{{ t('team.invite') }}</UButton>
                </UForm>
                <p v-if="inviteError" role="alert" class="text-sm">{{ t(inviteError) }}</p>
                <p v-if="notice" role="status">{{ t(notice) }}</p>
                <p v-if="error" role="alert">{{ t(error) }} <UButton variant="link" @click="run('load')">{{ t('summary.retry') }}</UButton></p>
                <p v-if="!busy && !members.length && !error">{{ t('team.empty') }}</p>
                <div v-for="member in members" :key="member.id" class="flex flex-wrap items-center gap-2 border-t border-default pt-3">
                    <span class="grow wrap-anywhere">{{ member.name || '#' + member.userId }}</span>
                    <template v-if="manage && member.role.toLowerCase() !== 'owner' && member.userId !== user.user?.id">
                        <USelect v-if="roles.length" :aria-label="t('team.role')" :placeholder="member.role || t('team.role')"
                            :disabled="busy" :items="roles.map(r => ({ value: r.id, label: roleLabel(r.name), disabled: r.name === member.role }))"
                            :model-value="roles.find(r => r.name === member.role)?.id"
                            @update:model-value="id => { if (id) pending = { id: member.id, name: member.name || '#' + member.userId, current: member.role, role: id } }" />
                        <span v-else>{{ roleLabel(member.role) }}</span>
                        <UButton color="error" variant="ghost" icon="i-lucide-user-minus" :aria-label="t('team.remove')"
                            :disabled="busy" @click="pending = { id: member.id, name: member.name || '#' + member.userId, current: member.role, role: null }" />
                    </template>
                    <span v-else>{{ roleLabel(member.role) }}</span>
                </div>
            </div>
        </template>
    </UModal>
</template>
