import {
    Alert,
    Badge,
    Button,
    Grid,
    Group,
    Loader,
    Paper,
    SegmentedControl,
    Select,
    SimpleGrid,
    Stack,
    Text,
    TextInput
} from '@mantine/core'
import { notifications } from '@mantine/notifications'
import {
    GetSubscriptionTemplateCommand,
    REMOTE_TEMPLATE_SYNC_STATUS,
    REMOTE_TEMPLATE_UPDATE_INTERVAL_MINUTES,
    SUBSCRIPTION_TEMPLATE_TYPE
} from '@remnawave/backend-contract'
import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { PiFloppyDisk } from 'react-icons/pi'
import { TbAlertTriangle, TbRefresh, TbShieldLock } from 'react-icons/tb'

import {
    QueryKeys,
    useSyncSubscriptionTemplate,
    useUpdateSubscriptionTemplate
} from '@shared/api/hooks'
import { formatTimeUtil } from '@shared/utils/time-utils'

import {
    discardRemoteTemplateConflicts,
    getRemoteTemplateEditorState,
    getRemoteStatusMeta,
    TEMPLATE_SOURCE_MODE,
    RemoteTemplateDraft,
    setRemoteTemplateDraftField,
    validateRemoteTemplateUrlClient
} from './remote-template.utils'

interface RemoteTemplateSettingsProps {
    editorState: ReturnType<typeof getRemoteTemplateEditorState>
    onDraftChange: (draft: RemoteTemplateDraft) => void
    template: GetSubscriptionTemplateCommand.Response['response']
}

const INTERVAL_LABEL_KEYS: Record<
    (typeof REMOTE_TEMPLATE_UPDATE_INTERVAL_MINUTES.PRESETS)[number],
    | 'remote-template.interval-15m'
    | 'remote-template.interval-1h'
    | 'remote-template.interval-6h'
    | 'remote-template.interval-12h'
    | 'remote-template.interval-24h'
> = {
    15: 'remote-template.interval-15m',
    60: 'remote-template.interval-1h',
    360: 'remote-template.interval-6h',
    720: 'remote-template.interval-12h',
    1440: 'remote-template.interval-24h'
}

type RemoteAction = 'disable' | 'save' | 'sync'

