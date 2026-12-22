<script setup lang="ts">
import type { AlertTarget } from '~/components/entities/budget'
import { useProjectStore } from '~/stores/project'
import { useUserStore } from '~/stores/user'
import ProjectSubscription from './ProjectSubscription.vue'
import AlertPicker from './AlertPicker.vue'
import SubscriptionForm from './SubscriptionForm.vue'

const props = defineProps<{ pid: number, inline?: boolean, cid?: number, kind?: AlertTarget['kind'], id?: number }>()
const project = useProjectStore()
const user = useUserStore()
const { t } = useI18n()
const route = useRoute()
const destination = computed(() => ({
    path: '/project/' + props.pid + '/settings/notifications',
    query: {
        from: props.kind === 'schedule' ? 'schedules' : 'budgets',
        cashboxId: props.cid ?? route.query.cashboxId,
        kind: props.kind ?? 'cashbox',
        target: props.id ?? props.cid
    }
}))
const sections = ['budgetAlerts', 'daily', 'posted'] as const
const section = ref<typeof sections[number]>('budgetAlerts')
const locked = ref(false)
const scope = computed(() => [user.user?.id, project.generation, project.role, project.id,
    props.pid, props.cid, props.kind, props.id].join(':'))
watch(scope, () => {
    section.value = 'budgetAlerts'
    locked.value = false
}, { flush: 'sync' })
</script>

<template>
    <UButton v-if="!inline" :to="destination" icon="i-lucide-bell" variant="link">{{ t('alerts.button') }}</UButton>
    <div v-else-if="user.user && project.id === pid && project.role" :key="scope">
        <UButton v-if="cid || kind" variant="link" :to="'/project/' + pid + '/settings/notifications'">
            {{ t('alerts.title') }}
        </UButton>
        <div v-if="!cid && !kind" class="mb-4 flex flex-wrap gap-1">
            <UButton v-for="name in sections" :key="name" :disabled="locked" :aria-pressed="section === name"
                :variant="section === name ? 'soft' : 'ghost'" @click="section = name">{{ t(name) }}</UButton>
        </div>
        <ProjectSubscription v-if="!cid && !kind && section !== 'budgetAlerts'" :key="section"
            :pid="pid" :channel="section" @lock="locked = $event" />
        <SubscriptionForm v-else-if="kind && id" :target="{ pid, kind, id }" @lock="locked = $event" />
        <AlertPicker v-else :pid="pid" :cid="cid" @lock="locked = $event" />
    </div>
    <p v-else role="alert">{{ t('errors.forbidden') }}</p>
</template>
