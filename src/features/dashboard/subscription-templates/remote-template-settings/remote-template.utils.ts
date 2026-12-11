import {
    GetSubscriptionTemplateCommand,
    REMOTE_TEMPLATE_SYNC_STATUS,
    REMOTE_TEMPLATE_UPDATE_INTERVAL_MINUTES,
    TRemoteTemplateSyncStatus
} from '@remnawave/backend-contract'

export const TEMPLATE_SOURCE_MODE = {
    MANUAL: 'manual',
    REMOTE: 'remote'
} as const

type SavedRemoteSource = GetSubscriptionTemplateCommand.Response['response']['remoteSource']

interface DraftField<T> {
    base: T | null
    value: T
}

interface RemoteTemplateFields {
    intervalMinutes: number
    url: string
}

export type RemoteTemplateDraft = {
    [K in keyof RemoteTemplateFields]?: DraftField<RemoteTemplateFields[K]>
} & { enableRemote?: true }

export function setRemoteTemplateDraftField<K extends keyof RemoteTemplateFields>(
    draft: RemoteTemplateDraft,
    field: K,
    saved: RemoteTemplateFields[K] | null,
    value: RemoteTemplateFields[K]
): RemoteTemplateDraft {
    return { ...draft, [field]: { base: draft[field] ? draft[field].base : saved, value } }
}

export function discardRemoteTemplateConflicts(
    source: SavedRemoteSource,
    draft: RemoteTemplateDraft
): RemoteTemplateDraft {
    return {
        ...draft,
        url: draft.url?.base === (source?.url ?? null) ? draft.url : undefined,
        intervalMinutes:
            draft.intervalMinutes?.base === (source?.updateIntervalMinutes ?? null)
                ? draft.intervalMinutes
                : undefined
    }
}

export function getRemoteTemplateEditorState(
    source: SavedRemoteSource,
    draft: RemoteTemplateDraft,
    status?: TRemoteTemplateSyncStatus | null
) {
    const savedUrl = source?.url ?? null
    const savedInterval = source?.updateIntervalMinutes ?? null
    const urlDraft =
        draft.url?.value.trim() === (savedUrl ?? '') && (source !== null || draft.url.base === null)
            ? undefined
            : draft.url
    const intervalDraft =
        draft.intervalMinutes?.value ===
            (savedInterval ?? REMOTE_TEMPLATE_UPDATE_INTERVAL_MINUTES.DEFAULT) &&
        (source !== null || draft.intervalMinutes.base === null)
            ? undefined
            : draft.intervalMinutes
    const enableRemote = source ? undefined : draft.enableRemote

    // Once a value is saved, a later poll must not bring its old draft back.
    const nextDraft =
        urlDraft === draft.url &&
        intervalDraft === draft.intervalMinutes &&
        enableRemote === draft.enableRemote
            ? draft
            : { url: urlDraft, intervalMinutes: intervalDraft, enableRemote }
    const isRemoteMode = source !== null || enableRemote === true
    const hasFieldEdits = urlDraft !== undefined || intervalDraft !== undefined
    const hasUnsavedChanges = hasFieldEdits || enableRemote === true
    const hasConflicts =
        (urlDraft !== undefined && urlDraft.base !== savedUrl) ||
        (intervalDraft !== undefined && intervalDraft.base !== savedInterval)

    return {
        draft: nextDraft,
        isRemoteMode,
        url: urlDraft?.value ?? savedUrl ?? '',
        intervalMinutes:
            intervalDraft?.value ??
            savedInterval ??
            REMOTE_TEMPLATE_UPDATE_INTERVAL_MINUTES.DEFAULT,
        hasUnsavedChanges,
        hasConflicts,
        canSave: isRemoteMode && hasUnsavedChanges && !hasConflicts,
        canSync: canTriggerManualSync({
            hasSavedRemoteSource: source !== null,
            hasUnsavedChanges,
            isSaving: false,
            isSyncing: false,
            status
        })
    }
}

export type RemoteUrlClientValidationError =
    | 'url-required'
    | 'url-https-only'
    | 'url-no-credentials'
    | 'url-invalid'
    | 'url-blocked-host'

