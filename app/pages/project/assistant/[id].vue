<script setup lang="ts">
definePageMeta({
    middleware: [to => {
        const id = parseProjectId(to.params.id)
        return navigateTo(id ? '/project/' + id + '/assistant' : '/project/list', { replace: true })
    }]
})
</script>

<template><UProgress /></template>
