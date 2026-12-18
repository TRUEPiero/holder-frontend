<template>
    <Button
        v-if="!editing"
        icon="i-lucide-edit" :aria-label="$t('cashbox.edit')"
        variant="soft"
        @click.stop="emits('start')"
    />

    <template v-else>
        <Button
            icon="i-lucide-check" :aria-label="$t('settings.save')"
            variant="soft"
            :disabled="!changed || loading"
            @click.stop="emits('save')"
        />

        <Button
            icon="i-lucide-x" :aria-label="$t('project.edit.cancel')"
            color="error"
            variant="soft"
            @click.stop="emits('cancel')"
        />
    </template>
</template>

<script setup lang="ts">
import Button from '~/components/shared/ui/button/index.vue';

const props = defineProps<{
    editing: boolean
    changed?: boolean
    loading?: boolean
}>()

const emits = defineEmits(['start', 'save', 'cancel'])
</script>
