import { useEffect, useState } from 'react'
import { Box } from '@mui/material'
import { motion, useReducedMotion } from 'framer-motion'
import { useTranslation } from 'react-i18next'

const R = 46
const C = 2 * Math.PI * R

interface RingProps {
    seconds: number
    color: string
    /** Content inside the ring. */
    children?: React.ReactNode
    size?: number
}

/** A ring that fills linearly over `seconds` (remount with a new `key` to restart it). */
export function FillRing({ seconds, color, children, size = 120 }: RingProps) {
    return (
        <Box sx={{ position: 'relative', width: size, height: size, flex: 'none' }}>
            <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden>
                <circle cx="50" cy="50" r={R} fill="none" stroke="#3f3f5a" strokeWidth="6" />
                <motion.circle
                    cx="50"
                    cy="50"
                    r={R}
                    fill="none"
                    stroke={color}
                    strokeWidth="6"
                    strokeLinecap="round"
                    strokeDasharray={C}
                    initial={{ strokeDashoffset: C }}
                    animate={{ strokeDashoffset: 0 }}
                    transition={{ duration: seconds, ease: 'linear' }}
                    transform="rotate(-90 50 50)"
                />
            </svg>
            <Box sx={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center' }}>{children}</Box>
        </Box>
    )
}

/** The 3 - 2 - 1 of the countdown inside a filling amber ring. */
export function CountdownRing({ seconds }: { seconds: number }) {
    const [left, setLeft] = useState(seconds)
    useEffect(() => {
        setLeft(seconds)
        const id = setInterval(() => setLeft((n) => Math.max(1, n - 1)), 1000)
        return () => clearInterval(id)
    }, [seconds])
    return (
        <FillRing seconds={seconds} color="#fbbf24">
            <motion.span
                key={left}
                initial={{ scale: 1.5, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                style={{ fontSize: 44, fontWeight: 800, color: '#fbbf24' }}
            >
                {left}
            </motion.span>
        </FillRing>
    )
}

/** The tick, the cross, or the grey slash of a voided attempt. */
export function VerdictMark({ kind, size = 140 }: { kind: 'pass' | 'fail' | 'void'; size?: number }) {
    const reduce = useReducedMotion()
    const { t } = useTranslation()
    const label = t(`bonafideTrial.verdict.${kind}`)
    const color = kind === 'pass' ? '#34d399' : kind === 'fail' ? '#f87171' : '#9ca3af'
    const draw = (delay: number) => ({
        initial: reduce ? false : { pathLength: 0 },
        animate: { pathLength: 1 },
        transition: { duration: 0.35, delay },
    })
    return (
        <svg viewBox="0 0 100 100" width={size} height={size} role="img" aria-label={label} data-verdict={kind}>
            <circle cx="50" cy="50" r="44" fill="none" stroke={color} strokeWidth="5" opacity={0.35} />
            {kind === 'pass' && (
                <motion.path d="M 27 52 L 44 68 L 74 34" fill="none" stroke={color} strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" {...draw(0)} />
            )}
            {kind === 'fail' && (
                <>
                    <motion.path d="M 32 32 L 68 68" fill="none" stroke={color} strokeWidth="9" strokeLinecap="round" {...draw(0)} />
                    <motion.path d="M 68 32 L 32 68" fill="none" stroke={color} strokeWidth="9" strokeLinecap="round" {...draw(0.15)} />
                </>
            )}
            {kind === 'void' && (
                <motion.path d="M 28 72 L 72 28" fill="none" stroke={color} strokeWidth="9" strokeLinecap="round" {...draw(0)} />
            )}
        </svg>
    )
}
