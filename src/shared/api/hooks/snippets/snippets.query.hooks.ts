import { createQueryKeys } from '@lukemorales/query-key-factory'
import { GetClientXraySnippetsCommand, GetSnippetsCommand } from '@remnawave/backend-contract'

import { sToMs } from '@shared/utils/time-utils'

import { createGetQueryHook, errorHandler } from '../../tsq-helpers'

export const snippetsQueryKeys = createQueryKeys('snippets', {
    getSnippets: {
        queryKey: null
    }
})

export const clientXraySnippetsQueryKey = ['client-xray-snippets'] as const

const createSnippetsQuery = (endpoint: string, queryKey: readonly string[]) =>
    createGetQueryHook({
        endpoint,
        responseSchema: GetSnippetsCommand.ResponseSchema,
        getQueryKey: () => queryKey,
        rQueryParams: {
            refetchOnMount: true,
            staleTime: sToMs(30)
        },
        errorHandler: (error) => errorHandler(error, 'Get All Snippets')
    })

export const useGetSnippets = createSnippetsQuery(
    GetSnippetsCommand.TSQ_url,
    snippetsQueryKeys.getSnippets.queryKey
)

export const useGetClientXraySnippets = createSnippetsQuery(
    GetClientXraySnippetsCommand.TSQ_url,
    clientXraySnippetsQueryKey
)