export function RemoteTemplateSettingsFeature(props: RemoteTemplateSettingsProps) {
    const { editorState, onDraftChange, template } = props
    const { i18n, t } = useTranslation()
    const queryClient = useQueryClient()
    const { draft, isRemoteMode, url, intervalMinutes, hasUnsavedChanges, hasConflicts } =
        editorState
    const source = template.remoteSource
    const mode = isRemoteMode ? TEMPLATE_SOURCE_MODE.REMOTE : TEMPLATE_SOURCE_MODE.MANUAL
    const [urlError, setUrlError] = useState<{ url: string; message: string } | null>(null)
    const [action, setAction] = useState<RemoteAction | null>(null)
    const { mutateAsync: updateTemplate } = useUpdateSubscriptionTemplate()
    const { mutateAsync: syncTemplate } = useSyncSubscriptionTemplate()

    if (template.templateType !== SUBSCRIPTION_TEMPLATE_TYPE.XRAY_JSON) {
        return null
    }

    const isBusy = action !== null
    const isSaving = action === 'save'
    const isSyncing = action === 'sync'
    const canSave = !isBusy && editorState.canSave
    const canSync = !isBusy && editorState.canSync

    const intervalOptions = REMOTE_TEMPLATE_UPDATE_INTERVAL_MINUTES.PRESETS.map((minutes) => ({
        value: String(minutes),
        label: t(INTERVAL_LABEL_KEYS[minutes])
    }))
    if (!intervalOptions.some((opt) => opt.value === String(intervalMinutes))) {
        intervalOptions.unshift({
            value: String(intervalMinutes),
            label: `${intervalMinutes} min`
        })
    }

    const runRemoteAction = async (nextAction: RemoteAction) => {
        const { queryKey } = QueryKeys.subscriptionTemplate.getSubscriptionTemplate({
            uuid: template.uuid
        })
        const query = { queryKey, exact: true } as const
        setAction(nextAction)
        try {
            // The PATCH takes the whole source. Re-read it before combining it with the draft.
            await queryClient.refetchQueries(query, { throwOnError: true })
            const current = queryClient.getQueryData<typeof template>(queryKey)
            if (!current || queryClient.getQueryState(queryKey)?.fetchStatus !== 'idle') return

            const latestSource = current.remoteSource
            const latestEditor = getRemoteTemplateEditorState(
                latestSource,
                draft,
                current.remoteStatus?.status
            )
            const sourceChanged =
                latestSource?.url !== source?.url ||
                latestSource?.updateIntervalMinutes !== source?.updateIntervalMinutes
            if (
                (source === null) !== (latestSource === null) ||
                (nextAction !== 'save' && sourceChanged)
            ) {
                notifications.show({
                    color: 'yellow',
                    message: t('remote-template.source-changed')
                })
                return
            }
            if (nextAction === 'save' && !latestEditor.canSave) return
            if (nextAction === 'sync' && !latestEditor.canSync) return

            try {
                if (nextAction === 'sync') {
                    const data = await syncTemplate({ route: { uuid: template.uuid } })
                    if (data.remoteStatus?.status === REMOTE_TEMPLATE_SYNC_STATUS.FAILED) {
                        notifications.show({
                            title: t('remote-template.sync-failed-title'),
                            message: data.remoteStatus.lastError ?? t('common.message.error'),
                            color: 'red'
                        })
                    } else if (
                        data.remoteStatus?.status === REMOTE_TEMPLATE_SYNC_STATUS.SYNCHRONIZED
                    ) {
                        notifications.show({
                            title: t('common.message.success'),
                            message: t('remote-template.sync-success'),
                            color: 'teal'
                        })
                    }
                } else {
                    await updateTemplate({
                        variables: {
                            uuid: template.uuid,
                            remoteSource:
                                nextAction === 'disable'
                                    ? null
                                    : {
                                          url: latestEditor.url.trim(),
                                          updateIntervalMinutes: latestEditor.intervalMinutes
                                      }
                        }
                    })
                }
            } finally {
                // Refetch after the mutation, even on a write conflict. A mutation response can
                // already be older than a completed poll, so don't write it to the detail cache.
                void queryClient.invalidateQueries({
                    queryKey: QueryKeys.subscriptionTemplate.getSubscriptionTemplates.queryKey
                })
                await queryClient.invalidateQueries({ ...query, refetchType: 'all' })
            }
            const refreshed = queryClient.getQueryState(queryKey)
            if (
                nextAction !== 'sync' &&
                refreshed?.status === 'success' &&
                refreshed.fetchStatus === 'idle'
            ) {
                onDraftChange({})
                setUrlError(null)
            }
        } catch {
            // The query and mutation hooks report request errors.
        } finally {
            setAction(null)
        }
    }

    const handleModeChange = (nextMode: string) => {
        if (isBusy || nextMode === mode) return
        setUrlError(null)

        if (nextMode === TEMPLATE_SOURCE_MODE.REMOTE) {
            onDraftChange({ ...draft, enableRemote: true })
        } else if (source !== null) {
            void runRemoteAction('disable')
        } else {
            onDraftChange({})
        }
    }

    const handleSaveRemote = () => {
        if (!canSave) return
        const validation = validateRemoteTemplateUrlClient(url)
        if (!validation.valid) {
            setUrlError({ url, message: t(`remote-template.validation.${validation.errorKey}`) })
            return
        }
        setUrlError(null)
        void runRemoteAction('save')
    }

    const formatTimestamp = (iso: string | null | undefined) => {
        if (!iso) return t('remote-template.never')
        return formatTimeUtil({
            time: iso,
            template: 'NUMERIC_DATETIME',
            language: i18n.language
        })
    }

    const remoteStatus = template.remoteStatus
    const displayStatus = remoteStatus
        ? isSyncing
            ? REMOTE_TEMPLATE_SYNC_STATUS.SYNCING
            : remoteStatus.status
        : null
    const statusMeta = displayStatus ? getRemoteStatusMeta(displayStatus) : null

    return (
        <Paper mb="sm" p="sm" withBorder>
            <Stack gap="sm">
                <Group justify="space-between" wrap="wrap">
                    <Text fw={500} size="sm">
                        {t('remote-template.source-label')}
                    </Text>

                    <SegmentedControl
                        data={[
                            {
                                label: t('remote-template.mode-manual'),
                                value: TEMPLATE_SOURCE_MODE.MANUAL
                            },
                            {
                                label: t('remote-template.mode-remote'),
                                value: TEMPLATE_SOURCE_MODE.REMOTE
                            }
                        ]}
                        disabled={isBusy}
                        onChange={handleModeChange}
                        size="xs"
                        value={mode}
                    />
                </Group>

                {hasUnsavedChanges && (!isRemoteMode || hasConflicts) && (
                    <Alert color="yellow" icon={<TbAlertTriangle size={18} />} variant="light">
                        <Stack align="flex-start" gap="xs">
                            <Text size="xs">
                                {t(
                                    isRemoteMode
                                        ? 'remote-template.settings-conflict'
                                        : 'remote-template.draft-in-manual'
                                )}
                            </Text>
                            <Button
                                disabled={isBusy}
                                onClick={() => {
                                    onDraftChange(
                                        isRemoteMode
                                            ? discardRemoteTemplateConflicts(source, draft)
                                            : {}
                                    )
                                    setUrlError(null)
                                }}
                                size="compact-xs"
                                variant="default"
                            >
                                {t(
                                    isRemoteMode
                                        ? 'remote-template.use-saved-values'
                                        : 'remote-template.discard-draft'
                                )}
                            </Button>
                        </Stack>
                    </Alert>
                )}

                {isRemoteMode && (
                    <Stack gap="sm">
                        <Alert color="yellow" icon={<TbShieldLock size={18} />} variant="light">
                            <Text size="xs">{t('remote-template.security-warning')}</Text>
                        </Alert>

                        <Grid gap="sm">
                            <Grid.Col span={{ base: 12, sm: 8 }}>
                                <TextInput
                                    disabled={isBusy}
                                    error={urlError?.url === url ? urlError.message : null}
                                    label={t('remote-template.url-label')}
                                    onChange={(event) => {
                                        onDraftChange(
                                            setRemoteTemplateDraftField(
                                                draft,
                                                'url',
                                                source?.url ?? null,
                                                event.currentTarget.value
                                            )
                                        )
                                        if (urlError) setUrlError(null)
                                    }}
                                    placeholder={t('remote-template.url-placeholder')}
                                    value={url}
                                />
                            </Grid.Col>

                            <Grid.Col span={{ base: 12, sm: 4 }}>
                                <Select
                                    allowDeselect={false}
                                    data={intervalOptions}
                                    disabled={isBusy}
                                    label={t('remote-template.interval-label')}
                                    onChange={(value) => {
                                        if (value) {
                                            onDraftChange(
                                                setRemoteTemplateDraftField(
                                                    draft,
                                                    'intervalMinutes',
                                                    source?.updateIntervalMinutes ?? null,
                                                    Number(value)
                                                )
                                            )
                                        }
                                    }}
                                    value={String(intervalMinutes)}
                                />
                            </Grid.Col>
                        </Grid>

                        {remoteStatus && statusMeta && (
                            <SimpleGrid cols={{ base: 1, xs: 2, md: 3, xl: 5 }} spacing="xs">
                                <Group gap="xs" wrap="wrap">
                                    <Text c="dimmed" size="xs">
                                        {t('remote-template.status-label')}:
                                    </Text>
                                    <Badge
                                        color={statusMeta.color}
                                        leftSection={
                                            displayStatus ===
                                            REMOTE_TEMPLATE_SYNC_STATUS.SYNCING ? (
                                                <Loader color="currentColor" size={10} />
                                            ) : undefined
                                        }
                                        size="sm"
                                        variant="light"
                                    >
                                        {t(statusMeta.labelKey)}
                                    </Badge>
                                </Group>

                                {(
                                    [
                                        [
                                            'remote-template.last-checked',
                                            remoteStatus.lastCheckedAt
                                        ],
                                        ['remote-template.last-synced', remoteStatus.lastSyncedAt],
                                        [
                                            'remote-template.last-updated',
                                            remoteStatus.lastContentUpdatedAt
                                        ],
                                        ['remote-template.next-sync', remoteStatus.nextSyncAt]
                                    ] as const
                                ).map(([labelKey, timestamp]) => (
                                    <Text c="dimmed" key={labelKey} size="xs">
                                        {t(labelKey)}:{' '}
                                        <Text
                                            c="var(--mantine-color-text)"
                                            component="span"
                                            fw={500}
                                            size="xs"
                                        >
                                            {formatTimestamp(timestamp)}
                                        </Text>
                                    </Text>
                                ))}
                            </SimpleGrid>
                        )}

                        {remoteStatus?.lastError && (
                            <Alert color="red" icon={<TbAlertTriangle size={18} />} variant="light">
                                <Text size="xs" style={{ overflowWrap: 'anywhere' }}>
                                    {remoteStatus.lastError}
                                </Text>
                            </Alert>
                        )}

                        <Group justify="space-between" wrap="wrap">
                            <Text c="dimmed" size="xs">
                                {t('remote-template.readonly-notice')}
                            </Text>

                            <Group gap="xs">
                                <Button
                                    disabled={!canSync}
                                    leftSection={<TbRefresh size={16} />}
                                    loading={isSyncing}
                                    onClick={() => canSync && void runRemoteAction('sync')}
                                    size="xs"
                                    variant="default"
                                >
                                    {t('remote-template.sync-now')}
                                </Button>

                                <Button
                                    color="teal"
                                    disabled={!canSave}
                                    leftSection={<PiFloppyDisk size={16} />}
                                    loading={isSaving}
                                    onClick={handleSaveRemote}
                                    size="xs"
                                    variant="soft"
                                >
                                    {t('common.action.save')}
                                </Button>
                            </Group>
                        </Group>
                    </Stack>
                )}
            </Stack>
        </Paper>
    )
}
