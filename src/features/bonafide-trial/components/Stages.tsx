/**
 * The five screens of the session. Pictograms and rings carry the meaning; text
 * is the short label of an icon, the product's own challenge title, or the
 * consent paragraph the participant has to read.
 */
import { Box, Button, Checkbox, Chip, FormControlLabel, Stack, TextField, Typography } from '@mui/material'
import {
    Brightness6,
    CameraAlt,
    Download,
    EmojiObjects,
    LaptopMac,
    Lock,
    Pause,
    PersonOff,
    RemoveRedEye,
    Usb,
    WbSunny,
    Wifi,
} from '@mui/icons-material'
import { AnimatePresence, motion } from 'framer-motion'
import { useTranslation } from 'react-i18next'
import { COUNTDOWN_MS, WINDOW_MS } from '../protocol'
import { CHALLENGE_I18N_KEY, FACE_CHALLENGES, type FaceChallengeName } from '../schedule'
import type { useBonafideSession } from '../useBonafideSession'
import AttemptProgress from './AttemptProgress'
import ChallengePictogram from './ChallengePictogram'
import { CountdownRing, FillRing, VerdictMark } from './Rings'

type Session = ReturnType<typeof useBonafideSession>

const AMBER = '#fbbf24'
/** Visually hidden, still read by screen readers. */
const SR_ONLY = { position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap' } as const

function useTitle() {
    const { t } = useTranslation()
    return (c: FaceChallengeName) => t(`biometricPuzzle.puzzles.${CHALLENGE_I18N_KEY[c]}.title`)
}

function PrivacyLine() {
    const { t } = useTranslation()
    return (
        <Stack direction="row" spacing={1} alignItems="center" justifyContent="center" sx={{ opacity: 0.8 }}>
            <Lock fontSize="small" />
            <Typography variant="caption">{t('bonafideTrial.privacyLine')}</Typography>
        </Stack>
    )
}

// ---------------------------------------------------------------------------

export function WelcomeStage({ s }: { s: Session }) {
    const { t, i18n } = useTranslation()
    const lightingIcons = { daylight: <WbSunny />, artificial: <EmojiObjects />, mixed: <Brightness6 /> } as const
    const cameraIcons = { laptop: <LaptopMac />, usb: <Usb /> } as const
    return (
        <Stack spacing={3} sx={{ width: '100%', maxWidth: 560 }}>
            <Stack alignItems="center" spacing={1}>
                <ChallengePictogram challenge="BLINK" size={120} />
                <Typography variant="h5" fontWeight={800}>
                    {t('bonafideTrial.title')}
                </Typography>
                <Typography variant="body2" color="text.secondary">
                    {t('bonafideTrial.subtitle')}
                </Typography>
            </Stack>

            <Stack spacing={1}>
                <TextField
                    label={t('bonafideTrial.codeLabel')}
                    value={s.code}
                    onChange={(e) => s.setCode(e.target.value)}
                    error={s.code !== '' && !s.codeValid}
                    helperText={s.code !== '' && !s.codeValid ? t('bonafideTrial.codeInvalid') : t('bonafideTrial.codeHelp')}
                    inputProps={{ autoCapitalize: 'characters', autoComplete: 'off', 'aria-label': t('bonafideTrial.codeLabel') }}
                    autoFocus
                />
                <Stack direction="row" spacing={1}>
                    {['P1', 'P2', 'P3', 'P4'].map((c) => (
                        <Chip key={c} label={c} onClick={() => s.setCode(c)} color={s.code === c ? 'warning' : 'default'} variant={s.code === c ? 'filled' : 'outlined'} />
                    ))}
                </Stack>
            </Stack>

            <Stack spacing={1}>
                <Typography variant="subtitle2" fontWeight={700}>
                    {t('bonafideTrial.consentTitle')}
                </Typography>
                <Box
                    lang={i18n.language}
                    sx={{ maxHeight: 220, overflow: 'auto', p: 2, borderRadius: 2, bgcolor: 'rgba(255,255,255,0.05)', fontSize: 13.5, lineHeight: 1.55 }}
                    tabIndex={0}
                >
                    {s.consentParagraphs.map((p) => (
                        <Typography key={p.slice(0, 24)} variant="body2" sx={{ mb: 1 }}>
                            {p}
                        </Typography>
                    ))}
                </Box>
                <FormControlLabel
                    control={<Checkbox checked={s.consent} onChange={(e) => s.setConsent(e.target.checked)} disabled={!s.codeValid} />}
                    label={
                        <span>
                            {t('bonafideTrial.consentTick')}{' '}
                            <Typography component="span" variant="caption" color="text.secondary">
                                ({t('bonafideTrial.consentDate', { date: s.consentDate })})
                            </Typography>
                        </span>
                    }
                />
            </Stack>

            <Stack direction="row" spacing={3} justifyContent="center" flexWrap="wrap" useFlexGap>
                <Stack spacing={0.5} alignItems="center">
                    <Typography variant="caption" color="text.secondary">
                        {t('bonafideTrial.lightingLabel')}
                    </Typography>
                    <Stack direction="row" spacing={1}>
                        {(['daylight', 'artificial', 'mixed'] as const).map((l) => (
                            <Chip
                                key={l}
                                icon={lightingIcons[l]}
                                label={t(`bonafideTrial.lighting.${l}`)}
                                onClick={() => s.setLighting(l)}
                                color={s.lighting === l ? 'warning' : 'default'}
                                variant={s.lighting === l ? 'filled' : 'outlined'}
                            />
                        ))}
                    </Stack>
                </Stack>
                <Stack spacing={0.5} alignItems="center">
                    <Typography variant="caption" color="text.secondary">
                        {t('bonafideTrial.cameraKindLabel')}
                    </Typography>
                    <Stack direction="row" spacing={1}>
                        {(['laptop', 'usb'] as const).map((k) => (
                            <Chip
                                key={k}
                                icon={cameraIcons[k]}
                                label={t(`bonafideTrial.cameraKind.${k}`)}
                                onClick={() => s.setCameraKind(k)}
                                color={s.cameraKind === k ? 'warning' : 'default'}
                                variant={s.cameraKind === k ? 'filled' : 'outlined'}
                            />
                        ))}
                    </Stack>
                </Stack>
            </Stack>

            <Button variant="contained" size="large" color="warning" disabled={!s.codeValid || !s.consent} onClick={s.goCamera}>
                {t('bonafideTrial.next')}
            </Button>
            <PrivacyLine />
        </Stack>
    )
}

// ---------------------------------------------------------------------------

export function CameraStage({ s }: { s: Session }) {
    const { t } = useTranslation()
    const tips = [
        { icon: <WbSunny fontSize="small" />, label: t('bonafideTrial.tips.light') },
        { icon: <RemoveRedEye fontSize="small" />, label: t('bonafideTrial.tips.noGlasses') },
        { icon: <PersonOff fontSize="small" />, label: t('bonafideTrial.tips.alone') },
        { icon: <Wifi fontSize="small" sx={{ transform: 'rotate(90deg)' }} />, label: t('bonafideTrial.tips.distance') },
    ]
    const message =
        s.cameraState === 'denied'
            ? t('bonafideTrial.cameraDenied')
            : s.cameraState === 'unavailable'
              ? t('bonafideTrial.cameraUnavailable')
              : s.cameraState === 'insecure'
                ? t('bonafideTrial.insecure')
                : s.engineError
                  ? s.engineError
                  : null
    const opened = s.cameraState === 'ready'
    return (
        <Stack spacing={2} alignItems="center" sx={{ width: '100%', maxWidth: 560 }}>
            {!opened && (
                <Button
                    variant="contained"
                    size="large"
                    color="warning"
                    startIcon={<CameraAlt />}
                    onClick={s.startCamera}
                    disabled={s.cameraState === 'opening' || s.engineLoading}
                >
                    {s.engineLoading ? t('bonafideTrial.engineLoading') : t('bonafideTrial.openCamera')}
                </Button>
            )}
            {message && (
                <Typography role="alert" variant="body2" color="error.light" textAlign="center">
                    {message}
                </Typography>
            )}
            {s.engineError && (
                <Button variant="outlined" color="inherit" onClick={() => window.location.reload()}>
                    {t('bonafideTrial.retry')}
                </Button>
            )}
            {opened && (
                <Chip
                    label={t(`bonafideTrial.framing.${s.framing === 'loading' ? 'noFace' : s.framing}`)}
                    color={s.framing === 'good' ? 'success' : s.framing === 'noFace' ? 'error' : 'warning'}
                />
            )}
            <Stack direction="row" spacing={1.5} flexWrap="wrap" useFlexGap justifyContent="center">
                {tips.map((tip) => (
                    <Chip key={tip.label} icon={tip.icon} label={tip.label} variant="outlined" size="small" />
                ))}
            </Stack>
            <Button variant="contained" size="large" color="warning" disabled={!opened || !s.framingReady} onClick={s.goLegend}>
                {t('bonafideTrial.next')}
            </Button>
            <PrivacyLine />
        </Stack>
    )
}

// ---------------------------------------------------------------------------

export function LegendStage({ s }: { s: Session }) {
    const { t } = useTranslation()
    const title = useTitle()
    return (
        <Stack spacing={2} alignItems="center" sx={{ width: '100%', maxWidth: 760 }}>
            <Typography variant="h6" fontWeight={700}>
                {t('bonafideTrial.legendTitle')}
            </Typography>
            <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: 'repeat(auto-fill, minmax(112px, 1fr))', width: '100%' }}>
                {FACE_CHALLENGES.map((c) => (
                    <Stack key={c} alignItems="center" spacing={0.5} sx={{ p: 1, borderRadius: 2, bgcolor: 'rgba(255,255,255,0.05)' }}>
                        <ChallengePictogram challenge={c} size={92} />
                        <Typography variant="caption" textAlign="center" sx={{ lineHeight: 1.2 }}>
                            {title(c)}
                        </Typography>
                    </Stack>
                ))}
            </Box>
            <Typography variant="body2" color="text.secondary" textAlign="center">
                {t('bonafideTrial.legendNote')}
            </Typography>
            <Typography variant="body2" color="text.secondary" textAlign="center">
                {t('bonafideTrial.legendCross')}
            </Typography>
            <Button variant="contained" size="large" color="warning" onClick={s.begin}>
                {t('bonafideTrial.ready')}
            </Button>
        </Stack>
    )
}

