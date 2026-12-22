<template>
    <p v-if="failure" role="alert">{{ $t(failureKey(failure)) }}</p>
    <div class="ProjectInfo">
        <Loader v-if="loading" class="w-[250px]"/>

        <div v-else>
            <div v-if="cashbox" class="CashboxInfo__main">
                <button class="AccountBack" type="button" @click="cashboxStore.setActive()">
                    <UIcon name="i-lucide-arrow-left" /> {{ $t('summary.back') }}
                </button>
                <div class="AccountHero">
                    <div class="AccountBalance">
                        <h2>{{ cashbox.title }}</h2>
                        <strong><span class="sr-only">{{ $t('look.current') }} </span>{{ formatCurrency(cashbox.balance, $i18n.locale) }}</strong>
                        <p v-if="cashboxStore.stale.includes(cashbox.id)">{{ $t('ledger.stale') }}</p>
                    </div>
                    <Transfer ref="transfer" v-if="projectStore.canEdit" @posted="showFavoriteAccount" :key="cashbox.id" :project-id="projectId" :cashbox-id="cashbox.id" />
                </div>

                <CashboxBudgetPanel v-if="projectData?.id === projectId && projectStore.id === projectId"
                    :key="projectStore.generation + '-' + cashbox.id"
                    :project-id="projectId" :cashbox-id="cashbox.id" />
                <TransactionHistory @repeat="transfer?.openRepeat($event)" v-if="projectStore.id === projectId" :key="'history-' + projectStore.generation + '-' + cashbox.id"
                    :project-id="projectId" :cashbox-id="cashbox.id" />
            </div>
            <div v-else-if="projectData && projectStore.id === projectId && !failure" class="ProjectInfo__main">
                <ProjectSummary :key="projectStore.generation" :project-id="projectId">
                    <template #actions>
                        <PersonalAlerts :pid="projectId" />
                        <BudgetPlanning :pid="projectId" />
                    </template>
                </ProjectSummary>
            </div>
        </div>
    </div>
</template>

<script setup lang="ts">
import { PersonalAlerts } from '~/components/features/personal-alerts'
import { TransactionHistory } from '~/components/features/transaction-history'
import Loader from '~/components/shared/ui/loader/index.vue';
import BudgetPlanning from './BudgetPlanning.vue'
import ProjectSummary from './ProjectSummary.vue'
import CashboxBudgetPanel from './CashboxBudgetPanel.vue'

import { TransferModal as Transfer } from '~/components/features/transaction-transfer'

import { getById, type Project } from '~/components/entities/project'
import { projectRole } from '~/components/entities/membership'
import { useProjectStore } from '~/stores/project';

const props = defineProps<{
    projectId: number
}>()

const transfer = ref<InstanceType<typeof Transfer>>()
const projectStore = useProjectStore();
const user = useUserStore()
const cashboxStore = useCashboxStore();

const projectData = ref<Project>();
const { loading, run, failure } = useRequest();

const cashbox = computed(() => cashboxStore.active)

function showFavoriteAccount(id: number) {
    const target = cashboxStore.cashboxes.find(box => box.id === id)
    if (target && target.id !== cashboxStore.activeId) cashboxStore.setActive(target)
}

const getProject = async () => {

    const generation = projectStore.generation
    const result = await run(() => getById(props.projectId));
    if (!result || generation !== projectStore.generation) return

    projectData.value = result.data;
    projectStore.setProject(result.data, generation)
    await refreshRole()
}

let revision = 0
async function refreshRole() {
    const data = projectData.value
    if (!data || projectStore.id !== props.projectId || projectStore.isOwner) return
    const generation = projectStore.generation
    const current = ++revision
    // Missing membership information must not block reading the project.
    const role = await projectRole(props.projectId, data.ownerId, user.user?.id).catch(() => null)
    if (current === revision) projectStore.setProject(data, generation, role)
}

onMounted(() => {
    window.addEventListener('focus', refreshRole)
    void getProject()
})
onBeforeUnmount(() => {
    revision++
    window.removeEventListener('focus', refreshRole)
})
</script>

<style src="~/assets/css/components/widgets/project/info.scss"></style>
