<template>
    <Modal v-model="isOpen" :title="t('cashbox.delete.header')" :description="t('cashbox.delete.description')">
        <template #actions>
            <Button class="action" icon="i-lucide-trash" :aria-label="t('cashbox.delete.header')" variant="soft" @click.stop="openModal()"/>
        </template>

        <template #body>
            <p>{{ t('cashbox.delete.content') }}</p>

            <div class="BaseModal__footer">
                <Button variant="outline" :label="t('cashbox.delete.cancel')" @click="closeModal()"/>
                <Button color="error" :label="t('cashbox.delete.submit')" @click="submit"/>
            </div>
        </template>
    </Modal>
</template>

<script setup lang="ts">
import Modal from '~/components/shared/ui/modal/index.vue'
import Button from '~/components/shared/ui/button/index.vue'

import { deleteCashbox } from '~/components/entities/cashbox'

import { useModal } from '~/components/shared/lib/modal';

const props = defineProps<{
    projectId: number,
    cashboxId: number
}>()

const cashboxStore = useCashboxStore();
const { t } = useI18n();

const { isOpen, openModal, closeModal } = useModal();

const { loading, run } = useRequest();

const submit = async () => {
    if (loading.value) return

    const res = await run(() => deleteCashbox(props.projectId, props.cashboxId));
    if(!res) return;

    cashboxStore.setCashboxes(cashboxStore.cashboxes.filter(box => box.id !== props.cashboxId))
    closeModal()
    cashboxStore.setNeedReload(true)

}
</script>
