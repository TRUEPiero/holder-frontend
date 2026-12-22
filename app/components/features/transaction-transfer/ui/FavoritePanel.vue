<script setup lang="ts">
import {
    createFavorite, deleteFavorite, getTags, listFavorites, readFavorite, updateFavorite,
    type Favorite, type FavoriteFields, type TransferIntent
} from '~/components/entities/transaction'
import { ApiFailure } from '~/composables/api'
import { failureKey } from '~/composables/request'
import { formatCurrency } from '~/utils/formatCurrency'
import { normalizeAmount } from '../lib/transfer'

const props = defineProps<{ pid: number, cid: number, conflict: number }>()
const emit = defineEmits<{ review: [intent: TransferIntent], writing: [value: boolean] }>()
const project = useProjectStore()
const boxes = useCashboxStore()
const { t, locale } = useI18n()
const items = shallowRef<Favorite[]>([])
const cursor = ref<number | null>(null)
const tags = ref<{ label: string, value: number }[]>([])
const view = ref<'list' | 'detail' | 'edit' | 'delete'>('list')
const card = shallowRef<Favorite>()
const override = ref('')
const error = ref('')
const busy = ref(false)
const generation = project.generation
let alive = true
onScopeDispose(() => { alive = false })
const current = () => alive && project.generation === generation && project.id === props.pid && project.canEdit

const accounts = computed(() => boxes.cashboxes.map(row => ({ value: row.id, label: row.title })))
const categories = computed(() => [
    { value: 0, label: t('catalog.none') },
    ...project.categoryTree.flatMap(root => [
        { label: root.title, value: root.id },
        ...root.children.map(child => ({ label: root.title + ' / ' + child.title, value: child.id }))
    ])
])
const types = computed(() => (['income', 'expense'] as const).map(value => ({ value, label: t('activity.' + value) })))
const name = (id: number, options: { value: number, label: string }[]) =>
    options.find(item => item.value === id)?.label ?? '#' + id
const tagNames = (row: Favorite) => row.tagIds.map(id => name(id, tags.value)).join(', ')

function fields(row?: Favorite): FavoriteFields {
    return {
        title: row?.title ?? '', type: row?.type ?? 'expense', cashboxId: row?.cashboxId ?? props.cid,
        description: row?.description ?? '', categoryId: row?.categoryId ?? 0,
        tagIds: [...(row?.tagIds ?? [])], amount: row?.amount ?? ''
    }
}
const draft = ref(fields())
const valid = computed(() => draft.value.title.trim() && normalizeAmount(draft.value.amount) &&
    draft.value.tagIds.length <= 10 && accounts.value.some(item => item.value === draft.value.cashboxId) &&
    categories.value.some(item => item.value === draft.value.categoryId) &&
    draft.value.tagIds.every(id => tags.value.some(tag => tag.value === id)))
const available = computed(() => card.value?.available &&
    accounts.value.some(item => item.value === card.value?.cashboxId))

function conflict() {
    error.value = 'reuse.conflict'
    card.value = undefined
    view.value = 'list'
    items.value = []
}
watch(() => props.conflict, conflict)

async function run<T>(request: () => Promise<T>, done: (value: T) => void, writing = false) {
    if (!current() || busy.value) return
    busy.value = true
    if (writing) emit('writing', true)
    error.value = ''
    try {
        const value = await request()
        if (current()) done(value)
    } catch (reason) {
        if (!current()) return
        const status = reason instanceof ApiFailure ? reason.status : 0
        if (status === 403) project.role = null
        else if (status === 404 || status === 409) conflict()
        else error.value = writing && (!status || status >= 500) ? 'reuse.unknown' : failureKey(reason)
    } finally {
        busy.value = false
        if (writing && current()) emit('writing', false)
    }
}

