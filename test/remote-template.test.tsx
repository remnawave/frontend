import {
    canTriggerManualSync,
    getRemoteStatusMeta,
    RemoteTemplateSettingsFeature,
    TEMPLATE_SOURCE_MODE,
    validateRemoteTemplateUrlClient
} from '@features/dashboard/subscription-templates/remote-template-settings'
import { TemplateEditorActionsFeature } from '@features/dashboard/subscription-templates/template-editor-actions'
import { MantineProvider } from '@mantine/core'
import {
    GetSubscriptionTemplateCommand,
    REMOTE_TEMPLATE_SYNC_STATUS,
    SUBSCRIPTION_TEMPLATE_TYPE,
    SyncSubscriptionTemplateCommand,
    UpdateSubscriptionTemplateCommand
} from '@remnawave/backend-contract'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { TemplatesCardWidget } from '@widgets/dashboard/templates/template-card/templates-card.widget'
import i18next from 'i18next'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, it } from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { I18nextProvider, initReactI18next } from 'react-i18next'
import { MemoryRouter } from 'react-router'

const enLocale = JSON.parse(
    readFileSync(path.resolve(process.cwd(), 'public/locales/en/remnawave.json'), 'utf8')
) as Record<string, unknown>

const i18nInstance = i18next.createInstance()
void i18nInstance.use(initReactI18next).init({
    lng: 'en',
    fallbackLng: 'en',
    resources: {
        en: { translation: enLocale }
    },
    interpolation: { escapeValue: false }
})

function setMatchMediaMatches(matches: boolean) {
    if (typeof globalThis.window === 'undefined') {
        ;(globalThis as unknown as { window: Record<string, unknown> }).window = {}
    }
    globalThis.window.matchMedia = () =>
        ({
            matches,
            media: '',
            onchange: null,
            addListener: () => {},
            removeListener: () => {},
            addEventListener: () => {},
            removeEventListener: () => {},
            dispatchEvent: () => false
        }) as unknown as MediaQueryList
}

function renderWithProviders(element: React.ReactElement, mobile = false): string {
    setMatchMediaMatches(mobile)
    const queryClient = new QueryClient({
        defaultOptions: { queries: { retry: false }, mutations: { retry: false } }
    })
    return renderToStaticMarkup(
        createElement(
            MemoryRouter,
            null,
            createElement(
                I18nextProvider,
                { i18n: i18nInstance },
                createElement(
                    QueryClientProvider,
                    { client: queryClient },
                    createElement(MantineProvider, null, element)
                )
            )
        )
    )
}

function makeTemplate(
    overrides: Partial<GetSubscriptionTemplateCommand.Response['response']> = {}
): GetSubscriptionTemplateCommand.Response['response'] {
    return {
        uuid: '11111111-1111-4111-8111-111111111111',
        viewPosition: 1,
        name: 'Default',
        tags: [],
        templateType: SUBSCRIPTION_TEMPLATE_TYPE.XRAY_JSON,
        templateJson: { outbounds: [{ tag: 'direct', protocol: 'freedom' }] },
        encodedTemplateYaml: null,
        remoteSource: null,
        remoteStatus: null,
        ...overrides
    }
}

