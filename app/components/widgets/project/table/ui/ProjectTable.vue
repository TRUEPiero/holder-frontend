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
                    :page="currentPage"
                    variant="ghost"
                    active-variant="soft"
                    :items-per-page="limit"
                    :sibling-count="1"
                    :ui="{ list: 'flex-wrap justify-center', first: edgeClass, last: edgeClass }"
                    :total="pagination.totalPages * limit"
                    @update:page="changePage"
                />
            </div>
        </div>
    </div>
</template>

<script setup lang="ts">
import Button from '~/components/shared/ui/button/index.vue'
import { CreateProject } from '~/components/features/project-create'
import { JoinProject } from '~/components/features/membership'

import { getProjects, type Project } from '~/components/entities/project'
import { projectRole } from '~/components/entities/membership'

import type { DropdownMenuItem, TableColumn, TableRow } from '@nuxt/ui';

import { usePagination } from '../lib/pagination';

const { t, locale } = useI18n();
const localePath = useLocalePath()
const route = useRoute()
const { currentPage, limit, pagination } = usePagination();
const edgeClass = computed(() => pagination.value.totalPages > 4 ? 'hidden sm:inline-flex' : 'hidden')

currentPage.value = parseProjectId(route.query.page) ?? 1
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
                        id: 'row-' + row.original.id,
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
    const destination = (action?: 'rename' | 'remove') => ({
        path: '/project/' + row.original.id + '/settings',
        query: { from: 'list', page: String(currentPage.value), action }
    })
    const items: DropdownMenuItem[] = [
        { label: t('project.table.actions.settings'), icon: 'i-lucide-settings', to: destination() }
    ]
    if (owner || editableId.value === row.original.id) items.push({
        label: t('project.table.actions.edit'), icon: 'i-lucide-pencil', to: destination('rename')
    })
    if (owner) items.push({
        label: t('project.table.actions.delete'), color: 'error', icon: 'i-lucide-trash-2', to: destination('remove')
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
        await changePage(Math.max(1, meta.totalPages))
        return
    }
    data.value = items
    pagination.value = meta
    loaded.value = true
    const focus = parseProjectId(route.query.focus)
    if (focus) {
        await nextTick()
        document.getElementById('row-' + focus)?.focus()
    }
}

function changePage(page: number) {
    return navigateTo({ path: '/project/list', query: { page } }, { replace: true })
}

watch(() => route.query.page, value => {
    currentPage.value = parseProjectId(value) ?? 1
    void getTableData()
})
onMounted(getTableData)
</script>

<style src="~/assets/css/components/widgets/project/table.scss"></style>
