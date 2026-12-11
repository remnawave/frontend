import {
    GetSubscriptionTemplateCommand,
    REMOTE_TEMPLATE_SYNC_STATUS,
    SUBSCRIPTION_TEMPLATE_TYPE,
    TSubscriptionTemplateType
} from '@remnawave/backend-contract'
import { useEffect, useRef } from 'react'
import { useNavigate, useParams } from 'react-router'

import { queryClient } from '@shared/api'
import { QueryKeys, useGetHosts, useGetSubscriptionTemplate } from '@shared/api/hooks'
import { ROUTES } from '@shared/constants'
import { LoadingScreen } from '@shared/ui'
import { sToMs } from '@shared/utils/time-utils'

import { TemplateEditorPageComponent } from '../components/template-editor-page.component.'

export function TemplateEditorPageConnector() {
    const { type, uuid } = useParams()
    const navigate = useNavigate()

    const { data: template, isLoading: isTemplateLoading } = useGetSubscriptionTemplate({
        route: {
            uuid: uuid as string
        },
        rQueryParams: {
            enabled: !!uuid,
            refetchInterval: (query) => {
                const data = query.state.data as
                    | GetSubscriptionTemplateCommand.Response['response']
                    | undefined
                const status = data?.remoteStatus?.status
                if (
                    status === REMOTE_TEMPLATE_SYNC_STATUS.PENDING ||
                    status === REMOTE_TEMPLATE_SYNC_STATUS.SYNCING
                ) {
                    return sToMs(5)
                }
                return data?.templateType === SUBSCRIPTION_TEMPLATE_TYPE.XRAY_JSON
                    ? sToMs(30)
                    : false
            }
        }
    })

    const { data: hosts, isLoading: isHostsLoading } = useGetHosts()

    const prevStatusRef = useRef<string | null | undefined>(undefined)
    const currentStatus = template?.remoteStatus?.status ?? null

    useEffect(() => {
        const prev = prevStatusRef.current
        prevStatusRef.current = currentStatus
        if (
            (prev === REMOTE_TEMPLATE_SYNC_STATUS.PENDING ||
                prev === REMOTE_TEMPLATE_SYNC_STATUS.SYNCING) &&
            currentStatus !== prev
        ) {
            queryClient.invalidateQueries({
                queryKey: QueryKeys.subscriptionTemplate.getSubscriptionTemplates.queryKey
            })
        }
    }, [currentStatus])

    if (isTemplateLoading || isHostsLoading || !template || !hosts) {
        return <LoadingScreen text="Loading template..." />
    }

    let title: string
    let editorType: 'json' | 'yaml'

    switch (type as TSubscriptionTemplateType) {
        case SUBSCRIPTION_TEMPLATE_TYPE.CLASH:
            title = 'Clash'
            editorType = 'yaml'
            break
        case SUBSCRIPTION_TEMPLATE_TYPE.MIHOMO:
            title = 'Mihomo'
            editorType = 'yaml'
            break
        case SUBSCRIPTION_TEMPLATE_TYPE.SINGBOX:
            title = 'Singbox'
            editorType = 'json'
            break
        case SUBSCRIPTION_TEMPLATE_TYPE.STASH:
            title = 'Stash'
            editorType = 'yaml'
            break
        case SUBSCRIPTION_TEMPLATE_TYPE.XRAY_JSON:
            title = 'Xray JSON'
            editorType = 'json'
            break
        default:
            navigate(ROUTES.DASHBOARD.HOME, { replace: true })
            return null
    }

    if (!type) {
        navigate(ROUTES.DASHBOARD.HOME, { replace: true })
        return null
    }

    return (
        <TemplateEditorPageComponent
            editorType={editorType}
            hosts={hosts}
            template={template}
            title={title}
        />
    )
}
