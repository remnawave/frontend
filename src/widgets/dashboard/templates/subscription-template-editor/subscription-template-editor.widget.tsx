import type { editor } from 'monaco-editor'

import { TemplateEditorActionsFeature } from '@features/dashboard/subscription-templates/template-editor-actions'
import { Box, Paper } from '@mantine/core'
import { useMonaco } from '@monaco-editor/react'
import 'monaco-yaml/yaml.worker.js'
import { GetHostsCommand, GetSubscriptionTemplateCommand } from '@remnawave/backend-contract'
import { decode } from '@stablelib/base64'
import clsx from 'clsx'
import { useEffect, useLayoutEffect, useRef } from 'react'

import { useGetClientXraySnippets } from '@shared/api/hooks/snippets/snippets.query.hooks'
import { usePseudoFullscreen, useViewportFillHeight } from '@shared/hooks'
import { fullscreenClasses, FullscreenToggleButton } from '@shared/ui'
import { CodeEditor, editorClasses, EditorFooter } from '@shared/ui/code-editor'
import { preventBackScroll } from '@shared/utils/misc'
import { setupSuggestWidget } from '@shared/utils/setup-monaco/setup-suggest-monaco'

import styles from './SubscriptionTemplateEditor.module.css'
import { configureMonaco, getTemplateModelPath } from './utils/setup-template-monaco'

interface Props {
    editorType: 'json' | 'yaml'
    hosts: GetHostsCommand.Response['response']
    template: GetSubscriptionTemplateCommand.Response['response']
}

export function SubscriptionTemplateEditorWidget(props: Props) {
    const { editorType, hosts, template } = props

    const { isFullscreen, toggle: toggleFullscreen } = usePseudoFullscreen()
    const { containerRef: editorWrapperRef, footerRef } = useViewportFillHeight({
        enabled: !isFullscreen
    })

    const editorRef = useRef<editor.IStandaloneCodeEditor | null>(null)
    const monaco = useMonaco()
    const isXrayJson = template.templateType === 'XRAY_JSON'
    const { data: clientSnippets } = useGetClientXraySnippets({
        rQueryParams: { enabled: isXrayJson }
    })
    const snippets = isXrayJson ? clientSnippets?.snippets : undefined

    const getConfig = () => {
        if (editorType === 'yaml') {
            return template.encodedTemplateYaml
                ? new TextDecoder().decode(decode(template.encodedTemplateYaml))
                : ''
        }
        const config = template.templateJson
        if (isXrayJson && config && typeof config === 'object' && 'snippets' in config) {
            // JSONB does not preserve key order. Keep the global references first in the editor.
            const { snippets, ...rest } = config
            return JSON.stringify({ snippets, ...rest }, null, 2)
        }
        return JSON.stringify(config, null, 2)
    }

    useEffect(() => {
        if (monaco) void configureMonaco(monaco, editorType, hosts, template.templateType, snippets)
    }, [monaco, editorType, hosts, template.templateType, snippets])

    const handleEditorDidMount = (editor: editor.IStandaloneCodeEditor) => {
        editorRef.current = editor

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
                    className={styles.monacoEditor}
                    defaultLanguage={editorType}
                    onMount={handleEditorDidMount}
                    options={{
                        renderValidationDecorations: 'on',
                        ...(isXrayJson && { wordBasedSuggestions: 'off' }),
                        quickSuggestions: {
                            strings: true,
                            comments: true,
                            other: true
                        }
                    }}
                    path={getTemplateModelPath(template.templateType)}
                    value={getConfig() || ''}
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
                        template={template}
                    />
                </EditorFooter>
            )}
        </Box>
    )
}
