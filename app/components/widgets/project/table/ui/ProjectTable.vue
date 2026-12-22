<template>
    <p v-if="failure" role="alert">{{ $t(failureKey(failure)) }} <UButton variant="outline" @click="getTableData">{{ $t('summary.retry') }}</UButton></p>
    <div class="ProjectTable">
        <div class="ProjectTable__main">
            
            <div class="ActionBlock">
                <h1>{{ t('look.projects') }}</h1>
                <div v-if="loaded && !firstProject && !failure" class="flex flex-wrap gap-2">
                    <JoinProject />
                    <CreateProject @created="getTableData" />
                </div>
            </div>

            <div v-if="firstProject" class="rounded-2xl bg-default p-6 text-center sm:py-12">
                <UIcon name="i-lucide-folder-plus" class="size-8 text-primary" />
                <h2 class="mt-3 text-lg font-semibold">{{ t('guide.firstProject') }}</h2>
                <p class="mx-auto mt-1 max-w-md text-sm text-muted">{{ t('guide.projectHint') }}</p>
                <div class="mt-5 flex flex-wrap items-center justify-center gap-2">
                    <CreateProject @created="openFirstProject" />
                    <JoinProject />
                </div>
            </div>
            <UProgress v-else-if="!loaded && !failure" />
            <div v-else-if="!failure" class="ProjectTable__base">
                <UTable sticky :key="currentPage" :loading="loading"
                    :data="data" 
                    :columns="columns" 
                    :empty="t('guide.emptyPage')"
                    class="ProjectTable__root"
                >
                    <template #title-cell="{ row }">
                        <NuxtLink class="ProjectLink" :to="localePath('/project/' + row.original.id)">
                            <span class="ProjectIcon"><UIcon name="i-lucide-folder" /></span>
                            <span class="ProjectTitle">{{ row.original.title }}</span>
                            <span class="ProjectNumber">#{{ row.original.id }}</span>
                        </NuxtLink>
                    </template>
                    <template #balance-cell="{ row }">
                        <span class="ProjectAmount" :class="balanceTone(row.original.balance)">
                            {{ formatCurrency(row.original.balance, locale) }}
                        </span>
                    </template>
                </UTable>
            </div>
            <div v-if="loaded && !failure && pagination.totalPages > 1" class="ProjectTable__pagination">
                <span v-if="pagination.totalItems" class="ProjectRange">
                    {{ (pagination.currentPage - 1) * limit + 1 }}–{{ (pagination.currentPage - 1) * limit + data.length }}
                    / {{ pagination.totalItems }}
                </span>
                <UPagination
                    v-model:page="currentPage"
                    variant="ghost"
                    active-variant="soft"
                    :items-per-page="limit"
                    :sibling-count="1"
                    :ui="{ list: 'flex-wrap justify-center', first: edgeClass, last: edgeClass }"
                    :total="pagination.totalPages * limit"
                    @update:page="getTableData"
                />
            </div>
        </div>
        <UModal v-model:open="settingModal.isOpen.value" :title="t('look.settings')">
            <template #close>
                <UButton type="button" color="neutral" variant="ghost" :aria-label="t('settings.close')">
                    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                        stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
                </UButton>
            </template>
            <template #body>
                <ProjectSettings embedded v-if="projectId" :project-id="projectId" @close="settingModal.closeModal()" />
            </template>
        </UModal>
    </div>

    <DeleteProject
        :title="selected?.title"
        v-model="deleteModal.isOpen.value" 
        :project-id="selected?.id" 
        @close="deleteModal.closeModal"
        @delete="deleteHandler"
    />
    <UpdateProject 
        v-model="editModal.isOpen.value" 
        :project="selected"
        @close="editModal.closeModal"
        @edit="editHandler"
    />
</template>

<script setup lang="ts">
import Button from '~/components/shared/ui/button/index.vue'
import { CreateProject } from '~/components/features/project-create'
import { JoinProject } from '~/components/features/membership'
import { DeleteProject } from '~/components/features/project-delete'
import { UpdateProject } from '~/components/features/project-update'
import ProjectSettings from '../../setting-groups/ui/ProjectSettingGroups.vue';

import { getProjects, type Project } from '~/components/entities/project'
import { projectRole } from '~/components/entities/membership'

import type { DropdownMenuItem, TableColumn, TableRow } from '@nuxt/ui';

