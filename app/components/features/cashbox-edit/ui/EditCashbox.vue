<template>
    <ActionButton
        v-if="!editing"
        action="edit" :aria-label="$t('cashbox.edit')"
        @click.stop="emits('start')"
    />

    <template v-else>
        <ActionButton
            action="save" :aria-label="$t('settings.save')"
            :disabled="!changed || loading"
            @click.stop="emits('save')"
        />

        <ActionButton
            action="cancel" :aria-label="$t('project.edit.cancel')"
            color="error"
            @click.stop="emits('cancel')"
        />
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