function list(more = false) {
    if (busy.value || (more && !cursor.value)) return
    if (!more) {
        pendingCreate.value = undefined
        card.value = undefined
        items.value = []
        cursor.value = null
        view.value = 'list'
    }
    const after = cursor.value ?? undefined
    void run(() => Promise.all([listFavorites(props.pid, after), getTags(props.pid)]), ([page, choices]) => {
        if (page.nextAfterId !== null && page.nextAfterId <= (after ?? 0)) throw new ApiFailure(500)
        items.value = [...items.value, ...page.data]
        cursor.value = page.nextAfterId
        tags.value = choices.data.map(tag => ({ value: tag.id, label: tag.title }))
    })
}
function show(row: Favorite) {
    card.value = row
    override.value = row.amount
    view.value = 'detail'
}
function edit() {
    draft.value = fields(card.value)
    view.value = 'edit'
}
function save() {
    const row = card.value
    const amount = normalizeAmount(draft.value.amount)
    if (!valid.value || !amount || error.value) return
    const input = {
        ...draft.value, title: draft.value.title.trim(), amount, tagIds: [...draft.value.tagIds],
        categoryId: draft.value.categoryId || null, description: draft.value.description || null
    }
    if (row) {
        void run(() => updateFavorite(props.pid, row, input), show, true)
        return
    }
    const request = Object.freeze({ input, key: crypto.randomUUID() })
    pendingCreate.value = request
    void sendCreate(request)
}

type Creation = { input: FavoriteFields, key: string }
const pendingCreate = shallowRef<Creation>()
async function sendCreate(request: Creation) {
    await run(() => createFavorite(props.pid, request.input, request.key), show, true)
    if (error.value !== 'reuse.unknown') pendingCreate.value = undefined
}
function remove(row: Favorite) {
    void run(() => deleteFavorite(props.pid, row), () => {
        card.value = undefined
        view.value = 'list'
        void nextTick(() => list())
    }, true)
}
function preview() {
    const row = card.value
    const amount = normalizeAmount(override.value)
    if (!current() || busy.value || !row || !available.value || !amount || error.value) return
    emit('review', {
        projectId: props.pid, from: row.type === 'expense' ? row.cashboxId : 0,
        to: row.type === 'income' ? row.cashboxId : 0, description: row.description ?? '',
        categoryId: row.categoryId ?? undefined,
        categoryTitle: row.categoryId ? name(row.categoryId, categories.value) : undefined,
        tag: tagNames(row), amount, key: crypto.randomUUID(), started: Date.now(),
        favorite: Object.freeze({ id: row.id, version: row.version })
    })
}
const hasTemplates = computed(() => view.value === 'list' && !error.value && !busy.value && items.value.length > 0)

onMounted(() => list())
</script>

