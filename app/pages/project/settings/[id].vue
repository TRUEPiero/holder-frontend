<template>
    <ProjectSettings v-if="projectId" :key="projectId" :project-id="projectId" @close="navigateTo(localePath('/project/list'))" />
    <NuxtLink v-else :to="localePath('/project/list')">{{ $t("errors.missing") }}</NuxtLink>
</template>

<script setup lang="ts">
import { ProjectSettingGroups as ProjectSettings } from '~/components/widgets/project'

const route = useRoute()
const localePath = useLocalePath()
const projectId = computed(() => parseProjectId(route.params.id))
</script>
