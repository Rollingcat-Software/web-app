/**
 * Orchestrates one authors' bona fide session in the browser: consent, camera,
 * framing, the 56 attempts and the end-of-session file. React state holds only
 * what the screen draws; the landmark arrays of the attempts live in a ref and
 * never reach React state, a network call or a canvas.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useBiometricEngine } from '@/lib/biometric-engine/hooks/useBiometricEngine'
import {
    createMachine,
    currentSlot,
    isComplete,
    reduce,
    tallyByChallenge,
    validRows,
    type Action,
    type ChallengeTally,
    type MachineState,
} from './attemptMachine'
import { CameraError, closeCamera, openCamera } from './camera'
import { saveSessionFile } from './download'
import { FrameLoop } from './frameLoop'
import { framingOf, type Framing } from './framing'
import { hostFacts } from './hostInfo'
import { CONSENT_HOSTS, CONSENT_KEYS, CONSENT_VERSION, COUNTDOWN_MS, VERDICT_MS } from './protocol'
import { SERVER_TO_ENGINE, isParticipantCode as validCode } from './schedule'
import {
    buildFile,
    fileName,
    isoLocalDate,
    serialize,
    sessionId,
    utcStamp,
    type CameraFacts,
    type CameraKind,
    type FivTrialFile,
    type Lighting,
} from './sessionFile'
import { sha256Hex } from './sha256'
import type { LandmarkWindow } from './trace'
import { captureWindow, type WindowHandle } from './windowCapture'
import { holdScreen } from './wakeLock'

export type Stage = 'welcome' | 'camera' | 'legend' | 'run' | 'done'
export type CameraState = 'idle' | 'opening' | 'ready' | 'denied' | 'unavailable' | 'insecure'

/** Voids in a row after which the page stops and asks, so a dead camera cannot loop. */
const TROUBLE_VOIDS = 3
/** How long the face must stay well framed before the participant may go on. */
const FRAMING_STABLE_MS = 800

/** What the participant ticked: the code it was given for, when, and the exact text shown. */
interface ConsentRecord {
    code: string
    date: string
    utc: string
    locale: string
    textSha256: string
}