export type RemoteUrlClientValidationResult =
    | { valid: true }
    | { valid: false; errorKey: RemoteUrlClientValidationError }

const BLOCKED_HOSTNAMES = new Set([
    'localhost',
    'localhost.localdomain',
    'ip6-localhost',
    'ip6-loopback',
    'metadata.google.internal',
    'metadata.goog',
    'metadata',
    'instance-data'
])

const BLOCKED_SUFFIXES = ['.localhost', '.local', '.internal', '.localdomain', '.home.arpa']

function isPrivateOrLocalIpLiteral(bareHost: string): boolean {
    if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(bareHost)) {
        const [a, b] = bareHost.split('.').map(Number)
        return (
            a === 0 ||
            a === 10 ||
            a === 127 ||
            (a === 100 && b >= 64 && b <= 127) ||
            (a === 169 && b === 254) ||
            (a === 172 && b >= 16 && b <= 31) ||
            (a === 192 && b === 168) ||
            a >= 224
        )
    }

    if (bareHost.includes(':')) {
        const lower = bareHost.toLowerCase()
        return (
            lower === '::' ||
            lower === '::1' ||
            /^fe[89ab][0-9a-f]:/.test(lower) ||
            lower.startsWith('fc') ||
            lower.startsWith('fd') ||
            lower.startsWith('ff') ||
            lower.startsWith('::ffff:')
        )
    }

    return false
}

export function validateRemoteTemplateUrlClient(rawUrl: string): RemoteUrlClientValidationResult {
    const trimmed = rawUrl.trim()
    if (!trimmed) return { valid: false, errorKey: 'url-required' }
    if (trimmed.length > 2048) return { valid: false, errorKey: 'url-invalid' }

    let parsed: URL
    try {
        parsed = new URL(trimmed)
    } catch {
        return { valid: false, errorKey: 'url-invalid' }
    }

    if (parsed.protocol !== 'https:') return { valid: false, errorKey: 'url-https-only' }
    if (parsed.username !== '' || parsed.password !== '') {
        return { valid: false, errorKey: 'url-no-credentials' }
    }

    const bareHost = parsed.hostname
        .toLowerCase()
        .replace(/\.+$/, '')
        .replace(/^\[(.*)\]$/, '$1')

    if (!bareHost) return { valid: false, errorKey: 'url-invalid' }

    if (
        BLOCKED_HOSTNAMES.has(bareHost) ||
        BLOCKED_SUFFIXES.some((suffix) => bareHost.endsWith(suffix)) ||
        isPrivateOrLocalIpLiteral(bareHost)
    ) {
        return { valid: false, errorKey: 'url-blocked-host' }
    }

    return { valid: true }
}

export function getRemoteStatusMeta(status: TRemoteTemplateSyncStatus): {
    color: string
    labelKey:
        | 'remote-template.status-pending'
        | 'remote-template.status-syncing'
        | 'remote-template.status-synchronized'
        | 'remote-template.status-failed'
} {
    switch (status) {
        case REMOTE_TEMPLATE_SYNC_STATUS.SYNCHRONIZED:
            return { color: 'teal', labelKey: 'remote-template.status-synchronized' }
        case REMOTE_TEMPLATE_SYNC_STATUS.SYNCING:
            return { color: 'blue', labelKey: 'remote-template.status-syncing' }
        case REMOTE_TEMPLATE_SYNC_STATUS.FAILED:
            return { color: 'red', labelKey: 'remote-template.status-failed' }
        case REMOTE_TEMPLATE_SYNC_STATUS.PENDING:
        default:
            return { color: 'gray', labelKey: 'remote-template.status-pending' }
    }
}

export function canTriggerManualSync(params: {
    hasSavedRemoteSource: boolean
    hasUnsavedChanges: boolean
    isSaving: boolean
    isSyncing: boolean
    status: TRemoteTemplateSyncStatus | null | undefined
}): boolean {
    return (
        params.hasSavedRemoteSource &&
        !params.hasUnsavedChanges &&
        !params.isSaving &&
        !params.isSyncing &&
        params.status !== REMOTE_TEMPLATE_SYNC_STATUS.SYNCING
    )
}
