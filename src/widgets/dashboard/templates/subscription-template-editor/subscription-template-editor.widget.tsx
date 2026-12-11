import type { editor } from 'monaco-editor'

import {
    getRemoteTemplateEditorState,
    RemoteTemplateDraft,
    RemoteTemplateSettingsFeature
} from '@features/dashboard/subscription-templates/remote-template-settings'
import { TemplateEditorActionsFeature } from '@features/dashboard/subscription-templates/template-editor-actions'
import { Box, Paper } from '@mantine/core'
import { Monaco } from '@monaco-editor/react'
import 'monaco-yaml/yaml.worker.js'
import {
    GetHostsCommand,
    GetSubscriptionTemplateCommand,
    SUBSCRIPTION_TEMPLATE_TYPE
} from '@remnawave/backend-contract'
import { decode } from '@stablelib/base64'
import clsx from 'clsx'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'

import { usePseudoFullscreen, useViewportFillHeight } from '@shared/hooks'
import { fullscreenClasses, FullscreenToggleButton } from '@shared/ui'
import { CodeEditor, editorClasses, EditorFooter } from '@shared/ui/code-editor'
import { preventBackScroll } from '@shared/utils/misc'
import { setupSuggestWidget } from '@shared/utils/setup-monaco/setup-suggest-monaco'

import styles from './SubscriptionTemplateEditor.module.css'
import { reconcileXrayJsonEditorContent } from './utils/reconcile-xray-json-editor-content'
import { configureMonaco, getTemplateModelPath } from './utils/setup-template-monaco'

interface Props {
    editorType: 'json' | 'yaml'
    hosts: GetHostsCommand.Response['response']
    template: GetSubscriptionTemplateCommand.Response['response']
}

export function SubscriptionTemplateEditorWidget(props: Props) {
    const { editorType, hosts, template } = props

    const [remoteDraft, setRemoteDraft] = useState<RemoteTemplateDraft>({})
    const remoteEditor = getRemoteTemplateEditorState(
        template.remoteSource,
        remoteDraft,
        template.remoteStatus?.status
    )
    if (remoteEditor.draft !== remoteDraft) {
        setRemoteDraft(remoteEditor.draft)
    }
    const isXrayJson = template.templateType === SUBSCRIPTION_TEMPLATE_TYPE.XRAY_JSON
    const isRemoteMode = isXrayJson && remoteEditor.isRemoteMode

    const { isFullscreen, toggle: toggleFullscreen } = usePseudoFullscreen()
    const {
        containerRef: editorWrapperRef,
        footerRef,
        headerRef
    } = useViewportFillHeight({
        enabled: !isFullscreen
    })

    const editorRef = useRef<editor.IStandaloneCodeEditor | null>(null)

    const getConfig = () => {
        if (editorType === 'yaml') {
            return template.encodedTemplateYaml
                ? new TextDecoder().decode(decode(template.encodedTemplateYaml))
                : ''
        }
        return JSON.stringify(template.templateJson, null, 2)
    }

    const serializedConfig = getConfig() || ''

    const contentState = useRef<Parameters<typeof reconcileXrayJsonEditorContent>[0]>({
        isRemoteMode,
        savedText: serializedConfig
    })

    useEffect(() => {
        if (!isXrayJson) return
        const editor = editorRef.current
        if (!editor) {
            contentState.current = { isRemoteMode, savedText: serializedConfig }
            return
        }

        const currentText = editor.getValue()
        const { state, value } = reconcileXrayJsonEditorContent(
            contentState.current,
            currentText,
            serializedConfig,
            isRemoteMode
        )
        contentState.current = state
        if (value !== currentText) editor.setValue(value)
    }, [isRemoteMode, isXrayJson, serializedConfig])

    const handleEditorWillMount = (monaco: Monaco) => {
        configureMonaco(monaco, editorType, hosts, template.templateType)
    }

    const handleEditorDidMount = (editor: editor.IStandaloneCodeEditor) => {
        editorRef.current = editor
        if (isXrayJson && editor.getValue() !== contentState.current.savedText) {
            editor.setValue(contentState.current.savedText)
        }

        setupSuggestWidget(editor)
    }

    useLayoutEffect(() => {
        document.body.addEventListener('wheel', preventBackScroll, {
            passive: false
        })
        return () => {
            document.body.removeEventListener('wheel', preventBackScroll)
        }
    }, [])

    return (
        <Box className={clsx(styles.container, isFullscreen && fullscreenClasses.overlay)}>
            <Box display={isFullscreen ? 'none' : undefined} ref={headerRef}>
                <RemoteTemplateSettingsFeature
                    editorState={remoteEditor}
                    onDraftChange={setRemoteDraft}
                    template={template}
                />
            </Box>

            <Paper
                className={clsx(
                    styles.editorWrapper,
                    !isFullscreen && editorClasses.editorAttached,
                    isFullscreen && fullscreenClasses.fill
                )}
                p={0}
                ref={editorWrapperRef}
                pos="relative"
                style={{
                    direction: 'ltr'
                }}
                withBorder
            >
                {isFullscreen && (
                    <FullscreenToggleButton
                        isFullscreen={isFullscreen}
                        onToggle={toggleFullscreen}
                    />
                )}

                <CodeEditor
                    beforeMount={handleEditorWillMount}
                    className={styles.monacoEditor}
                    defaultLanguage={editorType}
                    defaultValue={isXrayJson ? serializedConfig : undefined}
                    onMount={handleEditorDidMount}
                    options={{
                        readOnly: isRemoteMode,
                        renderValidationDecorations: 'on',
                        quickSuggestions: {
                            strings: true,
                            comments: true,
                            other: true
                        }
                    }}
                    path={getTemplateModelPath(template.templateType)}
                    value={isXrayJson ? undefined : serializedConfig}
                />
            </Paper>

            {!isFullscreen && (
                <EditorFooter ref={footerRef}>
                    <FullscreenToggleButton
                        floating={false}
                        isFullscreen={isFullscreen}
                        onToggle={toggleFullscreen}
                        size={36}
                    />

                    <TemplateEditorActionsFeature
                        editorRef={editorRef}
                        editorType={editorType}
                        isRemoteMode={isRemoteMode}
                        template={template}
                    />
                </EditorFooter>
            )}
        </Box>
    )
}
