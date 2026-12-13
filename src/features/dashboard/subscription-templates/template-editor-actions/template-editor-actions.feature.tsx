import type { editor } from 'monaco-editor'

import { ActionIcon, Button, Group, Menu } from '@mantine/core'
import { useClipboard, useDisclosure } from '@mantine/hooks'
import { notifications } from '@mantine/notifications'
import {
    GetSubscriptionTemplateCommand,
    SUBSCRIPTION_TEMPLATE_TYPE
} from '@remnawave/backend-contract'
import { encode } from '@stablelib/base64'
import { RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import { PiCheckSquareOffset, PiFloppyDisk } from 'react-icons/pi'
import {
    TbClipboardCopy,
    TbClipboardText,
    TbCut,
    TbDownload,
    TbMenuDeep,
    TbSelectAll
} from 'react-icons/tb'

import { queryClient } from '@shared/api'
import { QueryKeys, useUpdateSubscriptionTemplate } from '@shared/api/hooks'
import { useIsMobile } from '@shared/hooks'
import { useDownloadTemplate } from '@shared/ui/load-templates/use-download-template'

import classes from './template-editor-actions.module.css'

interface Props {
    editorRef: RefObject<editor.IStandaloneCodeEditor | null>
    editorType: 'json' | 'yaml'
    isRemoteMode?: boolean
    template: GetSubscriptionTemplateCommand.Response['response']
}

export function TemplateEditorActionsFeature(props: Props) {
    const { editorRef, editorType, isRemoteMode = false, template } = props
    const { t } = useTranslation()

    const isMobile = useIsMobile()
    const clipboard = useClipboard({ timeout: 500 })
    const [opened, handlers] = useDisclosure(false)

    const { mutate: updateConfig, isPending: isUpdating } = useUpdateSubscriptionTemplate({
        mutationFns: {
            onSuccess: (data) => {
                const { queryKey } = QueryKeys.subscriptionTemplate.getSubscriptionTemplate({
                    uuid: template.uuid
                })
                if (template.templateType === SUBSCRIPTION_TEMPLATE_TYPE.XRAY_JSON) {
                    // Remote mode may have changed while the manual save was in flight.
                    void queryClient.invalidateQueries({ queryKey, exact: true })
                } else {
                    queryClient.setQueryData(queryKey, data)
                }
            }
        }
    })

    const { openDownloadModal } = useDownloadTemplate({
        editorType: 'SUBSCRIPTION',
        templateType: template.templateType,
        editorRef
    })

    const handleSave = () => {
        if (isRemoteMode) return
        if (!editorRef.current) return
        if (typeof editorRef.current !== 'object') return
        if (!('getValue' in editorRef.current)) return
        if (typeof editorRef.current.getValue !== 'function') return

        const currentValue = editorRef.current.getValue()

        if (currentValue && currentValue.trim()) {
            if (editorType === 'yaml') {
                updateConfig({
                    variables: {
                        uuid: template.uuid,
                        encodedTemplateYaml: encode(new TextEncoder().encode(currentValue))
                    }
                })
            }

            if (editorType === 'json') {
                try {
                    updateConfig({
                        variables: { uuid: template.uuid, templateJson: JSON.parse(currentValue) }
                    })
                } catch (error) {
                    notifications.show({
                        color: 'red',
                        message: error instanceof Error ? error.message : 'Unknown error',
                        title: t('common.message.error')
                    })
                }
            }
        }
    }

    const handleCopyConfig = () => {
        if (!editorRef.current) return

        const currentValue = editorRef.current.getValue()
        clipboard.copy(currentValue)
    }

    const formatDocument = () => {
        if (isRemoteMode) return
        if (!editorRef.current) return

        editorRef.current.getAction('editor.action.formatDocument')?.run()
    }

    const handleSelectAll = () => {
        if (!editorRef.current) return

        const model = editorRef.current.getModel()
        if (!model) return

        editorRef.current.setSelection({
            startLineNumber: 1,
            startColumn: 1,
            endLineNumber: model.getLineCount(),
            endColumn: model.getLineMaxColumn(model.getLineCount())
        })
    }

    const handleCut = () => {
        if (isRemoteMode) return
        if (!editorRef.current) return

        const selection = editorRef.current.getSelection()
        const model = editorRef.current.getModel()
        if (!selection || !model) return

        const selectedText = model.getValueInRange(selection)
        clipboard.copy(selectedText)

        editorRef.current.executeEdits('', [{ range: selection, text: '' }])
    }

    const handlePaste = () => {
        if (isRemoteMode) return
        if (!editorRef.current) return

        const position = editorRef.current.getPosition()
        if (!position) return

        navigator.clipboard.readText().then((text) => {
            if (!editorRef.current) return
            editorRef.current.executeEdits('', [
                {
                    range: {
                        startLineNumber: position.lineNumber,
                        startColumn: position.column,
                        endLineNumber: position.lineNumber,
                        endColumn: position.column
                    },
                    text
                }
            ])
        })
    }

    return (
        <Group grow={isMobile} preventGrowOverflow={false} wrap="wrap">
            <Button
                color="teal"
                disabled={isRemoteMode}
                leftSection={<PiFloppyDisk size={16} />}
                loading={isUpdating}
                onClick={handleSave}
                variant="soft"
            >
                {t('common.action.save')}
            </Button>

            <Group gap={0} wrap="nowrap">
                <Menu
                    onClose={() => handlers.close()}
                    onOpen={() => handlers.open()}
                    shadow="md"
                    trigger="click-hover"
                    withinPortal
                >
                    <Menu.Target>
                        <ActionIcon
                            className={classes.actionIconLeft}
                            size={36}
                            variant={opened ? 'outline' : 'default'}
                        >
                            <TbMenuDeep size={20} />
                        </ActionIcon>
                    </Menu.Target>

                    <Menu.Dropdown>
                        <Menu.Item
                            color={clipboard.copied ? 'teal' : undefined}
                            leftSection={<TbClipboardCopy size={14} />}
                            onClick={handleCopyConfig}
                        >
                            {t('config-editor-actions.feature.copy-all-content')}
                        </Menu.Item>

                        <Menu.Item
                            leftSection={<TbSelectAll size={14} />}
                            onClick={handleSelectAll}
                        >
                            {t('common.action.select-all')}
                        </Menu.Item>

                        <Menu.Item
                            disabled={isRemoteMode}
                            leftSection={<TbCut size={14} />}
                            onClick={handleCut}
                        >
                            {t('config-editor-actions.feature.cut-selection')}
                        </Menu.Item>

                        <Menu.Item
                            disabled={isRemoteMode}
                            leftSection={<TbClipboardText size={14} />}
                            onClick={handlePaste}
                        >
                            {t('config-editor-actions.feature.paste-from-clipboard')}
                        </Menu.Item>

                        <Menu.Divider />

                        <Menu.Item
                            disabled={isRemoteMode}
                            leftSection={<TbDownload size={14} />}
                            onClick={() => {
                                if (!isRemoteMode) openDownloadModal()
                            }}
                        >
                            {t('common.action.load-from-github')}
                        </Menu.Item>
                    </Menu.Dropdown>
                </Menu>

                <Button
                    className={classes.centeredButton}
                    disabled={isRemoteMode}
                    leftSection={<PiCheckSquareOffset size={16} />}
                    onClick={formatDocument}
                    variant="default"
                >
                    {t('config-editor-actions.feature.format')}
                </Button>
            </Group>
        </Group>
    )
}
