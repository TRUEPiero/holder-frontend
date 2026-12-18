<template>
    <Modal v-model="isOpen" :title="t('project.delete.header')" :description="t('project.delete.description')">
        <template #body>
            <strong>{{ title }}</strong>
            <p>{{ t('project.delete.content') }}</p>

            <div class="BaseModal__footer">
                <Button variant="outline" :label="t('project.delete.cancel')" @click="emits('close')"/>
                <Button color="error" :label="t('project.delete.submit')" @click="deleteProject"/>
            </div>
        </template>
    </Modal>
</template>

<script setup lang="ts">
import Modal from '~/components/shared/ui/modal/index.vue';
import Button from '~/components/shared/ui/button/index.vue';

import { deleteProjectById } from '~/components/entities/project'

const { t } = useI18n();

const isOpen = defineModel<boolean>()
const emits = defineEmits(['close', 'delete']);
const props = defineProps<{
    title?: string
    projectId?: number
}>()

const { loading, run } = useRequest();

const deleteProject = async () => {
    if (loading.value) return
    const id = props.projectId
    if (!id) return

    
    const res = await run(() => deleteProjectById(id));
    if(!res) return;

    emits('delete');

}
</script>
