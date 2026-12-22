<template>
    <ActionButton
        v-if="!editing"
        action="edit" :aria-label="$t('cashbox.edit')"
        @click.stop="emits('start')"
    />

    <template v-else>
        <UButton type="button" size="sm" variant="ghost" color="neutral"
            :label="$t('project.edit.cancel')" :disabled="loading"
            @click.stop="emits('cancel')" />
        <UButton type="button" size="sm" :label="$t('settings.save')"
            :disabled="!changed || loading" :loading="loading"
            @click.stop="emits('save')" />
    </template>
</template>

<script setup lang="ts">
import ActionButton from '~/components/shared/ui/ActionButton.vue'

const props = defineProps<{
    editing: boolean
    changed?: boolean
    loading?: boolean
}>()

const emits = defineEmits(['start', 'save', 'cancel'])
</script>