describe('Remote subscription template frontend utils and components', () => {
    it('validates remote template URLs on the client', () => {
        assert.deepEqual(
            validateRemoteTemplateUrlClient(
                'https://github.com/DigneZzZ/routing/blob/main/v2ray/config-mobile.json'
            ),
            { valid: true }
        )
        assert.deepEqual(
            validateRemoteTemplateUrlClient(
                'https://raw.githubusercontent.com/DigneZzZ/routing/main/v2ray/config-mobile.json'
            ),
            { valid: true }
        )
        assert.deepEqual(validateRemoteTemplateUrlClient('   '), {
            valid: false,
            errorKey: 'url-required'
        })
        assert.deepEqual(validateRemoteTemplateUrlClient('http://example.com/a.json'), {
            valid: false,
            errorKey: 'url-https-only'
        })
        assert.deepEqual(validateRemoteTemplateUrlClient('https://user:pass@example.com/a.json'), {
            valid: false,
            errorKey: 'url-no-credentials'
        })
        assert.deepEqual(validateRemoteTemplateUrlClient('https://localhost/a.json'), {
            valid: false,
            errorKey: 'url-blocked-host'
        })
        assert.deepEqual(validateRemoteTemplateUrlClient('https://192.168.1.10/a.json'), {
            valid: false,
            errorKey: 'url-blocked-host'
        })
        assert.deepEqual(validateRemoteTemplateUrlClient('https://[fe85::1]/a.json'), {
            valid: false,
            errorKey: 'url-blocked-host'
        })
    })

    it('maps sync statuses and enforces manual sync action guards', () => {
        assert.equal(getRemoteStatusMeta(REMOTE_TEMPLATE_SYNC_STATUS.SYNCHRONIZED).color, 'teal')
        assert.equal(getRemoteStatusMeta(REMOTE_TEMPLATE_SYNC_STATUS.FAILED).color, 'red')
        assert.equal(getRemoteStatusMeta(REMOTE_TEMPLATE_SYNC_STATUS.SYNCING).color, 'blue')
        assert.equal(getRemoteStatusMeta(REMOTE_TEMPLATE_SYNC_STATUS.PENDING).color, 'gray')

        assert.equal(
            canTriggerManualSync({
                hasSavedRemoteSource: true,
                hasUnsavedChanges: false,
                isSaving: false,
                isSyncing: false,
                status: REMOTE_TEMPLATE_SYNC_STATUS.SYNCHRONIZED
            }),
            true
        )
        assert.equal(
            canTriggerManualSync({
                hasSavedRemoteSource: false,
                hasUnsavedChanges: true,
                isSaving: false,
                isSyncing: false,
                status: REMOTE_TEMPLATE_SYNC_STATUS.PENDING
            }),
            false
        )
        assert.equal(
            canTriggerManualSync({
                hasSavedRemoteSource: true,
                hasUnsavedChanges: false,
                isSaving: false,
                isSyncing: false,
                status: REMOTE_TEMPLATE_SYNC_STATUS.SYNCING
            }),
            false
        )
    })

    it('contains all required translation keys in en/remnawave.json', () => {
        const remoteDict = enLocale['remote-template'] as Record<string, unknown>
        assert.ok(remoteDict)
        assert.equal(
            remoteDict['security-warning'],
            'Remote templates are controlled by an external source. Changes to this source may affect DNS, routing and other client settings. Only use sources you trust.'
        )
        for (const key of [
            'source-label',
            'mode-manual',
            'mode-remote',
            'url-label',
            'interval-label',
            'sync-now',
            'status-pending',
            'status-syncing',
            'status-synchronized',
            'status-failed',
            'card-badge'
        ]) {
            assert.equal(typeof remoteDict[key], 'string', `Missing translation key ${key}`)
        }
    })

    it('validates contract schemas for update and sync commands', () => {
        assert.equal(
            UpdateSubscriptionTemplateCommand.RequestBodySchema.safeParse({
                uuid: '11111111-1111-4111-8111-111111111111',
                remoteSource: {
                    url: 'https://github.com/DigneZzZ/routing/blob/main/v2ray/config-mobile.json',
                    updateIntervalMinutes: 360
                }
            }).success,
            true
        )
        assert.equal(
            UpdateSubscriptionTemplateCommand.RequestBodySchema.safeParse({
                uuid: '11111111-1111-4111-8111-111111111111',
                remoteSource: null
            }).success,
            true
        )
        assert.equal(
            SyncSubscriptionTemplateCommand.ResponseSchema.safeParse({
                response: makeTemplate({
                    remoteSource: {
                        url: 'https://github.com/DigneZzZ/routing/blob/main/v2ray/config-mobile.json',
                        updateIntervalMinutes: 360
                    },
                    remoteStatus: {
                        status: REMOTE_TEMPLATE_SYNC_STATUS.SYNCHRONIZED,
                        lastCheckedAt: '2026-12-10T12:00:00.000Z',
                        lastSyncedAt: '2026-12-10T12:00:00.000Z',
                        lastContentUpdatedAt: '2026-12-10T12:00:00.000Z',
                        nextSyncAt: '2026-12-10T18:00:00.000Z',
                        lastError: null
                    }
                })
            }).success,
            true
        )
    })

    it('renders RemoteTemplateSettingsFeature across all 4 statuses, custom intervals, mobile layout, and hides for non-XRAY types', () => {
        const manualHtml = renderWithProviders(
            createElement(RemoteTemplateSettingsFeature, {
                mode: TEMPLATE_SOURCE_MODE.MANUAL,
                onModeChange: () => {},
                template: makeTemplate()
            })
        )
        assert.match(manualHtml, /Manual Editor/)
        assert.match(manualHtml, /Remote URL/)
        assert.doesNotMatch(manualHtml, /Remote template URL/)

        for (const [status, expectedLabel] of [
            [REMOTE_TEMPLATE_SYNC_STATUS.PENDING, 'Pending'],
            [REMOTE_TEMPLATE_SYNC_STATUS.SYNCING, 'Syncing'],
            [REMOTE_TEMPLATE_SYNC_STATUS.SYNCHRONIZED, 'Synchronized'],
            [REMOTE_TEMPLATE_SYNC_STATUS.FAILED, 'Failed']
        ] as const) {
            const html = renderWithProviders(
                createElement(RemoteTemplateSettingsFeature, {
                    mode: TEMPLATE_SOURCE_MODE.REMOTE,
                    onModeChange: () => {},
                    template: makeTemplate({
                        remoteSource: {
                            url: 'https://github.com/DigneZzZ/routing/blob/main/v2ray/config-mobile.json',
                            updateIntervalMinutes: 45
                        },
                        remoteStatus: {
                            status,
                            lastCheckedAt: null,
                            lastSyncedAt: null,
                            lastContentUpdatedAt: null,
                            nextSyncAt: '2026-12-10T18:00:00.000Z',
                            lastError:
                                status === REMOTE_TEMPLATE_SYNC_STATUS.FAILED
                                    ? 'Remote server responded with HTTP 404'
                                    : null
                        }
                    })
                }),
                true
            )
            assert.match(html, /Only use sources you trust/)
            assert.match(html, new RegExp(expectedLabel))
            assert.match(html, /Never/)
            assert.match(html, /45 min/)
            if (status === REMOTE_TEMPLATE_SYNC_STATUS.FAILED) {
                assert.match(html, /Remote server responded with HTTP 404/)
            }
        }

        const singboxHtml = renderWithProviders(
            createElement(RemoteTemplateSettingsFeature, {
                mode: TEMPLATE_SOURCE_MODE.MANUAL,
                onModeChange: () => {},
                template: makeTemplate({ templateType: SUBSCRIPTION_TEMPLATE_TYPE.SINGBOX })
            })
        )
        assert.equal(singboxHtml.replace(/<style[\s\S]*?<\/style>/g, ''), '')
    })

    it('disables manual Save and Format buttons specifically in remote mode and renders Remote badge on template cards', () => {
        const editorRef = { current: null }

        const manualActionsHtml = renderWithProviders(
            createElement(TemplateEditorActionsFeature, {
                editorRef,
                editorType: 'json',
                isRemoteMode: false,
                template: makeTemplate()
            })
        )
        const manualSaveBtn = /<button[^>]*>[\s\S]*?Save[\s\S]*?<\/button>/.exec(manualActionsHtml)
        assert.ok(manualSaveBtn)
        assert.doesNotMatch(manualSaveBtn[0], /\sdisabled(?:=""|\s|>)/)

        const remoteActionsHtml = renderWithProviders(
            createElement(TemplateEditorActionsFeature, {
                editorRef,
                editorType: 'json',
                isRemoteMode: true,
                template: makeTemplate()
            }),
            true
        )
        const remoteSaveBtn = /<button[^>]*>[\s\S]*?Save[\s\S]*?<\/button>/.exec(remoteActionsHtml)
        const remoteFormatBtn = /<button[^>]*>[\s\S]*?Format[\s\S]*?<\/button>/.exec(
            remoteActionsHtml
        )
        assert.ok(remoteSaveBtn)
        assert.ok(remoteFormatBtn)
        assert.match(remoteSaveBtn[0], /disabled=""/)
        assert.match(remoteFormatBtn[0], /disabled=""/)

        const remoteCardHtml = renderWithProviders(
            createElement(TemplatesCardWidget, {
                handleDeleteTemplate: () => {},
                template: makeTemplate({
                    remoteSource: {
                        url: 'https://github.com/DigneZzZ/routing/blob/main/v2ray/config-mobile.json',
                        updateIntervalMinutes: 360
                    },
                    remoteStatus: {
                        status: REMOTE_TEMPLATE_SYNC_STATUS.SYNCHRONIZED,
                        lastCheckedAt: null,
                        lastSyncedAt: null,
                        lastContentUpdatedAt: null,
                        nextSyncAt: null,
                        lastError: null
                    }
                }),
                themeLogo: createElement('span', null, 'X')
            })
        )
        assert.match(remoteCardHtml, /Remote/)

        const manualCardHtml = renderWithProviders(
            createElement(TemplatesCardWidget, {
                handleDeleteTemplate: () => {},
                template: makeTemplate(),
                themeLogo: createElement('span', null, 'X')
            })
        )
        assert.doesNotMatch(manualCardHtml, /Remote/)
    })
})
