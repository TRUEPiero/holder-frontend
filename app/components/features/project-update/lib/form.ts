import * as z from 'zod'

export function useForm() {
    const schema = z.object({
        title: z.string().nonempty('project.update.form.validation.title_required'),
    })

    type Schema = z.output<typeof schema>
    
    const state = reactive<Schema>({
        title: '',
    })

    const resetForm = () => {
        state.title = ''
    }
    
    return {
        schema,
        state,
        resetForm
    }
}