import { useModal } from '~/components/shared/lib/modal';
import { usePagination } from '../lib/pagination';

const { t, locale } = useI18n();
const localePath = useLocalePath()
const editModal = useModal();
const deleteModal = useModal();
const settingModal = useModal();
const { currentPage, limit, pagination } = usePagination();
const edgeClass = computed(() => pagination.value.totalPages > 4 ? 'hidden sm:inline-flex' : 'hidden')

const projectId = ref<number>();
const user = useUserStore()
const editableId = ref<number>()
let menuRevision = 0

async function checkMenu(project: Project, open: boolean) {
    const revision = ++menuRevision
    editableId.value = undefined
    const userId = user.user?.id
    if (!open || !userId || project.ownerId === userId) return
    try {
        const role = await projectRole(project.id, project.ownerId, userId)
        if (revision === menuRevision && role === 'editor') editableId.value = project.id
    } catch {
        // Keep only read-only settings if membership could not be verified.
    }
}

const UDropdownMenu = resolveComponent('UDropdownMenu');

const columns = computed<TableColumn<Project>[]>(() => [
    {
        accessorKey: 'title',
        header: t('project.table.field.title'),
    },
    {
        accessorKey: 'balance',
        header: t('project.table.field.balance'),
    },
    {
        accessorKey: 'actions',
        header: '',
        cell({row}) {
            return h(
                UDropdownMenu,
                {
                    items: getRowItems(row),
                    'onUpdate:open': (open: boolean) => checkMenu(row.original, open),
                    content: { align: 'end', sideOffset: 6 },
                    ui: {
                        content: 'min-w-44 rounded-[var(--inner-radius)]',
                        item: 'items-center gap-3 px-3 py-2',
                        itemLeadingIcon: 'size-5'
                    }
                },
                () => h(
                    Button,
                    {
                        icon: 'i-lucide-ellipsis',
                        'aria-label': t('project.actions') + ' · ' + row.original.title + ' #' + row.original.id,
                        color: 'neutral',
                        variant: 'ghost',
                    }
                )
            )
        },
    }
]);

const { loading, run, failure } = useRequest();
const data = ref<Project[]>([]);
const selected = ref<Project>();
const loaded = ref(false)
const firstProject = computed(() => loaded.value && !failure.value && !loading.value &&
    pagination.value.currentPage === 1 && pagination.value.totalItems === 0 && !data.value.length)

function openFirstProject(id: number) {
    return navigateTo(localePath('/project/' + id))
}

function balanceTone(balance: string) {
    if (/^-?0+(\.0+)?$/.test(balance)) return 'zero'
    return String(balance).startsWith('-') ? 'negative' : ''
}

const getRowItems = (row: TableRow<Project>): DropdownMenuItem[] => {
    const owner = !!user.user && row.original.ownerId === user.user.id
    const items: DropdownMenuItem[] = [
        {
            label: t('project.table.actions.settings'), icon: 'i-lucide-settings',
            onSelect() {
                settingModal.openModal()
                projectId.value = row.original.id
            }
        }
    ]
    if (owner || editableId.value === row.original.id) items.push({
            label: t('project.table.actions.edit'), icon: 'i-lucide-pencil',
            onSelect() {
                selected.value = row.original;
                editModal.openModal();
            }
        })
    if (owner) items.push({
            label: t('project.table.actions.delete'),
            color: 'error', icon: 'i-lucide-trash-2',
            onSelect() {
                selected.value = row.original;
                deleteModal.openModal();
            }
        })
    return items
}

async function getTableData(): Promise<void> {

    const userId = user.user?.id
    const page = currentPage.value ?? 1
    const result = await run(() => getProjects(page, limit))
    if (!result || userId !== user.user?.id) return

    const { items, pagination: meta } = result.data
    if (!items.length && page > 1 && page > meta.totalPages) {
        currentPage.value = Math.max(1, meta.totalPages)
        await getTableData()
        return
    }
    data.value = items
    pagination.value = meta
    loaded.value = true

}

const deleteHandler = async () => {

    deleteModal.closeModal();

    await getTableData();

}
const editHandler = async () => {

    editModal.closeModal();

    await getTableData();

}

onMounted(async () => {
    await getTableData();
})
</script>

<style src="~/assets/css/components/widgets/project/table.scss"></style>
