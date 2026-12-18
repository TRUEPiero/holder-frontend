<template>
    <p v-if="failure" role="alert">{{ $t(failureKey(failure)) }}</p>
    <div class="ProjectInfo">
        <Loader v-if="loading" class="w-[250px]"/>

        <div v-else>
            <p class="ProjectInfo__header">{{ projectData?.title }}</p>
            <div v-if="cashbox" class="CashboxInfo__main" >
                <UButton variant="soft" @click="cashboxStore.setActive()">{{ $t('summary.back') }}</UButton>
                <Transfer :key="cashbox.id"
                    :project-id="projectId"
                    :cashbox-id="cashbox.id"
                >
                    <template #language><LanguageSwitch /></template>
                </Transfer>

                <TransactionHistory />
            </div>
            <div v-else-if="projectData && projectStore.id === projectId && !failure" class="ProjectInfo__main">
                <ProjectSummary :key="projectStore.generation" :project-id="projectId" />
            </div>
        </div>
    </div>
</template>

<script setup lang="ts">
import Loader from '~/components/shared/ui/loader/index.vue';
import ProjectSummary from './ProjectSummary.vue'
import { LanguageSwitch } from '~/components/features/language-switch'

import { TransferModal as Transfer } from '~/components/features/transaction-transfer'
import { TransactionHistory } from '~/components/features/transaction-history'

import { getById, type Project } from '~/components/entities/project'
import { useProjectStore } from '~/stores/project';

const props = defineProps<{
    projectId: number
}>()

const projectStore = useProjectStore();
const cashboxStore = useCashboxStore();

const projectData = ref<Project>();
const { loading, run, failure } = useRequest();

const cashbox = computed(() => cashboxStore.active)

const getProject = async () => {

    const generation = projectStore.generation
    const result = await run(() => getById(props.projectId));
    if (!result || generation !== projectStore.generation) return

    projectData.value = result.data;
    projectStore.setProject(result.data, generation)

}

onMounted(async () => {
    await getProject();
})
</script>

<style src="~/assets/css/components/widgets/project/info.scss"></style>
