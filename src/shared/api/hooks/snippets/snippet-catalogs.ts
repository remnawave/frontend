import {
    useCreateClientXraySnippet,
    useCreateSnippet,
    useDeleteClientXraySnippet,
    useDeleteSnippet,
    useUpdateClientXraySnippet,
    useUpdateSnippet
} from './snippets.mutation.hooks'
import {
    clientXraySnippetsQueryKey,
    snippetsQueryKeys,
    useGetClientXraySnippets,
    useGetSnippets
} from './snippets.query.hooks'

export const snippetCatalogs = {
    node: {
        queryKey: snippetsQueryKeys.getSnippets.queryKey,
        useGet: useGetSnippets,
        useCreate: useCreateSnippet,
        useUpdate: useUpdateSnippet,
        useDelete: useDeleteSnippet
    },
    client: {
        queryKey: clientXraySnippetsQueryKey,
        useGet: useGetClientXraySnippets,
        useCreate: useCreateClientXraySnippet,
        useUpdate: useUpdateClientXraySnippet,
        useDelete: useDeleteClientXraySnippet
    }
}

export type SnippetCatalog = keyof typeof snippetCatalogs
