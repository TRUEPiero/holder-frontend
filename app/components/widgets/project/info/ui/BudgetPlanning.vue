<script setup lang="ts">
import CategoryLimits from './CategoryLimits.vue'
import Schedules from './Schedules.vue'

defineProps<{ pid: number }>()
const { t } = useI18n()
const project = useProjectStore()
const open = ref(false)
const locked = ref(false)
const denied = ref(false)
const tab = ref('limits')
const canCreate = computed(() => project.canEdit && !denied.value)
const canUpdate = computed(() => project.canEdit && !denied.value)
watch(() => project.role, () => {
    open.value = false
    denied.value = false
})
watch(open, () => {
    tab.value = 'limits'
    locked.value = false
})
</script>

<template>
    <UModal v-model:open="open" :title="t('plan.title')" :dismissible="!locked" :close="!locked">
        <UButton icon="i-lucide-calendar-days" variant="ghost">{{ t('plan.title') }}</UButton>
        <template #body>
            <div v-if="open && project.id === pid" class="space-y-4 wrap-anywhere">
                <div class="flex flex-wrap gap-1">
                    <UButton v-for="name in ['limits', 'schedules']" :key="name" :disabled="locked"
                        :aria-pressed="tab === name" :variant="tab === name ? 'soft' : 'ghost'" @click="tab = name">
                        {{ t('plan.' + name) }}
                    </UButton>
                </div>
                <p v-if="denied" role="alert">{{ t('errors.forbidden') }}</p>
                <CategoryLimits v-if="tab === 'limits'" :pid="pid" :can-create="canCreate" :can-update="canUpdate"
                    @lock="locked = $event" @denied="denied = true" />
                <Schedules v-else :pid="pid" :manage="canCreate && canUpdate"
                    @lock="locked = $event" @denied="denied = true" />
            </div>
        </template>
    </UModal>
</template>
