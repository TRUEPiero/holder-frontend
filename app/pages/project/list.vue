<template>
    <ProjectTable :key="user.user?.id" />
</template>

<script setup lang="ts">
    import { ProjectTable } from '~/components/widgets/project'
    const user = useUserStore()
</script>