// ---------------------------------------------------------------------------

export function RunStage({ s }: { s: Session }) {
    const { t } = useTranslation()
    const title = useTitle()
    const m = s.machine
    if (!m) return null
    const slot = m.slots[Math.min(m.cursor, m.slots.length - 1)]
    const extra = slot.attempt >= m.scheduledCount
    const phase = m.phase
    const last = m.lastRow
    // What a screen reader hears as the attempt moves on: the countdown, the window, the verdict.
    const announce =
        phase === 'countdown' || phase === 'capture'
            ? t(`bonafideTrial.announce.${phase}`, { title: title(slot.challenge) })
            : phase === 'verdict' && last
              ? t(`bonafideTrial.verdict.${last.excluded ? 'void' : last.passed ? 'pass' : 'fail'}`)
              : ''

    return (
        <Stack spacing={2.5} alignItems="center" sx={{ width: '100%', maxWidth: 640 }}>
            <Stack direction="row" spacing={1} alignItems="center">
                <Chip size="small" label={extra ? t('bonafideTrial.extra') : t('bonafideTrial.round', { n: slot.round + 1, total: m.rounds })} />
                <Chip size="small" variant="outlined" label={t('bonafideTrial.attemptOf', { n: Math.min(m.cursor + 1, m.slots.length), total: m.slots.length })} />
            </Stack>

            <Box role="status" aria-live="polite" sx={SR_ONLY}>
                {announce}
            </Box>

            <AnimatePresence mode="wait">
                {phase === 'break' ? (
                    <motion.div key="break" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                        <Stack alignItems="center" spacing={2}>
                            <Pause sx={{ fontSize: 72, color: AMBER }} />
                            <Typography variant="h5" fontWeight={800}>
                                {t('bonafideTrial.breakTitle')}
                            </Typography>
                            <Button variant="contained" size="large" color="warning" onClick={s.continueAfterBreak}>
                                {t('bonafideTrial.continue')}
                            </Button>
                        </Stack>
                    </motion.div>
                ) : phase === 'verdict' && last ? (
                    <motion.div key={`verdict-${last.attempt}`} initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}>
                        <Stack alignItems="center" spacing={1.5}>
                            <VerdictMark kind={last.excluded ? 'void' : last.passed ? 'pass' : 'fail'} />
                            {last.excluded && (
                                <Typography variant="body2" color="text.secondary">
                                    {t('bonafideTrial.voided')}
                                </Typography>
                            )}
                            {s.trouble && (
                                <Button variant="contained" color="warning" onClick={s.continueAfterBreak}>
                                    {t('bonafideTrial.continue')}
                                </Button>
                            )}
                        </Stack>
                    </motion.div>
                ) : (
                    <motion.div key={`attempt-${slot.attempt}`} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
                        <Stack alignItems="center" spacing={1.5}>
                            <ChallengePictogram challenge={slot.challenge} size={250} />
                            <Typography variant="h6" fontWeight={700}>
                                {title(slot.challenge)}
                            </Typography>
                            {phase === 'countdown' ? (
                                <CountdownRing key={`c${slot.attempt}`} seconds={COUNTDOWN_MS / 1000} />
                            ) : (
                                <FillRing key={`w${slot.attempt}`} seconds={WINDOW_MS / 1000} color="#34d399">
                                    <Box
                                        sx={{ width: 18, height: 18, borderRadius: '50%', bgcolor: s.facePresent ? '#34d399' : '#ef4444' }}
                                        aria-hidden
                                    />
                                </FillRing>
                            )}
                        </Stack>
                    </motion.div>
                )}
            </AnimatePresence>

            <AttemptProgress slots={m.slots} rows={m.rows} cursor={m.cursor} scheduledCount={m.scheduledCount} rounds={m.rounds} />

            <Stack direction="row" spacing={1.5} alignItems="center">
                <Button
                    variant="outlined"
                    color="inherit"
                    size="small"
                    onClick={s.voidAttempt}
                    disabled={phase !== 'capture'}
                    title={t('bonafideTrial.voidHint')}
                >
                    {t('bonafideTrial.void')}
                </Button>
                <Button variant="text" color={s.stopArmed ? 'error' : 'inherit'} size="small" onClick={s.stopEarly}>
                    {s.stopArmed ? t('bonafideTrial.stopAgain') : t('bonafideTrial.stop')}
                </Button>
            </Stack>
        </Stack>
    )
}

