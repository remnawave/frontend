import { modals } from '@mantine/modals'
import { t } from 'i18next'
import { useState } from 'react'
import { TbCode } from 'react-icons/tb'

import { queryClient } from '@shared/api'
import { useSyncSnippet } from '@shared/api/hooks'
import { SnippetCatalog, snippetCatalogs } from '@shared/api/hooks/snippets/snippet-catalogs'
import { useIsMobile } from '@shared/hooks'
import { BaseOverlayHeader } from '@shared/ui/overlays/base-overlay-header'

import { openConfirmSnippetSyncModal } from './confirm-snippet-sync.modal'
import { EDIT_SNIPPET_MODAL_ID, EditSnippetModal } from './edit-snippet.modal'
import { TSnippet } from './types'

export function useSnippetActions(catalog: SnippetCatalog) {
    const isMobile = useIsMobile()
    const { useDelete, queryKey } = snippetCatalogs[catalog]

    const [deletingName, setDeletingName] = useState<null | string>(null)

    const { mutate: deleteSnippet } = useDelete({
        mutationFns: {
            onSuccess: () => {
                queryClient.refetchQueries({ queryKey })
            }
        }
    })

    const { mutate: syncSnippet } = useSyncSnippet()

    const handleDelete = (name: string) => {
        modals.openConfirmModal({
            title: t('common.action.confirm-action'),
            children: t('common.message.confirm-action-description'),
            labels: {
                confirm: t('common.action.delete'),
                cancel: t('common.action.cancel')
            },
            centered: true,
            cancelProps: { variant: 'subtle' },
            confirmProps: { color: 'red', variant: 'soft' },
            onConfirm: () => {
                setDeletingName(name)
                deleteSnippet(
                    { variables: { name } },
                    {
                        onSuccess: () => {
                            if (catalog === 'client') return
                            openConfirmSnippetSyncModal(() => {
                                syncSnippet({ variables: { name } })
                            })
                        },
                        onSettled: () => setDeletingName(null)
                    }
                )
            }
        })
    }

    const handleEdit = (snippet: TSnippet) => {
        modals.open({
            modalId: EDIT_SNIPPET_MODAL_ID,
            title: (
                <BaseOverlayHeader
                    iconColor="teal"
                    IconComponent={TbCode}
                    iconVariant="soft"
                    title={t('snippets.drawer.widget.edit-snippet')}
                />
            ),
            centered: true,
            size: '80%',
            fullScreen: isMobile,
            transitionProps: { transition: 'fade' },
            children: <EditSnippetModal catalog={catalog} snippet={snippet} />
        })
    }

    return { deletingName, handleDelete, handleEdit }
}
