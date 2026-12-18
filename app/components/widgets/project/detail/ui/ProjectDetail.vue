<template>
    <div class="ProjectDateail">
        <ProjectInfo :project-id="projectId" />
        <slot />
    </div>
</template>

<script setup lang="ts">
import ProjectInfo from '../../info/ui/ProjectInfo.vue'

defineProps<{ projectId: number }>()
</script>

<style src="~/assets/css/components/widgets/project/detail.scss"></style>
