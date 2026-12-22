<script setup lang="ts">
import { personalAlerts, validMorning, type AlertSettings, type Channel } from '~/components/entities/project'
import { ApiFailure } from '~/composables/api'
import { failureKey } from '~/composables/request'

const props = defineProps<{ pid: number, channel: Channel }>()
const emit = defineEmits<{ lock: [state: boolean] }>()
const { t } = useI18n()
const current = ref<AlertSettings>()
const time = ref('')
const zone = ref('')
const busy = ref(false)
const message = ref('')
let disposed = false
onScopeDispose(() => { disposed = true })
const valid = computed(() => props.channel === 'posted' || validMorning(time.value, zone.value))
const zones = computed(() => Array.from(new Set([zone.value, 'UTC', ...Intl.supportedValuesOf('timeZone')])).filter(Boolean))

async function sync(change?: AlertSettings) {
    if (busy.value || disposed) return
    busy.value = true
    message.value = ''
    if (change) emit('lock', true)
    try {
        const result = await personalAlerts(props.pid, props.channel, change)
        if (disposed) return
        current.value = result
        time.value = result.localTime || '08:00'
        zone.value = result.zone || Intl.DateTimeFormat().resolvedOptions().timeZone
        if (change) message.value = 'alerts.saved'
    } catch (error) {
        if (disposed) return
        current.value = undefined
        if (error instanceof ApiFailure && error.status === 409) {
            if (change) {
                busy.value = false
                await sync()
            }
            if (current.value) message.value = 'alertsReloaded'
            else if (!message.value) message.value = 'alerts.conflict'
        } else {
            message.value = change && (!(error instanceof ApiFailure) || !error.status || error.status >= 500)
                ? 'alerts.unknown' : failureKey(error)
        }
    } finally {
        busy.value = false
        if (!disposed && change) emit('lock', false)
    }
}

function save(enabled: boolean) {
    if (!current.value || enabled && (!current.value.telegramLinked || !valid.value)) return
    void sync({ ...current.value, enabled, localTime: time.value, zone: zone.value })
}
onMounted(() => sync())
</script>

<template>
    <div class="space-y-4">
        <UProgress v-if="busy" />
        <p v-if="message" role="status" :class="message === 'alerts.saved' ? 'text-success' : 'text-warning'">{{ t(message) }}</p>
        <UButton v-if="!current && !busy" variant="soft" @click="sync()">{{ t('summary.refresh') }}</UButton>
        <template v-if="current">
            <UBadge variant="soft">{{ t(current.enabled ? 'alerts.on' : 'alerts.off') }}</UBadge>
            <p class="text-sm text-muted">{{ t(channel === 'daily' ? 'morningHint' : 'postedHint') }}</p>
            <p v-if="!current.telegramLinked" class="text-sm">
                {{ t('alerts.unlinked') }}
                <NuxtLink class="text-primary underline" to="/user/settings">{{ t('alerts.profile') }}</NuxtLink>
            </p>
            <template v-if="channel === 'daily'">
                <UFormField :label="t('morningTime')" :error="valid ? undefined : t('morningInvalid')">
                    <UInput v-model="time" placeholder="08:00" maxlength="5" :disabled="busy || !current.telegramLinked" />
                </UFormField>
                <UFormField :label="t('morningZone')">
                    <USelectMenu v-model="zone" :items="zones" class="w-full" :disabled="busy || !current.telegramLinked" />
                </UFormField>
            </template>
            <div class="flex flex-wrap gap-2">
                <UButton v-if="current.enabled" :disabled="busy" color="neutral" variant="soft" @click="save(false)">{{ t('plan.disable') }}</UButton>
                <UButton v-if="current.telegramLinked && (!current.enabled || channel === 'daily')"
                    :disabled="busy || !valid || current.enabled && current.localTime === time && current.zone === zone" @click="save(true)">
                    {{ t(current.enabled ? 'catalog.save' : 'plan.enable') }}
                </UButton>
            </div>
        </template>
    </div>
</template>
