import isEqual from 'lodash/isEqual'

interface EditorContentState {
    draft?: string
    isRemoteMode: boolean
    savedText: string
}

function matchesSavedJson(draft: string, savedText: string): boolean {
    try {
        return isEqual(JSON.parse(draft), JSON.parse(savedText))
    } catch {
        // An incomplete JSON document is still a local edit.
        return false
    }
}

export function reconcileXrayJsonEditorContent(
    previous: EditorContentState,
    currentText: string,
    savedText: string,
    isRemoteMode: boolean
): { state: EditorContentState; value: string } {
    let draft = previous.isRemoteMode ? previous.draft : undefined
    if (!previous.isRemoteMode && currentText !== previous.savedText) {
        draft = currentText
    }

    if (
        draft !== undefined &&
        (draft === savedText ||
            (previous.savedText !== savedText && matchesSavedJson(draft, savedText)))
    ) {
        draft = undefined
    }

    return {
        state: { draft, isRemoteMode, savedText },
        value: isRemoteMode ? savedText : (draft ?? savedText)
    }
}
