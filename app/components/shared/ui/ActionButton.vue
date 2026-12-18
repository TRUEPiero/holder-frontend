<script setup lang="ts">
// These controls must remain visible even when the icon endpoint is unavailable.
defineProps<{ action: 'edit' | 'delete' | 'save' | 'cancel' }>()
const paths = {
    edit: 'M15 5l4 4M4 20l5-1L21 7a2 2 0 0 0 0-3l-1-1a2 2 0 0 0-3 0L5 15z',
    delete: 'M3 6h18M9 6V3h6v3M5 6l1 14q0 1 1 1h10q1 0 1-1l1-14M10 10v7m4-7v7',
    save: 'M4 12l5 5L20 6',
    cancel: 'M6 6l12 12M6 18L18 6'
}
</script>

<template>
    <UButton type="button" variant="soft" class="ActionButton">
        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none"
            stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
            <path :d="paths[action]" />
        </svg>
    </UButton>
</template>

<style scoped>
button.ActionButton {
    width: 44px;
    height: 44px;
    border-radius: var(--control-radius);
    justify-content: center;
    padding: 0;
}
</style>
