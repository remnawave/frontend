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
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { PiFloppyDisk } from 'react-icons/pi'
import { TbAlertTriangle, TbRefresh, TbShieldLock } from 'react-icons/tb'

import { queryClient } from '@shared/api'
import {
    QueryKeys,
    useSyncSubscriptionTemplate,
    useUpdateSubscriptionTemplate
} from '@shared/api/hooks'
import { formatTimeUtil } from '@shared/utils/time-utils'

import {
    canTriggerManualSync,
    getRemoteStatusMeta,
    TEMPLATE_SOURCE_MODE,
    TTemplateSourceMode,
    validateRemoteTemplateUrlClient
} from './remote-template.utils'

interface RemoteTemplateSettingsProps {
    mode: TTemplateSourceMode
    onModeChange: (mode: TTemplateSourceMode) => void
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

function updateTemplateCaches(data: GetSubscriptionTemplateCommand.Response['response']) {
    queryClient.setQueryData(
        QueryKeys.subscriptionTemplate.getSubscriptionTemplate({ uuid: data.uuid }).queryKey,
        data
    )
    queryClient.invalidateQueries({
        queryKey: QueryKeys.subscriptionTemplate.getSubscriptionTemplates.queryKey
    })
}

export function RemoteTemplateSettingsFeature(props: RemoteTemplateSettingsProps) {
    const { mode, onModeChange, template } = props
    const { i18n, t } = useTranslation()

    const savedUrl = template.remoteSource?.url ?? ''
    const savedInterval =
        template.remoteSource?.updateIntervalMinutes ??
        REMOTE_TEMPLATE_UPDATE_INTERVAL_MINUTES.DEFAULT

    const [url, setUrl] = useState(savedUrl)
    const [intervalMinutes, setIntervalMinutes] = useState<string>(String(savedInterval))
    const [urlError, setUrlError] = useState<string | null>(null)

    const { mutate: saveRemoteConfig, isPending: isSaving } = useUpdateSubscriptionTemplate({
        mutationFns: {
            onSuccess: (data) => {
                updateTemplateCaches(data)
                setUrl(data.remoteSource?.url ?? '')
                setIntervalMinutes(
                    String(
                        data.remoteSource?.updateIntervalMinutes ??
                            REMOTE_TEMPLATE_UPDATE_INTERVAL_MINUTES.DEFAULT
                    )
                )
                setUrlError(null)
            }
        }
    })

    const { mutate: disableRemoteMode, isPending: isSwitchingToManual } =
        useUpdateSubscriptionTemplate({
            mutationFns: {
                onSuccess: (data) => {
                    updateTemplateCaches(data)
                    setUrl('')
                    setIntervalMinutes(String(REMOTE_TEMPLATE_UPDATE_INTERVAL_MINUTES.DEFAULT))
                    setUrlError(null)
                    onModeChange(TEMPLATE_SOURCE_MODE.MANUAL)
                }
            }
        })

    const { mutate: syncTemplate, isPending: isSyncing } = useSyncSubscriptionTemplate({
        mutationFns: {
            onSuccess: (data) => {
                updateTemplateCaches(data)
                if (data.remoteStatus?.status === REMOTE_TEMPLATE_SYNC_STATUS.FAILED) {
                    notifications.show({
                        title: t('remote-template.sync-failed-title'),
                        message: data.remoteStatus.lastError ?? t('common.message.error'),
                        color: 'red'
                    })
                } else if (data.remoteStatus?.status === REMOTE_TEMPLATE_SYNC_STATUS.SYNCHRONIZED) {
                    notifications.show({
                        title: t('common.message.success'),
                        message: t('remote-template.sync-success'),
                        color: 'teal'
                    })
                }
            }
        }
    })

    if (template.templateType !== SUBSCRIPTION_TEMPLATE_TYPE.XRAY_JSON) {
        return null
    }

    const isBusy = isSwitchingToManual || isSaving || isSyncing
    const parsedInterval = Number(intervalMinutes)
    const hasUnsavedChanges =
        url.trim() !== savedUrl ||
        parsedInterval !== savedInterval ||
        template.remoteSource === null

    const intervalOptions = REMOTE_TEMPLATE_UPDATE_INTERVAL_MINUTES.PRESETS.map((minutes) => ({
        value: String(minutes),
        label: t(INTERVAL_LABEL_KEYS[minutes])
    }))
    if (!intervalOptions.some((opt) => opt.value === String(savedInterval))) {
        intervalOptions.unshift({
            value: String(savedInterval),
            label: `${savedInterval} min`
        })
    }

    const handleModeChange = (nextValue: string) => {
        if (isBusy) return
        const nextMode = nextValue as TTemplateSourceMode
        if (nextMode === mode) return

        if (nextMode === TEMPLATE_SOURCE_MODE.MANUAL && template.remoteSource !== null) {
            disableRemoteMode({
                variables: {
                    uuid: template.uuid,
                    remoteSource: null
                }
            })
            return
        }

        onModeChange(nextMode)
    }

    const handleSaveRemote = () => {
        if (isBusy || !hasUnsavedChanges) return
        const validation = validateRemoteTemplateUrlClient(url)
        if (!validation.valid) {
            setUrlError(t(`remote-template.validation.${validation.errorKey}`))
            return
        }
        setUrlError(null)

        saveRemoteConfig({
            variables: {
                uuid: template.uuid,
                remoteSource: {
                    url: url.trim(),
                    updateIntervalMinutes: Number.isFinite(parsedInterval)
                        ? parsedInterval
                        : REMOTE_TEMPLATE_UPDATE_INTERVAL_MINUTES.DEFAULT
                }
            }
        })
    }

    const handleSyncNow = () => {
        if (
            isBusy ||
            !canTriggerManualSync({
                hasSavedRemoteSource: template.remoteSource !== null,
                hasUnsavedChanges,
                isSaving,
                isSyncing,
                status: template.remoteStatus?.status
            })
        ) {
            return
        }

        syncTemplate({
            route: { uuid: template.uuid }
        })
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
    const isSyncDisabled =
        isSwitchingToManual ||
        !canTriggerManualSync({
            hasSavedRemoteSource: template.remoteSource !== null,
            hasUnsavedChanges,
            isSaving,
            isSyncing,
            status: remoteStatus?.status
        })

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

                {mode === TEMPLATE_SOURCE_MODE.REMOTE && (
                    <Stack gap="sm">
                        <Alert color="yellow" icon={<TbShieldLock size={18} />} variant="light">
                            <Text size="xs">{t('remote-template.security-warning')}</Text>
                        </Alert>

                        <Grid gap="sm">
                            <Grid.Col span={{ base: 12, sm: 8 }}>
                                <TextInput
                                    disabled={isBusy}
                                    error={urlError}
                                    label={t('remote-template.url-label')}
                                    onChange={(event) => {
                                        setUrl(event.currentTarget.value)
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
                                        if (value) setIntervalMinutes(value)
                                    }}
                                    value={intervalMinutes}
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

                                <Text c="dimmed" size="xs">
                                    {t('remote-template.last-checked')}:{' '}
                                    <Text
                                        component="span"
                                        c="var(--mantine-color-text)"
                                        fw={500}
                                        size="xs"
                                    >
                                        {formatTimestamp(remoteStatus.lastCheckedAt)}
                                    </Text>
                                </Text>

                                <Text c="dimmed" size="xs">
                                    {t('remote-template.last-synced')}:{' '}
                                    <Text
                                        component="span"
                                        c="var(--mantine-color-text)"
                                        fw={500}
                                        size="xs"
                                    >
                                        {formatTimestamp(remoteStatus.lastSyncedAt)}
                                    </Text>
                                </Text>

                                <Text c="dimmed" size="xs">
                                    {t('remote-template.last-updated')}:{' '}
                                    <Text
                                        component="span"
                                        c="var(--mantine-color-text)"
                                        fw={500}
                                        size="xs"
                                    >
                                        {formatTimestamp(remoteStatus.lastContentUpdatedAt)}
                                    </Text>
                                </Text>

                                <Text c="dimmed" size="xs">
                                    {t('remote-template.next-sync')}:{' '}
                                    <Text
                                        component="span"
                                        c="var(--mantine-color-text)"
                                        fw={500}
                                        size="xs"
                                    >
                                        {formatTimestamp(remoteStatus.nextSyncAt)}
                                    </Text>
                                </Text>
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
                                    disabled={isSyncDisabled}
                                    leftSection={<TbRefresh size={16} />}
                                    loading={isSyncing}
                                    onClick={handleSyncNow}
                                    size="xs"
                                    variant="default"
                                >
                                    {t('remote-template.sync-now')}
                                </Button>

                                <Button
                                    color="teal"
                                    disabled={isBusy || !hasUnsavedChanges}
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
