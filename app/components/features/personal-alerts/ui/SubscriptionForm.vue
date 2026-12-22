<script setup lang="ts">
import type { AlertTarget } from '~/components/entities/budget'
import { parseThresholds, useSubscription } from '../model/subscription'

const props = defineProps<{ target: AlertTarget }>()
const emit = defineEmits<{ lock: [state: boolean] }>()
const { t } = useI18n()
const { current, linked, busy, error, draft, saved, load, save } = useSubscription(props.target)
const schedule = props.target.kind === 'schedule'
const valid = computed(() => schedule || !!parseThresholds(draft.value))
watch(busy, value => emit('lock', value), { flush: 'sync' })
onMounted(load)
</script>

<template>
    <div class="space-y-4 text-sm">
        <UProgress v-if="busy && !current" />
        <div v-else-if="error" role="alert" class="space-y-2">
            <p class="text-error">{{ t(error) }}</p>
            <UButton v-if="error !== 'errors.forbidden'" variant="soft" @click="load">{{ t('summary.refresh') }}</UButton>
        </div>
        <template v-else-if="current">
            <div class="flex flex-wrap items-center justify-between gap-2">
                <strong>{{ t(schedule ? 'alerts.renew' : 'alerts.levels') }}</strong>
                <UBadge :color="current.enabled ? 'success' : 'neutral'" variant="soft">
                    {{ t(current.enabled ? 'alerts.on' : 'alerts.off') }}
                </UBadge>
            </div>
            <p v-if="schedule" class="text-muted">{{ t('alerts.explain') }}</p>
            <p v-if="!linked">
                {{ t('alerts.unlinked') }}
                <NuxtLink to="/user/settings" class="text-primary underline">{{ t('alerts.profile') }}</NuxtLink>
            </p>
            <UFormField v-if="!schedule" :label="t('alerts.percent')" :help="t('alerts.help')" :error="valid ? undefined : t('alerts.invalid')">
                <UInput v-model="draft" class="w-full" :disabled="!linked || busy" @update:model-value="saved = false" />
            </UFormField>
            <p v-if="saved" role="status" class="text-success">{{ t('alerts.saved') }}</p>
            <div class="flex flex-wrap justify-end gap-2">
                <UButton v-if="current.enabled" variant="soft" color="neutral" :disabled="busy" @click="save(false)">{{ t('plan.disable') }}</UButton>
                <UButton v-if="linked && (!schedule || !current.enabled)" :disabled="!valid || busy" @click="save(true)">
                    {{ t(current.enabled ? 'catalog.save' : 'plan.enable') }}
                </UButton>
            </div>
        </template>
    </div>
</template>
