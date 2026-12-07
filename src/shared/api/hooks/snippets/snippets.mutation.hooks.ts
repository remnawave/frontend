import { notifications } from '@mantine/notifications'
import {
    CreateClientXraySnippetCommand,
    CreateSnippetCommand,
    DeleteClientXraySnippetCommand,
    DeleteSnippetCommand,
    SyncSnippetCommand,
    UpdateClientXraySnippetCommand,
    UpdateSnippetCommand
} from '@remnawave/backend-contract'

import { createMutationHook } from '../../tsq-helpers'

const createUpdateHook = (endpoint: string) =>
    createMutationHook({
        endpoint,
        bodySchema: UpdateSnippetCommand.RequestBodySchema,
        responseSchema: UpdateSnippetCommand.ResponseSchema,
        requestMethod: UpdateSnippetCommand.endpointDetails.REQUEST_METHOD,
        rMutationParams: {
            onSuccess: () => {
                notifications.show({
                    title: 'Success',
                    message: 'Snippet updated successfully',
                    color: 'teal'
                })
            },
            onError: (error) => {
                notifications.show({
                    title: `Update Snippet`,
                    message:
                        error instanceof Error
                            ? error.message
                            : `Request failed with unknown error.`,
                    color: 'red'
                })
            }
        }
    })

const createDeleteHook = (endpoint: string) =>
    createMutationHook({
        endpoint,
        bodySchema: DeleteSnippetCommand.RequestBodySchema,
        requestMethod: DeleteSnippetCommand.endpointDetails.REQUEST_METHOD,
        rMutationParams: {
            onSuccess: () => {
                notifications.show({
                    title: 'Success',
                    message: 'Snippet deleted successfully',
                    color: 'teal'
                })
            },
            onError: (error) => {
                notifications.show({
                    title: `Delete Snippet`,
                    message:
                        error instanceof Error
                            ? error.message
                            : `Request failed with unknown error.`,
                    color: 'red'
                })
            }
        }
    })

const createCreateHook = (endpoint: string) =>
    createMutationHook({
        endpoint,
        responseSchema: CreateSnippetCommand.ResponseSchema,
        bodySchema: CreateSnippetCommand.RequestBodySchema,
        requestMethod: CreateSnippetCommand.endpointDetails.REQUEST_METHOD,
        rMutationParams: {
            onSuccess: () => {
                notifications.show({
                    title: 'Success',
                    message: 'Snippet created successfully',
                    color: 'teal'
                })
            },
            onError: (error) => {
                notifications.show({
                    title: `Create Snippet`,
                    message:
                        error instanceof Error
                            ? error.message
                            : `Request failed with unknown error.`,
                    color: 'red'
                })
            }
        }
    })

export const useUpdateSnippet = createUpdateHook(UpdateSnippetCommand.TSQ_url)
export const useDeleteSnippet = createDeleteHook(DeleteSnippetCommand.TSQ_url)
export const useCreateSnippet = createCreateHook(CreateSnippetCommand.TSQ_url)

export const useUpdateClientXraySnippet = createUpdateHook(UpdateClientXraySnippetCommand.TSQ_url)
export const useDeleteClientXraySnippet = createDeleteHook(DeleteClientXraySnippetCommand.TSQ_url)
export const useCreateClientXraySnippet = createCreateHook(CreateClientXraySnippetCommand.TSQ_url)

export const useSyncSnippet = createMutationHook({
    endpoint: SyncSnippetCommand.TSQ_url,
    bodySchema: SyncSnippetCommand.RequestBodySchema,
    requestMethod: SyncSnippetCommand.endpointDetails.REQUEST_METHOD,
    rMutationParams: {
        onSuccess: () => {
            notifications.show({
                title: 'Success',
                message: 'Snippet synced successfully',
                color: 'teal'
            })
        },
        onError: (error) => {
            notifications.show({
                title: `Sync Snippet`,
                message:
                    error instanceof Error ? error.message : `Request failed with unknown error.`,
                color: 'red'
            })
        }
    }
})
