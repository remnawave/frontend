import { spawnSync } from 'node:child_process'
import { rmSync } from 'node:fs'
import path from 'node:path'
import { rolldown } from 'rolldown'

const rootDir = process.cwd()
const outDir = path.join(rootDir, '.test-dist')
const outFile = path.join(outDir, 'remote-template.test.cjs')

const aliasPlugin = {
    name: 'test-alias-and-css',
    resolveId(source) {
        if (source === 'color-hash') {
            return { id: '\0color-hash-stub' }
        }
        if (source.endsWith('.css')) {
            return { id: `\0css-stub:${source}` }
        }
        return null
    },
    load(id) {
        if (id === '\0color-hash-stub') {
            return {
                code: 'export default class ColorHash { hex() { return "#3b82f6"; } }',
                moduleType: 'js'
            }
        }
        if (id.startsWith('\0css-stub:')) {
            return {
                code: 'export default new Proxy({}, { get: (_, prop) => String(prop) });',
                moduleType: 'js'
            }
        }
        return null
    }
}

try {
    const bundle = await rolldown({
        input: path.join(rootDir, 'test', 'remote-template.test.tsx'),
        platform: 'node',
        external: [/^node:/],
        transform: {
            define: {
                __NODE_ENV__: '"test"',
                __DOMAIN_BACKEND__: '"http://localhost:3000"',
                __DOMAIN_OVERRIDE__: '"0"'
            }
        },
        resolve: {
            tsconfigFilename: path.join(rootDir, 'tsconfig.json'),
            alias: {
                '@shared': path.join(rootDir, 'src/shared'),
                '@entities': path.join(rootDir, 'src/entities'),
                '@features': path.join(rootDir, 'src/features'),
                '@widgets': path.join(rootDir, 'src/widgets'),
                '@pages': path.join(rootDir, 'src/pages'),
                '@public': path.join(rootDir, 'public')
            }
        },
        plugins: [aliasPlugin]
    })

    await bundle.write({
        file: outFile,
        format: 'cjs',
        banner: [
            'globalThis.window = globalThis.window || {',
            '  location: { origin: "http://localhost", href: "http://localhost/" },',
            '  matchMedia: () => ({ matches: false, media: "", onchange: null, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {}, dispatchEvent() { return false; } }),',
            '  addEventListener() {}, removeEventListener() {}, dispatchEvent() { return false; }',
            '};',
            'globalThis.localStorage = globalThis.localStorage || { getItem: () => null, setItem() {}, removeItem() {} };'
        ].join('\n')
    })
    await bundle.close()

    const result = spawnSync(process.execPath, ['--test', outFile], {
        stdio: 'inherit',
        cwd: rootDir
    })

    if (result.status !== 0) {
        process.exit(result.status ?? 1)
    }
} finally {
    rmSync(outDir, { recursive: true, force: true })
}
