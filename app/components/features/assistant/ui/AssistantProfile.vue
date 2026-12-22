<script setup lang="ts">
import { changed, erase, getPersonal, savePersonal, useAssistantRequest, type Personal } from '~/components/entities/assistant'

const { t } = useI18n()
const { run, write, busy, error } = useAssistantRequest()
const base = ref<Personal>()
const form = ref<Personal>()
const saved = ref(false)
const removing = ref(false)
const confirmed = ref(false)
const all = ref(false)
const project = ref('')
const accepted = ref(false)
const validTime = (time: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(time)
const valid = computed(() => {
    const value = form.value
    return value && Number.isInteger(value.dailyLimit) && value.dailyLimit >= 0 && value.dailyLimit <= 10
        && validTime(value.quietStart) && validTime(value.quietEnd)
        && (!value.quietEnabled || value.quietStart !== value.quietEnd)
})
const zones = computed(() => [...new Set([base.value?.zone ?? 'UTC', 'UTC', ...Intl.supportedValuesOf('timeZone')])])
function set(value?: Personal) {
    base.value = value
    form.value = value && { ...value }
}
async function load() {
    saved.value = false
    set(await run(getPersonal))
}
async function save() {
    if (!base.value || !form.value || !valid.value) return
    const patch = changed(base.value, form.value)
    const result = await write(patch, key => savePersonal(patch, key))
    if (result) {
        set(result)
        saved.value = true
    }
}
async function remove() {
    const pid = parseProjectId(project.value)
    if (!confirmed.value || !base.value || (!all.value && !pid)) return
    const revision = base.value.revision
    const target = all.value ? undefined : pid ?? undefined
    if (await write({ target, revision }, key => erase(revision, target, key))) {
        accepted.value = true
        removing.value = false
        set()
    }
}
watch([all, project, removing], () => { confirmed.value = false })
watch(form, () => { saved.value = false }, { deep: true, flush: 'sync' })
onMounted(load)
</script>

<template>
    <section class="mx-auto my-6 max-w-xl space-y-4 rounded-2xl bg-default p-5">
        <h2 class="text-lg font-semibold">{{ t('ai.profile') }}</h2>
        <p v-if="accepted" role="status">{{ t('ai.erased') }}</p>
        <p v-if="error" role="alert">{{ t(error) }} <UButton variant="link" @click="load">{{ t('ai.retry') }}</UButton></p>
        <UProgress v-if="busy" />
        <fieldset v-if="form" :disabled="busy" class="space-y-4">
            <p class="text-muted">{{ t('ai.personal') }}</p>
            <UFormField :label="t('ai.zone')"><USelectMenu v-model="form.zone" :items="zones" class="w-full" /></UFormField>
            <UFormField :label="t('ai.language')"><USelect v-model="form.locale" :items="['ru','en']" /></UFormField>
            <UFormField :label="t('ai.limit')"><UInputNumber v-model="form.dailyLimit" :min="0" :max="10" /></UFormField>
            <p v-if="form.dailyLimit === 0" class="text-sm">{{ t('ai.silent') }}</p>
            <UCheckbox v-model="form.hideAmounts" :label="t('ai.hideAmounts')" />
            <UCheckbox v-model="form.quietEnabled" :label="t('ai.quiet')" />
            <div v-if="form.quietEnabled" class="grid grid-cols-2 gap-3">
                <UFormField :label="t('ai.from')"><UInput v-model="form.quietStart" class="w-full" maxlength="5" /></UFormField>
                <UFormField :label="t('ai.to')"><UInput v-model="form.quietEnd" class="w-full" maxlength="5" /></UFormField>
                <small v-if="form.quietEnd < form.quietStart" class="col-span-2">{{ t('ai.overnight') }}</small>
            </div>
            <p v-if="!valid" role="alert">{{ t('ai.invalid') }}</p>
            <UButton :disabled="!valid || busy || JSON.stringify(base) === JSON.stringify(form)" @click="save">{{ t('ai.saveButton') }}</UButton>
            <span v-if="saved" role="status" class="ms-2">{{ t('ai.saved') }}</span>
            <div><UButton color="error" variant="link" @click="removing = !removing">{{ t('ai.erase') }}</UButton></div>
            <div v-if="removing" class="space-y-3">
                <p>{{ t('ai.eraseHint') }}</p>
                <UCheckbox v-model="all" :label="t('ai.all')" />
                <UFormField v-if="!all" :label="t('ai.pid')"><UInput v-model="project" inputmode="numeric" /></UFormField>
                <UCheckbox v-model="confirmed" :label="t('ai.confirm')" />
                <UButton color="error" :disabled="busy || !confirmed || (!all && !parseProjectId(project))" @click="remove">{{ t('ai.erase') }}</UButton>
            </div>
        </fieldset>
    </section>
</template>
