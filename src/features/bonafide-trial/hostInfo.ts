/**
 * Coarse host facts for the session file (platform, browser, language), through
 * the devbench probe's own parsers. It builds the probe's environment object
 * without the WebGL canvas the full `browserEnv()` creates: this feature creates
 * no canvas at all.
 */
import { browserInfo, platformName, type BrowserEnv } from '@features/devbench/deviceProbe'
import type { HostFacts } from './sessionFile'

export function hostFacts(nav: Navigator = navigator): HostFacts {
    const env: BrowserEnv = {
        userAgent: nav.userAgent,
        userAgentData: (nav as Navigator & { userAgentData?: BrowserEnv['userAgentData'] }).userAgentData,
        maxTouchPoints: nav.maxTouchPoints,
        language: nav.language,
        screen: { width: 0, height: 0 },
        timezone: null,
        crossOriginIsolated: false,
        webgl: () => ({ renderer: null, vendor: null }),
    }
    const b = browserInfo(env)
    return {
        platform: platformName(env),
        browser: b.name,
        browserVersion: b.version,
        language: nav.language ?? null,
    }
}
