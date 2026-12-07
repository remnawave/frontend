import { ActionIcon, ActionIconGroup, Tooltip } from '@mantine/core'
import { useTranslation } from 'react-i18next'
import { TbCode } from 'react-icons/tb'

import { showModal } from '@shared/_modals/show-modal'
import type { SnippetCatalog } from '@shared/api/hooks/snippets/snippet-catalogs'

export const SnippetsActionIcon = ({ catalog }: { catalog?: SnippetCatalog }) => {
    const { t } = useTranslation()
    const label = t('snippets.drawer.widget.snippets')

    return (
        <ActionIconGroup>
            <Tooltip label={label} withArrow>
                <ActionIcon
                    aria-label={label}
                    color="teal"
                    onClick={() => showModal('snippets_snippetsModal', { catalog })}
                    size="input-md"
                    variant="soft"
                >
                    <TbCode size="24px" />
                </ActionIcon>
            </Tooltip>
        </ActionIconGroup>
    )
}
