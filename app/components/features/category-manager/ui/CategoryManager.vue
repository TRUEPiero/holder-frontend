<script setup lang="ts">
import { changeCategory, type Category, type CategoryChange } from '~/components/entities/transaction'
import { ApiFailure } from '~/composables/api'

const project = useProjectStore()
const generation = project.generation
const { t } = useI18n()
const open = ref(false)
const busy = ref(false)
const denied = ref(false)
const message = ref('')
const mode = ref<'list' | 'create' | 'rename' | 'archive'>('list')
const selected = ref<Category>()
const title = ref('')
const parent = ref(0)
const editable = computed(() => project.canEdit && !denied.value)
const parents = computed(() => [
    { label: t('catalog.root'), value: 0 },
    ...project.categoryTree.map(row => ({ label: row.title, value: row.id }))
])
const rows = computed(() => project.categoryTree.flatMap(root => [
    { category: root, canArchive: !root.children.length },
    ...root.children.map(category => ({ category, canArchive: true }))
]))

function show(view: typeof mode.value, row?: Category) {
    selected.value = row
    title.value = row?.title ?? ''
    parent.value = 0
    message.value = ''
    mode.value = view
}

watch(open, visible => {
    show('list')
    if (visible) void project.loadCategories()
})
watch(editable, allowed => {
    if (!allowed && mode.value !== 'list') show('list')
})

async function save() {
    const pid = project.id
    if (!pid || !editable.value || busy.value || generation !== project.generation) return
    const name = title.value.trim()
    const row = selected.value
    let change: CategoryChange
    if (mode.value === 'archive' && row) change = { id: row.id, archived: true }
    else if (mode.value === 'rename' && row && name) change = { id: row.id, title: name }
    else if (mode.value === 'create' && name) change = { title: name, parentId: parent.value || null }
    else return

    busy.value = true
    try {
        await changeCategory(pid, change)
        show('list')
    } catch (error) {
        const status = error instanceof ApiFailure ? error.status : 0
        if (status === 422 || status === 400) {
            message.value = failureKey(error)
            return
        }
        show('list')
        if (status === 403) denied.value = true
        message.value = !status || status >= 500 ? 'catalog.verify' : failureKey(error)
    } finally {
        busy.value = false
    }
    if (generation === project.generation) await project.loadCategories()
}
</script>

<template>
    <UModal v-model:open="open" :title="t('catalog.title')" :close="!busy" :dismissible="!busy">
        <UButton icon="i-lucide-folder" variant="ghost" :label="t('catalog.title')" />
        <template #body>
            <div class="space-y-3">
                <p v-if="message" role="alert" class="text-sm text-error">{{ t(message) }}</p>
                <UProgress v-if="project.categoryLoading" />
                <div v-else-if="project.categoryError !== null" role="alert">
                    {{ t(failureKey(new ApiFailure(project.categoryError))) }}
                    <UButton variant="link" @click="project.loadCategories()">{{ t('summary.retry') }}</UButton>
                </div>
                <UForm v-else-if="editable && mode !== 'list'" :state="{ title, parent }" class="space-y-4" @submit="save">
                    <p v-if="mode === 'archive'" class="wrap-anywhere">{{ t('catalog.confirm', { name: selected?.title }) }}</p>
                    <template v-else>
                        <UFormField :label="t('catalog.name')" required>
                            <UInput v-model="title" class="w-full" autofocus maxlength="80" :disabled="busy" />
                        </UFormField>
                        <UFormField v-if="mode === 'create' && parents.length > 1" :label="t('catalog.parent')">
                            <USelect v-model="parent" class="w-full" :items="parents" :disabled="busy" />
                        </UFormField>
                    </template>
                    <div class="flex justify-end gap-2">
                        <UButton color="neutral" variant="ghost" :disabled="busy" @click="show('list')">{{ t('look.cancel') }}</UButton>
                        <UButton type="submit" :loading="busy" :disabled="!title.trim()" :color="mode === 'archive' ? 'error' : 'primary'">
                            {{ t(mode === 'archive' ? 'catalog.archive' : 'catalog.save') }}
                        </UButton>
                    </div>
                </UForm>
                <template v-else>
                    <UButton v-if="editable" variant="soft" icon="i-lucide-plus" @click="show('create')">{{ t('catalog.add') }}</UButton>
                    <p v-if="!rows.length" class="text-muted">{{ t('catalog.empty') }}</p>
                    <ul class="divide-y divide-default">
                        <li v-for="{ category, canArchive } in rows" :key="category.id" class="flex items-center gap-1 py-2">
                            <UIcon v-if="category.parentId" name="i-lucide-corner-down-right" class="ms-3 shrink-0 text-muted" />
                            <span class="grow wrap-anywhere" :class="{ 'font-semibold': !category.parentId }">{{ category.title }}</span>
                            <template v-if="editable">
                                <UButton icon="i-lucide-pencil" variant="ghost" :aria-label="t('catalog.rename') + ' ' + category.title"
                                    @click="show('rename', category)" />
                                <UButton v-if="canArchive" icon="i-lucide-archive" variant="ghost" color="neutral"
                                    :aria-label="t('catalog.archive') + ' ' + category.title" @click="show('archive', category)" />
                            </template>
                        </li>
                    </ul>
                </template>
            </div>
        </template>
    </UModal>
</template>
