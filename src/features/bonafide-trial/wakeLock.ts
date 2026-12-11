/**
 * Keeps the screen on while the attempts run, where the browser offers the Screen
 * Wake Lock API. Where it does not, the call does nothing and the participant keeps
 * the screen on by hand. The browser drops the lock when the page is hidden, so the
 * caller asks again when the page is visible.
 */

interface ScreenLock {
    release(): Promise<void>
}

interface WakeLockApi {
    request(type: 'screen'): Promise<ScreenLock>
}

/** Asks for a screen lock. Resolves to the release function: a no-op when the API is missing or refused. */
export async function holdScreen(): Promise<() => void> {
    const api = typeof navigator !== 'undefined' ? (navigator as Navigator & { wakeLock?: WakeLockApi }).wakeLock : undefined
    if (!api || typeof api.request !== 'function') return () => undefined
    try {
        const lock = await api.request('screen')
        return () => {
            void lock.release().catch(() => undefined)
        }
    } catch {
        return () => undefined
    }
}