// ---------------------------------------------------------------------------

export function DoneStage({ s }: { s: Session }) {
    const { t } = useTranslation()
    const title = useTitle()
    const m = s.machine
    const passed = s.tally.reduce((n, x) => n + x.passed, 0)
    const total = s.tally.reduce((n, x) => n + x.total, 0)
    const voided = m ? m.rows.length - s.validCount : 0
    return (
        <Stack spacing={2.5} alignItems="center" sx={{ width: '100%', maxWidth: 760 }}>
            <Typography variant="h5" fontWeight={800}>
                {m?.stopped ? t('bonafideTrial.doneStopped') : t('bonafideTrial.doneTitle')}
            </Typography>
            <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: 'repeat(auto-fill, minmax(112px, 1fr))', width: '100%' }}>
                {s.tally.map((x) => {
                    const ratio = x.total ? x.passed / x.total : 0
                    const color = x.total === 0 ? '#6b7280' : ratio === 1 ? '#34d399' : ratio === 0 ? '#f87171' : AMBER
                    return (
                        <Stack key={x.challenge} alignItems="center" spacing={0.5} sx={{ p: 1, borderRadius: 2, border: `2px solid ${color}` }} data-challenge={x.challenge}>
                            <ChallengePictogram challenge={x.challenge} size={80} />
                            <Typography variant="caption" textAlign="center" sx={{ lineHeight: 1.2 }}>
                                {title(x.challenge)}
                            </Typography>
                            <Typography variant="subtitle2" fontWeight={800} sx={{ color }}>
                                {x.passed} / {x.total}
                            </Typography>
                        </Stack>
                    )
                })}
            </Box>
            <Typography variant="body1" fontWeight={700}>
                {t('bonafideTrial.total', { passed, total })}
                {voided > 0 && (
                    <Typography component="span" variant="body2" color="text.secondary">
                        {'  '}
                        {t('bonafideTrial.excluded', { n: voided })}
                    </Typography>
                )}
            </Typography>
            {s.fileError ? (
                <Typography role="alert" color="error.light">
                    {t('bonafideTrial.fileFailed')}
                </Typography>
            ) : (
                <Button variant="contained" size="large" color={s.downloaded ? 'success' : 'warning'} startIcon={<Download />} disabled={!s.fileReady} onClick={s.download}>
                    {s.downloaded ? t('bonafideTrial.downloaded') : t('bonafideTrial.download')}
                </Button>
            )}
            <Typography variant="body2" textAlign="center">
                {t('bonafideTrial.sendFile')}
            </Typography>
        </Stack>
    )
}
