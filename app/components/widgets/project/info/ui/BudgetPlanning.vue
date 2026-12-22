<script setup lang="ts">
import CategoryLimits from './CategoryLimits.vue'
import Schedules from './Schedules.vue'

defineProps<{ pid: number, schedules?: boolean }>()
const { t } = useI18n()
const project = useProjectStore()
const route = useRoute()
const locked = ref(false)
const denied = ref(false)
const canCreate = computed(() => project.canEdit && !denied.value)
const canUpdate = computed(() => project.canEdit && !denied.value)
onBeforeRouteLeave(() => !locked.value)
onBeforeRouteUpdate(() => !locked.value)
</script>

<template>
    <div v-if="project.id === pid" class="space-y-4 wrap-anywhere">
        <p v-if="denied" role="alert">{{ t('errors.forbidden') }}</p>
        <Schedules v-if="schedules" :pid="pid" :manage="canCreate && canUpdate"
            @lock="locked = $event" @denied="denied = true" />
        <template v-else>
            <div class="flex flex-wrap items-center justify-between gap-2">
                <h2 class="SectionTitle">{{ t('plan.limits') }}</h2>
                <UButton variant="link" icon="i-lucide-calendar-days" :to="{ path: '/project/' + pid + '/settings/schedules', query: { from: 'budgets', cashboxId: route.query.cashboxId } }">
                    {{ t('workspace.schedules') }}
                </UButton>
            </div>
            <CategoryLimits :pid="pid" :can-create="canCreate" :can-update="canUpdate"
                @lock="locked = $event" @denied="denied = true" />
        </template>
    </div>
</template>
