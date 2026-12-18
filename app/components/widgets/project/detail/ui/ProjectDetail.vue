<template>
    <div class="ProjectDetail" :class="{ 'show-accounts': showAccounts }">
        <h1>{{ project.title }}</h1>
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
