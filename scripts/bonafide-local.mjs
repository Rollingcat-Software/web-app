/**
 * Runs the authors' bona fide session page on this computer: `npm run bonafide`.
 *
 * Builds the production page (the same bundle and security policy the public site
 * gets, not the dev server) and serves it on the loopback address only. No backend,
 * no `.env` file and no ONNX model download: the page needs none of them. Ctrl+C
 * stops it. See docs/BONAFIDE_TRIAL.md, "Run it on your own computer".
 */
import { execFileSync } from 'node:child_process'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build, preview } from 'vite'

const ROOT = resolve(fileURLToPath(import.meta.url), '../..')
const HOST = '127.0.0.1'
const PORT = 4330
const PAGE = '/author-trial/bonafide'

/** The Vite settings of the local run, for the build and for the server. */
export const localConfig = {
    root: ROOT,
    mode: 'production',
    // A developer's .env files must not change what the participant runs.
    envDir: false,
    // Its own folder: this build must never be taken for the deployable `dist/`.
    build: { outDir: resolve(ROOT, 'node_modules/.cache/bonafide-local'), emptyOutDir: true },
    // An empty proxy: without it the server inherits the dev proxy to a backend.
    preview: { host: HOST, port: PORT, strictPort: true, open: PAGE, proxy: {} },
}

/**
 * The commit that is built. It goes into the session file as `engine.app_version`:
 * sessions are pooled only when they come from the same page build. So the run stops
 * where no commit describes the page: without git, in a copy that lies inside another
 * repository, and when tracked files differ from the commit.
 */
export function buildVersion(root = ROOT) {
    const git = (...args) => execFileSync('git', ['-C', root, ...args], { encoding: 'utf8' }).trim()
    if (git('rev-parse', '--show-prefix') !== '') throw new Error(`${root} is not the root of its own git checkout.`)
    // The content, not the file times or line endings that `git status` may list.
    const changed = git('diff', 'HEAD', '--no-ext-diff', '--stat')
    if (changed !== '') throw new Error(`Commit or undo these changes before a session:\n${changed}`)
    return git('rev-parse', '--short=12', 'HEAD')
}

async function main() {
    // The app refuses to start without an API address; this page never calls it.
    process.env.VITE_API_BASE_URL = `http://${HOST}:${PORT}/api/v1`
    process.env.VITE_APP_VERSION = buildVersion()
    console.log(`Building the page (${process.env.VITE_APP_VERSION})...`)
    await build({ ...localConfig, logLevel: 'error' })
    await preview(localConfig)
    console.log(`\n  Open: http://${HOST}:${PORT}${PAGE}\n  Stop: Ctrl+C\n`)
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main()
