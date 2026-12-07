import type { GetSnippetsCommand } from '@remnawave/backend-contract'

export const xraySnippetReference = (
    snippets: GetSnippetsCommand.Response['response']['snippets']
) => ({
    name: 'snippet',
    title: 'Remnawave Snippets',
    type: 'string',
    enum: snippets.map(({ name }) => name),
    markdownEnumDescriptions: snippets.map(({ snippet }) =>
        ['', '```json', JSON.stringify(snippet, null, 1).slice(2, -2), '```', '', '---', ''].join(
            '\n'
        )
    ),
    minLength: 2,
    maxLength: 255,
    pattern: '^[A-Za-z0-9_ -]+(/[A-Za-z0-9_ -]+)*$',
    patternErrorMessage:
        'Snippet name can only contain letters, numbers, spaces, _ and -. Use / to nest, but not at the start or end and never doubled.'
})
