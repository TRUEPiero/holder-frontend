<script setup lang="ts">
import { computed, onScopeDispose, ref, shallowRef, watch } from 'vue'
import { ApiFailure } from '~/composables/api'
import { failureKey } from '~/composables/request'
import { downloadHistory, exportHistory, type ExportFilter } from '../lib/csv'

const props = defineProps<{
    pid: number
    cid: number
    filter: ExportFilter
    tagLabel?: string
    disabled: boolean
}>()
const { t, locale } = useI18n()
const project = useProjectStore()
const user = useUserStore()
const boxes = useCashboxStore()
const open = ref(false)
const count = ref(0)
const error = ref('')
const running = shallowRef<AbortController>()
const active = computed(() => project.id === props.pid && boxes.activeId === props.cid && !!user.user)
const period = computed(() => {
    const { start, end } = props.filter
    if (!start || !end) return t('activity.anytime')
    const date = new Intl.DateTimeFormat(locale.value, { dateStyle: 'medium' })
    return date.formatRange(start.getTime(), end.getTime())
})

function cancel() {
    running.value?.abort()
    running.value = undefined
    count.value = 0
    error.value = ''
}

watch([active, () => project.generation, () => user.user?.id, () => props.filter,
    () => props.pid, () => props.cid, () => project.role, () => props.disabled], () => {
    open.value = false
    cancel()
}, { flush: 'sync' })
watch(open, visible => { if (!visible) cancel() }, { flush: 'sync' })
onScopeDispose(cancel)

async function start() {
    if (running.value || !open.value || !active.value || props.disabled) return
    const controller = new AbortController()
    running.value = controller
    error.value = ''
    count.value = 0
    try {
        const file = await exportHistory(props.pid, props.cid, props.filter, controller.signal,
            total => { count.value = total })
        if (controller.signal.aborted || !active.value) return
        downloadHistory(file, props.pid, props.cid)
        open.value = false
    } catch (reason) {
        if (controller.signal.aborted) return
        const key = failureKey(reason)
        error.value = reason instanceof ApiFailure && reason.code === 'INVALID_HISTORY_CURSOR'
            ? 'csv.cursor' : key === 'errors.network' ? 'csv.network' : key
    } finally {
        if (running.value === controller) running.value = undefined
    }
}
</script>

<template>
    <UModal v-model:open="open" :title="t('csv.title')">
        <UButton icon="i-lucide-download" variant="ghost" color="neutral" :disabled="disabled || !active"
            :aria-label="t('csv.title')" :title="t('csv.title')">CSV</UButton>
        <template #body>
            <div class="space-y-4 wrap-anywhere">
                <div>
                    <strong>{{ boxes.active?.title }}</strong>
                    <p class="text-sm text-muted">{{ period }} · {{ tagLabel || t('activity.tags') }}</p>
                </div>
                <p class="text-sm">{{ t('csv.scope') }}</p>
                <div v-if="running" role="status" class="space-y-2">
                    <UProgress />
                    <p>{{ t('csv.progress', { count }) }}</p>
                </div>
                <p v-else-if="error" role="alert" class="text-error">{{ t(error) }}</p>
                <div class="flex flex-wrap justify-end gap-2">
                    <UButton color="neutral" variant="ghost" @click="open = false">{{ t('look.cancel') }}</UButton>
                    <UButton v-if="!running && !['errors.forbidden', 'errors.missing', 'errors.session'].includes(error)"
                        icon="i-lucide-download" @click="start">{{ t(error ? 'summary.retry' : 'csv.download') }}</UButton>
                </div>
            </div>
        </template>
    </UModal>
</template>
