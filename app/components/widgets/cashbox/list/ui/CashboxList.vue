<template>
    <p v-if="failure" role="alert">{{ $t(failureKey(failure)) }}</p>
    <div class="CashboxListMain">
        <UCard 
            class="CashboxList"
            variant="subtle"
            :ui="{
                body: 'CashboxList__body'
            }"
        >
            <!-- action component -->
            <div class="ActionBlock">
                <CreateCashbox :project-id="props.projectId" @created="getCashboxes"/>

                <Input 
                    class="SearchInput"
                    v-model="search"   
                    :placeholder="t('cashbox.list.search_placeholder')"
                />
            </div>

            <div class="CashboxesBlock">
                <Loader 
                    v-if="loading"
                    class="h-[140px]"
                />
                
                <UTree
                    :model-value="cashboxStore.active ?? undefined"
                    :items="filteredCashboxes"
                    label-key="title"
                    @update:model-value="setActiveCashbox"
                    :ui="{root: 'CashboxesTree', item: 'CashboxesTree__item', link: 'CashboxesTree__link'}"
                >
                    <template #item="{item}">
                        <CashboxItem
                            :project-id="projectId"
                            :cashbox-id="item.id"
                        />
                    </template>
                </UTree>
            </div>
        </UCard>
    </div>
</template>

<script setup lang="ts">
import Input from '~/components/shared/ui/input/index.vue';
import Loader from '~/components/shared/ui/loader/index.vue';

import CashboxItem from '../../item/ui/CashboxItem.vue';
import { CreateCashbox } from '~/components/features/cashbox-create'

import { getByProject, type Cashbox } from '~/components/entities/cashbox'

const props = defineProps<{
    projectId: number
}>()

const cashboxStore = useCashboxStore();
const { t } = useI18n();

const project = useProjectStore()
const cashboxes = computed(() => cashboxStore.cashboxes)
const { loading, run, failure } = useRequest();
const search = ref('');

const needReload = computed(() => cashboxStore.needReload)
const filteredCashboxes = computed(() => {
    if(!search.value) return cashboxes.value;

    return cashboxes.value.filter(cashbox => {
        const title = cashbox.title.toLowerCase();
        const searchValue = search.value.toLowerCase();

        return title.includes(searchValue);
    })
})

const setActiveCashbox = (data?: Cashbox) => {
    cashboxStore.setActive(data);
}

const getCashboxes = async () => {
    const generation = project.generation
    const before = { ...cashboxStore.revisions }
    const result = await run(() => getByProject(props.projectId));
    if (!result || project.generation !== generation || project.id !== props.projectId) return
    // A transfer can finish while this older list request is still in flight.
    const updated = new Map(cashboxes.value.map(box => [box.id, box]))
    cashboxStore.setCashboxes(result.data.map((box: Cashbox) =>
        before[box.id] === cashboxStore.revisions[box.id] ? box : updated.get(box.id) ?? box
    ))

}

watch(needReload, async (value) => {
    if(!value) return;

    await getCashboxes();
    cashboxStore.setNeedReload(false);
})

onMounted(async () => {
    await getCashboxes();
})
</script>

<style src="~/assets/css/components/widgets/cashbox/list.scss"></style>