export function useBonafideSession() {
    const { engine, isReady, isLoading, error: engineError } = useBiometricEngine()
    const { t, i18n } = useTranslation()

    const [stage, setStage] = useState<Stage>('welcome')
    const [code, setCodeState] = useState('')
    const [consent, setConsentState] = useState(false)
    const [lighting, setLighting] = useState<Lighting | null>(null)
    const [cameraKind, setCameraKind] = useState<CameraKind | null>(null)
    const [cameraState, setCameraState] = useState<CameraState>('idle')
    const [stream, setStream] = useState<MediaStream | null>(null)
    const [video, setVideo] = useState<HTMLVideoElement | null>(null)
    const [framing, setFraming] = useState<Framing>('noFace')
    const [framingReady, setFramingReady] = useState(false)
    const [facePresent, setFacePresent] = useState(false)
    const [machine, setMachine] = useState<MachineState | null>(null)
    const [downloaded, setDownloaded] = useState(false)
    const [stopArmed, setStopArmed] = useState(false)

    const consentRef = useRef<ConsentRecord | null>(null)
    const createdUtcRef = useRef<string>('')
    const cameraFactsRef = useRef<CameraFacts | null>(null)
    const windowsRef = useRef(new Map<number, LandmarkWindow>())
    const loopRef = useRef<FrameLoop | null>(null)
    const handleRef = useRef<WindowHandle | null>(null)
    const streamRef = useRef<MediaStream | null>(null)
    // False once the page is left: a camera that finishes opening after that is released at once.
    const mountedRef = useRef(false)

    const trimmedCode = code.trim().toUpperCase()
    const codeValid = validCode(trimmedCode)

    // The three consent paragraphs in the language on screen, for the code typed (`P_` until it is valid).
    const consentParagraphs = useMemo(
        () => CONSENT_KEYS.map((key) => t(key, { code: codeValid ? trimmedCode : 'P_', hosts: CONSENT_HOSTS.join(', ') })),
        [t, codeValid, trimmedCode],
    )

    // A consent belongs to the code it was given for: a changed code needs a new tick.
    const setCode = useCallback((v: string) => {
        const next = v.toUpperCase().replace(/\s/g, '')
        setCodeState(next)
        if (consentRef.current && consentRef.current.code !== next) {
            consentRef.current = null
            setConsentState(false)
        }
    }, [])
    const setConsent = useCallback(
        (v: boolean) => {
            setConsentState(v)
            consentRef.current = v
                ? {
                      code: trimmedCode,
                      date: isoLocalDate(),
                      utc: utcStamp(),
                      locale: i18n.language,
                      textSha256: sha256Hex(consentParagraphs.join('\n')),
                  }
                : null
        },
        [trimmedCode, consentParagraphs, i18n.language],
    )
    const consentDate = consent ? (consentRef.current?.date ?? isoLocalDate()) : isoLocalDate()

    const dispatch = useCallback((a: Action) => setMachine((m) => (m ? reduce(m, a) : m)), [])

    // ---------------------------------------------------------------- camera
    const startCamera = useCallback(async () => {
        if (typeof window !== 'undefined' && window.isSecureContext === false) {
            setCameraState('insecure')
            return
        }
        setCameraState('opening')
        try {
            const cam = await openCamera()
            if (!mountedRef.current) {
                // The page was left while the camera was opening: give the camera back at once.
                closeCamera(cam.stream)
                return
            }
            streamRef.current = cam.stream
            cameraFactsRef.current = cam.facts
            cam.stream.getVideoTracks()[0]?.addEventListener('ended', () => setCameraState('unavailable'))
            setStream(cam.stream)
            setCameraState('ready')
        } catch (e) {
            if (!mountedRef.current) return
            setCameraState(e instanceof CameraError && e.reason === 'denied' ? 'denied' : 'unavailable')
        }
    }, [])

    // The camera belongs to the page: always released on leave.
    useEffect(() => {
        mountedRef.current = true
        return () => {
            mountedRef.current = false
            handleRef.current?.cancel()
            closeCamera(streamRef.current)
            streamRef.current = null
        }
    }, [])

    // The screen stays on while the attempts run, where the browser allows it.
    useEffect(() => {
        if (stage !== 'run') return
        let active = true
        let release: () => void = () => undefined
        const hold = () => {
            release()
            release = () => undefined
            void holdScreen().then((r) => {
                if (active) release = r
                else r()
            })
        }
        hold()
        const onVisible = () => {
            if (document.visibilityState === 'visible') hold()
        }
        document.addEventListener('visibilitychange', onVisible)
        return () => {
            active = false
            document.removeEventListener('visibilitychange', onVisible)
            release()
        }
    }, [stage])

    useEffect(() => {
        if (!video) return
        video.srcObject = stream
        if (stream) video.play().catch(() => undefined)
    }, [video, stream])

    // One detection loop for the framing check and every capture window.
    useEffect(() => {
        if (!engine || !isReady || !video || !stream) return
        const loop = new FrameLoop(video, engine.faceDetector, engine.headPoseEstimator)
        loopRef.current = loop
        let goodSince: number | null = null
        let lastFraming: Framing = 'noFace'
        let lastReady = false
        let lastFace = false
        const off = loop.subscribe((f) => {
            const next = framingOf(f.face?.boundingBox ?? null, f.width, f.height)
            if (next !== lastFraming) {
                lastFraming = next
                setFraming(next)
            }
            const face = Boolean(f.face)
            if (face !== lastFace) {
                lastFace = face
                setFacePresent(face)
            }
            const now = performance.now()
            if (next === 'good') goodSince ??= now
            else goodSince = null
            const ready = goodSince !== null && now - goodSince >= FRAMING_STABLE_MS
            if (ready !== lastReady) {
                lastReady = ready
                setFramingReady(ready)
            }
        })
        loop.start()
        return () => {
            off()
            loop.stop()
            if (loopRef.current === loop) loopRef.current = null
        }
    }, [engine, isReady, video, stream])

    // ----------------------------------------------------------------- stages
    const goCamera = useCallback(() => setStage('camera'), [])
    const goLegend = useCallback(() => setStage('legend'), [])

    const begin = useCallback(() => {
        if (!validCode(trimmedCode)) return
        // The page starts only after the tick for this very code.
        if (consentRef.current?.code !== trimmedCode) return
        const now = new Date()
        const session = sessionId(trimmedCode, now)
        createdUtcRef.current = utcStamp(now)
        windowsRef.current = new Map()
        setDownloaded(false)
        setMachine(createMachine(session, trimmedCode))
        setStage('run')
    }, [trimmedCode])

    // ------------------------------------------------------------ attempt loop
    const phase = machine?.phase
    const cursor = machine?.cursor
    useEffect(() => {
        if (stage !== 'run' || !machine || !phase) return
        const m = machine
        if (phase === 'countdown') {
            const id = setTimeout(() => dispatch({ type: 'countdownDone' }), COUNTDOWN_MS)
            return () => clearTimeout(id)
        }
        if (phase === 'verdict') {
            // After TROUBLE_VOIDS voids in a row the page waits for the participant.
            const last = m.rows.slice(-TROUBLE_VOIDS)
            if (last.length === TROUBLE_VOIDS && last.every((r) => r.excluded)) return
            const id = setTimeout(() => dispatch({ type: 'verdictDone' }), VERDICT_MS)
            return () => clearTimeout(id)
        }
        if (phase === 'capture') {
            const slot = m.slots[m.cursor]
            const loop = loopRef.current
            if (!engine || !loop) {
                dispatch({ type: 'void', why: 'camera_read', utc: utcStamp() })
                return
            }
            const handle = captureWindow({
                loop,
                metrics: engine.metricsCalculator,
                challenge: SERVER_TO_ENGINE[slot.challenge],
                startedAt: performance.now(),
            })
            handleRef.current = handle
            let cancelled = false
            void handle.outcome.then((o) => {
                if (cancelled) return
                handleRef.current = null
                if (o.kind === 'submitted') {
                    windowsRef.current.set(slot.attempt, o.window)
                    dispatch({ type: 'captureDone', result: o.result, utc: utcStamp() })
                } else if (o.kind === 'void') {
                    dispatch({ type: 'void', why: o.why, utc: utcStamp() })
                }
            })
            return () => {
                cancelled = true
                handle.cancel()
            }
        }
        return undefined
        // `machine` is read for the slot and rows at the moment the phase starts.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [stage, phase, cursor, engine, dispatch])

    useEffect(() => {
        if (stage === 'run' && phase === 'finished') setStage('done')
    }, [stage, phase])

    useEffect(() => {
        if (stage === 'done') {
            closeCamera(streamRef.current)
            streamRef.current = null
            setStream(null)
        }
    }, [stage])

    // ---------------------------------------------------------------- controls
    // A technical void is read only inside the window, as the bench reads it (capture.py).
    const voidAttempt = useCallback(() => {
        if (machine?.phase === 'capture' && handleRef.current) handleRef.current.void('operator_void')
    }, [machine])

    const continueAfterBreak = useCallback(() => {
        if (machine?.phase === 'break') dispatch({ type: 'breakDone' })
        else if (machine?.phase === 'verdict') dispatch({ type: 'verdictDone' })
    }, [machine, dispatch])

    const stopEarly = useCallback(() => {
        if (!stopArmed) {
            setStopArmed(true)
            setTimeout(() => setStopArmed(false), 4_000)
            return
        }
        handleRef.current?.cancel()
        dispatch({ type: 'stop', utc: utcStamp() })
    }, [stopArmed, dispatch])

    // ------------------------------------------------------------------ result
    const built = useMemo<{ file: FivTrialFile } | { error: true } | null>(() => {
        if (stage !== 'done' || !machine) return null
        const consentInfo = consentRef.current
        if (!consentInfo || consentInfo.code !== machine.participant) return { error: true }
        try {
            return {
                file: buildFile(machine, windowsRef.current, {
                    consentDate: consentInfo.date,
                    consentUtc: consentInfo.utc,
                    consentTextSha256: consentInfo.textSha256,
                    consentVersion: CONSENT_VERSION,
                    consentLocale: consentInfo.locale,
                    createdUtc: createdUtcRef.current,
                    updatedUtc: utcStamp(),
                    lighting,
                    camera: cameraKind,
                    cameraFacts: cameraFactsRef.current,
                    host: hostFacts(),
                    appVersion: import.meta.env.VITE_APP_VERSION ?? 'dev',
                }),
            }
        } catch {
            return { error: true }
        }
    }, [stage, machine, lighting, cameraKind])

    const download = useCallback(() => {
        if (!built || !('file' in built)) return
        void saveSessionFile(fileName(built.file.session.session), serialize(built.file)).then(() => setDownloaded(true))
    }, [built])

    // The file is the only copy of the session: warn before the tab closes without it.
    useEffect(() => {
        const need = stage === 'run' || (stage === 'done' && !downloaded && built !== null && 'file' in built)
        if (!need) return
        const handler = (e: BeforeUnloadEvent) => {
            e.preventDefault()
            e.returnValue = ''
        }
        window.addEventListener('beforeunload', handler)
        return () => window.removeEventListener('beforeunload', handler)
    }, [stage, downloaded, built])

    // Keys of the bench tool: SPACE continues, X voids.
    useEffect(() => {
        if (stage !== 'run') return
        const onKey = (e: KeyboardEvent) => {
            if (e.repeat) return
            if (e.key === ' ') {
                e.preventDefault()
                continueAfterBreak()
            } else if (e.key === 'x' || e.key === 'X') voidAttempt()
        }
        window.addEventListener('keydown', onKey)
        return () => window.removeEventListener('keydown', onKey)
    }, [stage, voidAttempt, continueAfterBreak])

    const slot = machine ? currentSlot(machine) : null
    const tally: ChallengeTally[] = machine ? tallyByChallenge(machine.rows) : []
    const lastRows = machine ? machine.rows.slice(-TROUBLE_VOIDS) : []
    const trouble =
        machine?.phase === 'verdict' && lastRows.length === TROUBLE_VOIDS && lastRows.every((r) => r.excluded)

    return {
        stage,
        goCamera,
        goLegend,
        begin,
        // welcome
        code,
        setCode,
        codeValid,
        consent,
        setConsent,
        consentDate,
        consentParagraphs,
        lighting,
        setLighting,
        cameraKind,
        setCameraKind,
        // camera
        cameraState,
        startCamera,
        stream,
        setVideo,
        engineLoading: isLoading || !isReady,
        engineError,
        framing,
        framingReady,
        facePresent,
        // run
        machine,
        slot,
        trouble,
        voidAttempt,
        continueAfterBreak,
        stopEarly,
        stopArmed,
        // done
        tally,
        validCount: machine ? validRows(machine).length : 0,
        complete: machine ? isComplete(machine) : false,
        fileError: built !== null && 'error' in built,
        fileReady: built !== null && 'file' in built,
        download,
        downloaded,
    }
}
