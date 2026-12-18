<script setup lang="ts">
import { acceptInvite } from '~/components/entities/membership'

const { t } = useI18n()
const router = useRouter()
const localePath = useLocalePath()
const open = ref(false)
const fields = reactive({ project: '', code: '' })
const busy = ref(false)
const error = ref('')
const pid = computed(() => Number(fields.project))
watch(open, () => {
    fields.project = fields.code = error.value = ''
})
let active = true
onBeforeUnmount(() => { active = false })

async function join() {
    if (busy.value) return
    const id = pid.value
    if (!/^[1-9]\d*$/.test(fields.project) || id > 2147483647 || !fields.code.trim()) return
    busy.value = true
    error.value = ''
    try {
        await acceptInvite(id, fields.code.trim())
        if (!active) return
        open.value = false
        await router.push(localePath('/project/' + id))
    } catch (reason) {
        error.value = failureKey(reason)
    } finally {
        busy.value = false
    }
}
</script>

<template>
    <UModal v-model:open="open" :title="t('team.join')" :close="!busy" :dismissible="!busy">
        <UButton variant="ghost" icon="i-lucide-mail" :label="t('team.join')" />
        <template #body>
            <UForm :state="fields" class="space-y-4" @submit="join">
                <UFormField name="project" :label="t('team.project')">
                    <UInput v-model="fields.project" class="w-full" inputmode="numeric" pattern="[1-9][0-9]*" required />
                </UFormField>
                <UFormField name="code" :label="t('recovery.code')">
                    <UInput v-model="fields.code" class="w-full" autocomplete="one-time-code" inputmode="numeric" required />
                </UFormField>
                <p v-if="error" role="alert">{{ t(error) }}</p>
                <UButton type="submit" :loading="busy" :disabled="!fields.code.trim() || !(pid > 0 && pid <= 2147483647)">{{ t('team.accept') }}</UButton>
            </UForm>
        </template>
    </UModal>
</template>
