import {
    REMOTE_TEMPLATE_SYNC_STATUS,
    REMOTE_TEMPLATE_UPDATE_INTERVAL_MINUTES,
    TRemoteTemplateSyncStatus
} from '@remnawave/backend-contract'

export const TEMPLATE_SOURCE_MODE = {
    MANUAL: 'manual',
    REMOTE: 'remote'
} as const

export type TTemplateSourceMode = (typeof TEMPLATE_SOURCE_MODE)[keyof typeof TEMPLATE_SOURCE_MODE]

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
        const octets = bareHost.split('.').map(Number)
        if (octets.some((n) => Number.isNaN(n) || n > 255)) return true
        const [a, b, c] = octets
        if (a === 0 || a === 10 || a === 127) return true
        if (a === 100 && b >= 64 && b <= 127) return true
        if (a === 169 && b === 254) return true
        if (a === 172 && b >= 16 && b <= 31) return true
        if (a === 192 && b === 0 && (c === 0 || c === 2)) return true
        if (a === 192 && b === 168) return true
        if (a === 198 && (b === 18 || b === 19)) return true
        if (a >= 224) return true
        return false
    }

    if (bareHost.includes(':')) {
        const lower = bareHost.toLowerCase()
        if (
            lower === '::' ||
            lower === '::1' ||
            /^fe[89ab][0-9a-f]:/.test(lower) ||
            lower.startsWith('fc') ||
            lower.startsWith('fd') ||
            lower.startsWith('ff') ||
            lower.startsWith('::ffff:') ||
            lower.startsWith('2002:') ||
            lower.startsWith('2001:db8:') ||
            lower.startsWith('2001:0db8:') ||
            lower.startsWith('64:ff9b:')
        ) {
            return true
        }
    }

    return false
}

export function validateRemoteTemplateUrlClient(rawUrl: string): RemoteUrlClientValidationResult {
    const trimmed = rawUrl.trim()
    if (!trimmed) {
        return { valid: false, errorKey: 'url-required' }
    }

    if (trimmed.length > 2048) {
        return { valid: false, errorKey: 'url-invalid' }
    }

    let parsed: URL
    try {
        parsed = new URL(trimmed)
    } catch {
        return { valid: false, errorKey: 'url-invalid' }
    }

    if (parsed.protocol !== 'https:') {
        return { valid: false, errorKey: 'url-https-only' }
    }

    if (parsed.username !== '' || parsed.password !== '') {
        return { valid: false, errorKey: 'url-no-credentials' }
    }

    const bareHost = parsed.hostname
        .toLowerCase()
        .replace(/\.+$/, '')
        .replace(/^\[(.*)\]$/, '$1')

    if (!bareHost) {
        return { valid: false, errorKey: 'url-invalid' }
    }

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

export const REMOTE_INTERVAL_PRESET_MINUTES = REMOTE_TEMPLATE_UPDATE_INTERVAL_MINUTES.PRESETS

export function canTriggerManualSync(params: {
    hasSavedRemoteSource: boolean
    hasUnsavedChanges: boolean
    isSaving: boolean
    isSyncing: boolean
    status: TRemoteTemplateSyncStatus | null | undefined
}): boolean {
    if (!params.hasSavedRemoteSource) return false
    if (params.hasUnsavedChanges) return false
    if (params.isSaving || params.isSyncing) return false
    if (params.status === REMOTE_TEMPLATE_SYNC_STATUS.SYNCING) return false
    return true
}
