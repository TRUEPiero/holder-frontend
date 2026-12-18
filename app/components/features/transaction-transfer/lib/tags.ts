import { getTags, type TransactionTag } from '~/components/entities/transaction'

export function useTags(
    projectId: number,
) {

    const { run } = useRequest()
    const tags = ref<string[]>([])
    const tag = ref<string>()

    const createTag = (item: string) => {
        tags.value.push(item)
        tag.value = item
    }

    const fetchTags = async () => {
        const res = await run(() => getTags(projectId));
        if (!res) return;

        const items: TransactionTag[] = res.data
        tags.value = items.map(i => i.title).filter((title): title is string => !!title)
    }

    return {
        tags,
        tag,
        createTag,
        fetchTags
    }
}
