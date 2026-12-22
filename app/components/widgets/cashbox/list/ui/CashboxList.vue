<template>
    <UCard class="CashboxList" variant="outline" :ui="{ body: 'CashboxList__body' }">
        <div class="flex flex-wrap items-center justify-between gap-2">
            <h2 class="SectionTitle">{{ t('look.accounts') }}</h2>
            <CreateCashbox v-if="ready && visible.length && project.canEdit"
                :project-id="projectId" @created="created" />
        </div>

        <div v-if="failure" role="alert" class="mt-4">
            {{ t(failureKey(failure)) }} <span v-if="ready">{{ t('ledger.stale') }}</span>
            <UButton variant="link" @click="getCashboxes">{{ t('summary.retry') }}</UButton>
        </div>
        <UProgress v-if="!ready && !failure" class="mt-4" />
        <div v-else-if="ready && !cashboxes.length" class="mt-5 space-y-3">
            <UIcon name="i-lucide-wallet" class="size-7 text-primary" />
            <p class="font-medium">{{ t(project.canEdit ? 'guide.firstAccount' : 'guide.noAccounts') }}</p>
            <p class="text-sm text-muted">{{ t(project.canEdit ? 'guide.accountHint' : 'guide.readOnly') }}</p>
            <CreateCashbox v-if="project.canEdit" :project-id="projectId" @created="created" />
        </div>
        <template v-else-if="ready">
            <div class="my-3 flex items-center gap-2">
                <UInput v-model="search" variant="none" class="min-w-0 flex-1" :ui="{ base: 'bg-[var(--field-surface)]' }" icon="i-lucide-search"
                    :aria-label="t('cashbox.list.search_placeholder')" :placeholder="t('cashbox.list.search_placeholder')" />
                <UDropdownMenu :items="sortItems" :content="{ align: 'end' }">
                    <UButton variant="ghost" class="size-[var(--field-height)] justify-center" color="neutral" icon="i-lucide-arrow-up-down"
                        :aria-label="t('guide.sort') + ' · ' + t('guide.' + order)" :title="t('guide.' + order)" />
                </UDropdownMenu>
            </div>
            <div class="CashboxesBlock">
                <div v-if="!visible.length" class="text-sm text-muted" role="status">
                    {{ t('guide.noMatches') }}
                    <UButton variant="link" @click="search = ''">{{ t('guide.clear') }}</UButton>
                </div>
                <CashboxItem v-for="box in visible" :key="box.id" :project-id="projectId"
                    :cashbox-id="box.id" :favorite="favorites.has(box.id)"
                    @favorite="toggle(box.id)" @selected="emit('selected')" />
            </div>
        </template>
    </UCard>
</template>

<script setup lang="ts">
import { failureKey } from '~/composables/request'
import { getByProject } from '~/components/entities/cashbox'
import { CreateCashbox } from '~/components/features/cashbox-create'
import { useAccountPreferences, type AccountOrder } from '~/stores/accountPreferences'
import CashboxItem from '../../item/ui/CashboxItem.vue'
import { visibleAccounts } from '../lib/accounts'

const emit = defineEmits<{ selected: [], ready: [] }>()
const props = defineProps<{ projectId: number }>()
const { t, locale } = useI18n()
const project = useProjectStore()
const user = useUserStore()
const cashboxStore = useCashboxStore()
const preferences = useAccountPreferences()
const { loading, run, failure } = useRequest()
const search = ref('')
const loaded = ref(false)
const cashboxes = computed(() => cashboxStore.cashboxes)
const ready = computed(() => loaded.value && project.id === props.projectId && !!user.user)

const settings = computed(() => user.user && preferences.projects[user.user.id + ':' + props.projectId])
const order = computed(() => settings.value?.order ?? 'nameAsc')
const favorites = computed(() => new Set(settings.value?.favorites))
const visible = computed(() => visibleAccounts(cashboxes.value, search.value, locale.value, order.value, favorites.value))
const orders: AccountOrder[] = ['nameAsc', 'nameDesc', 'balanceDesc', 'balanceAsc']
const sortItems = computed(() => orders.map(value => ({
    label: t('guide.' + value),
    icon: value === order.value ? 'i-lucide-check' : undefined,
    onSelect() {
        if (ready.value && settings.value) settings.value.order = value
    }
})))

function toggle(id: number) {
    if (ready.value && user.user) preferences.toggle(user.user.id, props.projectId, id)
}

function created() {
    search.value = ''
    void getCashboxes()
}

async function getCashboxes() {
    const generation = project.generation
    const pid = props.projectId
    const userId = user.user?.id
    const before = { ...cashboxStore.revisions }
    const result = await run(() => getByProject(pid))
    if (!userId || userId !== user.user?.id || generation !== project.generation ||
        project.id !== pid || props.projectId !== pid) return

    if (!result) {
        if (failure.value && [401, 403, 404].includes(failure.value.status)) {
            loaded.value = false
            cashboxStore.setCashboxes([])
        }
        return
    }
    cashboxStore.reconcileList(result.data, before)
    preferences.reconcile(userId, pid, result.data.map(box => box.id))
    loaded.value = true
    emit('ready')
}

watch(() => project.focusRevision, () => {
    if (!loading.value) void getCashboxes()
})
watch(() => cashboxStore.needReload, requested => {
    if (!requested) return
    cashboxStore.setNeedReload(false)
    void getCashboxes()
})
onMounted(() => {
    cashboxStore.setNeedReload(false)
    void getCashboxes()
})
</script>

<style src="~/assets/css/components/widgets/cashbox/list.scss"></style>
