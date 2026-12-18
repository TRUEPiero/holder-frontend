<template>
    <div class="ProjectDetail" :class="{ 'show-accounts': showAccounts }">
        <div class="col-span-full flex flex-wrap items-center justify-between gap-2">
            <h1>{{ project.title }}</h1>
            <Members :key="projectId" :project-id="projectId" />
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
        <aside class="AccountsPane"><slot :onSelect="onSelect" /></aside>
    </div>
</template>

<script setup lang="ts">
import { Members } from '~/components/features/membership'
import ProjectInfo from '../../info/ui/ProjectInfo.vue'

defineProps<{ projectId: number }>()
const project = useProjectStore()
const accounts = useCashboxStore()
const showAccounts = ref(false)

function onSelect() { showAccounts.value = false }
function overview() {
    showAccounts.value = false
    if (accounts.activeId) accounts.setActive()
}
</script>

<style src="~/assets/css/components/widgets/project/detail.scss"></style>