<template>
    <div class="wrap-anywhere" :class="hasTemplates ? 'FavoriteList flex flex-col gap-1' : 'space-y-4'">
        <UProgress v-if="busy" />
        <p v-if="error" role="alert" class="text-error">
            {{ t(error) }}
            <UButton v-if="pendingCreate" variant="soft" @click="sendCreate(pendingCreate)">{{ t('ledger.retry') }}</UButton>
            <UButton variant="link" @click="list()">{{ t('summary.refresh') }}</UButton>
        </p>
        <template v-else-if="view === 'list'">
            <div v-if="!busy && !items.length" class="flex flex-col items-center gap-3 py-3 text-center">
                <p class="text-sm text-muted">{{ t('reuse.empty') }}</p>
                <UButton size="sm" icon="i-lucide-plus" @click="edit">{{ t('reuse.new') }}</UButton>
            </div>
            <UButton v-for="row in items" :key="row.id" variant="ghost" color="neutral" :disabled="busy"
                class="w-full justify-between flex-wrap text-left my-0 py-2" @click="run(() => readFavorite(pid, row.id), show)">
                <span>{{ row.title }}<small class="block text-muted">{{ name(row.cashboxId, accounts) }} · {{ t('activity.' + row.type) }}</small></span>
                <span>{{ row.available ? formatCurrency(row.amount, locale) : t('reuse.unavailable') }}</span>
            </UButton>
            <UButton v-if="cursor" variant="link" :disabled="busy" @click="list(true)">{{ t('budget.more') }}</UButton>
            <UButton v-if="items.length" variant="ghost" icon="i-lucide-plus" class="w-full justify-start"
                :disabled="busy" @click="edit">{{ t('reuse.new') }}</UButton>
        </template>
        <UForm v-else-if="view === 'edit'" :state="draft" class="space-y-3" @submit="save">
            <UFormField :label="t('reuse.name')" required>
                <UInput v-model="draft.title" class="w-full" maxlength="80" :disabled="busy" />
            </UFormField>
            <div class="grid gap-3 sm:grid-cols-2">
                <UFormField :label="t('reuse.type')"><USelect v-model="draft.type" class="w-full" :items="types" :disabled="busy" /></UFormField>
                <UFormField :label="t('plan.cashbox')"><USelect v-model="draft.cashboxId" class="w-full" :items="accounts" :disabled="busy" /></UFormField>
            </div>
            <UFormField :label="t('transaction.transfer.form.amount')" required :error="draft.amount && !normalizeAmount(draft.amount) ? t('budget.invalid') : undefined">
                <UInput v-model="draft.amount" class="w-full" inputmode="decimal" :disabled="busy" />
            </UFormField>
            <UFormField :label="t('transaction.transfer.form.description')">
                <UInput :model-value="draft.description ?? ''" class="w-full" maxlength="500" :disabled="busy" @update:model-value="draft.description = String($event)" />
            </UFormField>
            <UFormField :label="t('catalog.label')">
                <USelect :model-value="draft.categoryId ?? 0" @update:model-value="draft.categoryId = $event" class="w-full" :items="categories" :disabled="busy || project.categoryLoading" />
            </UFormField>
            <UFormField :label="t('reuse.tags')" :error="draft.tagIds.length > 10 ? t('errors.input') : undefined">
                <p v-if="draft.tagIds.length" class="mb-1 text-muted">{{ draft.tagIds.map(id => name(id, tags)).join(', ') }}</p>
                <USelect v-model="draft.tagIds" multiple class="w-full" :items="tags" :disabled="busy || !tags.length" />
            </UFormField>
            <div class="flex flex-wrap justify-end gap-2 pt-2">
                <UButton variant="ghost" color="neutral" :disabled="busy" @click="card ? show(card) : list()">{{ t('look.cancel') }}</UButton>
                <UButton type="submit" :disabled="!valid || project.categoryLoading" :loading="busy">{{ t('catalog.save') }}</UButton>
            </div>
        </UForm>
        <template v-else-if="card">
            <h3 class="font-semibold">{{ card.title }}</h3>
            <template v-if="view === 'delete'">
                <p>{{ t('reuse.remove') }}</p>
                <div class="flex flex-wrap justify-end gap-2 pt-2">
                    <UButton variant="ghost" color="neutral" :disabled="busy" @click="show(card)">{{ t('look.cancel') }}</UButton>
                    <UButton color="error" :loading="busy" @click="remove(card)">{{ t('reuse.delete') }}</UButton>
                </div>
            </template>
            <template v-else>
                <div class="space-y-2 text-sm">
                    <p>{{ name(card.cashboxId, accounts) }} · {{ t('activity.' + card.type) }} · {{ formatCurrency(card.amount, locale) }}</p>
                    <p v-if="card.description">{{ card.description }}</p>
                    <p v-if="card.categoryId">{{ t('catalog.label') }} · {{ name(card.categoryId, categories) }}</p>
                    <p v-if="card.tagIds.length">{{ t('reuse.tags') }} · {{ tagNames(card) }}</p>
                    <div class="flex flex-wrap gap-x-3 gap-y-1">
                        <UButton size="sm" variant="link" class="px-0" icon="i-lucide-pencil"
                            :label="t('reuse.edit')" @click="edit" />
                        <UButton size="sm" variant="link" class="px-0" color="error" icon="i-lucide-trash-2"
                            :label="t('reuse.deleteTemplate')" @click="view = 'delete'" />
                    </div>
                </div>
                <UFormField v-if="available" :label="t('reuse.once')" :error="!normalizeAmount(override) ? t('budget.invalid') : undefined">
                    <UInput v-model="override" inputmode="decimal" class="w-full" />
                </UFormField>
                <p v-else role="status">{{ t('reuse.unavailable') }}</p>
                <div class="flex flex-wrap items-center justify-between gap-2 pt-2">
                    <UButton variant="ghost" color="neutral" icon="i-lucide-arrow-left" @click="list()">{{ t('team.back') }}</UButton>
                    <UButton v-if="available" :disabled="!normalizeAmount(override)" @click="preview">{{ t('reuse.review') }}</UButton>
                </div>
            </template>
        </template>
    </div>
</template>


<style>
body [role=dialog] > [data-slot=body]:has(> .FavoriteList) {
    padding-block: 4px 12px;
}
</style>
