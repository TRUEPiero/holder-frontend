<script setup lang="ts">
import { alertBudgets, budgetDate, listSources, useBudgetPages, type SourceKind } from '~/components/entities/budget'
import SubscriptionForm from './SubscriptionForm.vue'

const props = defineProps<{ pid: number, cid?: number }>()
const emit = defineEmits<{ lock: [state: boolean] }>()
const { t, locale } = useI18n()
const kind = ref<SourceKind>('cashbox')
const locked = ref(false)
const selected = ref<number>()
let disposed = false
onScopeDispose(() => { disposed = true })
const { rows, cursor, loading, load, error } = useBudgetPages(async after => {
    if (!props.cid) return alertBudgets(props.pid, kind.value, after)
    // The cashbox snapshot and history omit budget IDs. Sources expose both IDs.
    let position = after
    while (!disposed) {
        const page = await listSources(props.pid, 'cashbox', position)
        const data = page.data.filter(row => row.targetId === props.cid)
        if (page.nextAfterId === null || data.length) return { ...page, data }
        if (page.nextAfterId <= (position ?? 0)) throw new Error('Invalid budget cursor')
        position = page.nextAfterId
    }
    return { data: [], nextAfterId: null }
})
const current = computed(() => rows.value.find(row => row.id === selected.value))
watch(kind, () => load(), { immediate: true })
function lock(value: boolean) {
    locked.value = value
    emit('lock', value)
}
function back() {
    selected.value = undefined
    void load()
}
</script>

<template>
    <div class="space-y-3 wrap-anywhere">
        <template v-if="current">
            <UButton variant="ghost" icon="i-lucide-arrow-left" :disabled="locked" @click="back">{{ t('team.back') }}</UButton>
            <p class="font-medium">{{ current.title }} · {{ budgetDate(current.endDate, locale) }}</p>
            <SubscriptionForm :target="{ pid, kind, id: current.id }" @lock="lock" />
        </template>
        <template v-else>
            <div v-if="!cid" class="flex flex-wrap gap-1">
                <UButton v-for="name in (['cashbox','category'] as const)" :key="name" :aria-pressed="kind === name"
                    :variant="kind === name ? 'soft' : 'ghost'" @click="kind = name">{{ t('plan.' + name) }}</UButton>
            </div>
            <UProgress v-if="loading" />
            <p v-else-if="error" role="alert">{{ t(error) }} <UButton variant="link" @click="load()">{{ t('summary.retry') }}</UButton></p>
            <p v-else-if="!rows.length && !cursor" class="text-muted">{{ t('plan.noSources') }}</p>
            <UButton v-for="row in rows" :key="row.id" variant="ghost" color="neutral" trailing-icon="i-lucide-chevron-right"
                class="w-full justify-between text-left" @click="selected = row.id">
                <span>{{ row.title }} #{{ row.id }}
                    <small class="block text-muted">{{ t('summary.to') }} · {{ budgetDate(row.endDate, locale) }}</small>
                </span>
            </UButton>
            <UButton v-if="cursor" :disabled="loading" variant="link" @click="load(true)">{{ t('budget.more') }}</UButton>
        </template>
    </div>
</template>
