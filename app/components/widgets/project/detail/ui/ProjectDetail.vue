<template>
    <div class="ProjectDetail" :class="{ 'show-accounts': showAccounts }">
        <div class="col-span-full flex flex-wrap items-center justify-between gap-2">
            <h1>{{ project.title }}</h1>
            <div class="flex flex-wrap gap-1">
                <UButton :to="'/project/assistant/' + projectId" variant="ghost" icon="i-lucide-sparkles">{{ $t('ai.title') }}</UButton>
                <CategoryManager v-if="project.id === projectId" :key="project.generation" />
                <Members :key="projectId" :project-id="projectId" />
            </div>
        </div>
        <div class="ProjectTabs">
            <button type="button" :aria-pressed="!showAccounts && !accounts.activeId" @click="overview">
                {{ $t('look.overview') }}
            </button>
            <button type="button" :aria-pressed="showAccounts" @click="showAccounts = true">
                {{ $t('look.accounts') }}
            </button>
        </div>
        <div class="ProjectPane"><ProjectInfo :project-id="projectId" /></div>
        <aside class="AccountsPane"><slot :onSelect="onSelect" :onEmpty="onEmpty" /></aside>
    </div>
</template>

<script setup lang="ts">
import { CategoryManager } from '~/components/features/category-manager'
import { Members } from '~/components/features/membership'
import ProjectInfo from '../../info/ui/ProjectInfo.vue'

defineProps<{ projectId: number }>()
const project = useProjectStore()
const accounts = useCashboxStore()
const showAccounts = ref(false)

function onEmpty() { showAccounts.value = true }
function onSelect() { showAccounts.value = false }
function overview() {
    showAccounts.value = false
    if (accounts.activeId) accounts.setActive()
}
</script>

<style src="~/assets/css/components/widgets/project/detail.scss"></style>
