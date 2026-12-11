/**
 * An animated pictogram of one face challenge: a stylised face seen as in the
 * mirrored preview, so the face's left side of the screen is the participant's
 * own left. The part that must move is amber and loops; head motions carry an
 * amber arrow. It mirrors the bench tool's icons (`bonafide/ui.py`) so the
 * movement is wanted the same way in both tools.
 */
import { motion, useReducedMotion } from 'framer-motion'
import { useTranslation } from 'react-i18next'
import { CHALLENGE_I18N_KEY, type FaceChallengeName } from '../schedule'

const INK = '#e8e8ef'
const HOT = '#fbbf24'

const EYE_X = 27
const EYE_Y = -10
const BROW_Y = -33
const LOOP = { repeat: Infinity, ease: 'easeInOut' as const }

interface Props {
    challenge: FaceChallengeName
    size?: number
}

type Hot = 'eye0' | 'eye1' | 'brow0' | 'brow1' | 'mouth'

function Eye({ side, hot, blink }: { side: -1 | 1; hot: boolean; blink: 'none' | 'blink' | 'wink' }) {
    const reduce = useReducedMotion()
    const color = hot ? HOT : INK
    const x = side * EYE_X
    const anim =
        reduce || blink === 'none'
            ? undefined
            : blink === 'wink'
              ? { scaleY: [1, 0.08, 0.08, 1, 1] }
              : { scaleY: [1, 0.08, 1, 1, 1] }
    return (
        <motion.ellipse
            cx={x}
            cy={EYE_Y}
            rx={10}
            ry={8}
            fill={color}
            style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
            animate={anim}
            transition={{ duration: 2, ...LOOP, repeat: Infinity }}
        />
    )
}

function Brow({ side, hot, raise }: { side: -1 | 1; hot: boolean; raise: boolean }) {
    const reduce = useReducedMotion()
    const x = side * EYE_X
    return (
        <motion.path
            d={`M ${x - 12} ${BROW_Y + 4} Q ${x} ${BROW_Y - 4} ${x + 12} ${BROW_Y + 4}`}
            stroke={hot ? HOT : INK}
            strokeWidth={5}
            fill="none"
            strokeLinecap="round"
            animate={raise && !reduce ? { y: [0, -13, -13, 0, 0] } : undefined}
            transition={{ duration: 2, ...LOOP }}
        />
    )
}

function Mouth({ kind }: { kind: 'neutral' | 'smile' | 'open' }) {
    const reduce = useReducedMotion()
    if (kind === 'open') {
        return (
            <motion.ellipse
                cx={0}
                cy={38}
                rx={14}
                ry={reduce ? 14 : 2}
                fill={HOT}
                initial={{ ry: reduce ? 14 : 2 }}
                animate={reduce ? { ry: 14 } : { ry: [2, 15, 15, 2, 2] }}
                transition={{ duration: 2, ...LOOP }}
            />
        )
    }
    const neutral = 'M -18 38 Q 0 38 18 38'
    const smile = 'M -26 31 Q 0 58 26 31'
    if (kind === 'smile') {
        return (
            <motion.path
                d={neutral}
                stroke={HOT}
                strokeWidth={5}
                fill="none"
                strokeLinecap="round"
                initial={{ d: reduce ? smile : neutral }}
                animate={reduce ? { d: smile } : { d: [neutral, smile, smile, neutral, neutral] }}
                transition={{ duration: 2, ...LOOP }}
            />
        )
    }
    return <path d={neutral} stroke={INK} strokeWidth={5} fill="none" strokeLinecap="round" />
}

function Arrow({ x, y, dir }: { x: number; y: number; dir: 'left' | 'right' | 'up' | 'down' }) {
    const rot = { right: 0, down: 90, left: 180, up: 270 }[dir]
    const reduce = useReducedMotion()
    return (
        <motion.g
            transform={`translate(${x} ${y}) rotate(${rot})`}
            animate={reduce ? undefined : { opacity: [0.35, 1, 0.35] }}
            transition={{ duration: 1.2, repeat: Infinity }}
        >
            <path d="M -12 0 L 12 0 M 3 -9 L 12 0 L 3 9" stroke={HOT} strokeWidth={6} fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </motion.g>
    )
}

export default function ChallengePictogram({ challenge, size = 200 }: Props) {
    const reduce = useReducedMotion()
    const { t } = useTranslation()
    const label = t(`biometricPuzzle.puzzles.${CHALLENGE_I18N_KEY[challenge]}.title`)
    const hot = new Set<Hot>()
    let eyes: [Parameters<typeof Eye>[0]['blink'], Parameters<typeof Eye>[0]['blink']] = ['none', 'none']
    let brows: [boolean, boolean] = [false, false]
    let mouth: 'neutral' | 'smile' | 'open' = 'neutral'
    let move: { x?: number[]; y?: number[]; featureX?: number[]; featureY?: number[] } | null = null
    let arrows: React.ReactNode = null

    switch (challenge) {
        case 'BLINK':
            eyes = ['blink', 'blink']
            hot.add('eye0').add('eye1')
            break
        case 'CLOSE_LEFT_EYE':
            eyes = ['wink', 'none']
            hot.add('eye0')
            break
        case 'CLOSE_RIGHT_EYE':
            eyes = ['none', 'wink']
            hot.add('eye1')
            break
        case 'SMILE':
            mouth = 'smile'
            hot.add('mouth')
            break
        case 'OPEN_MOUTH':
            mouth = 'open'
            hot.add('mouth')
            break
        case 'TURN_LEFT':
        case 'TURN_RIGHT': {
            const s = challenge === 'TURN_LEFT' ? -1 : 1
            move = { x: [0, s * 12, s * 12, 0, 0], featureX: [0, s * 10, s * 10, 0, 0] }
            arrows = <Arrow x={s * 92} y={0} dir={s < 0 ? 'left' : 'right'} />
            break
        }
        case 'LOOK_UP':
        case 'LOOK_DOWN': {
            const s = challenge === 'LOOK_UP' ? -1 : 1
            move = { y: [0, s * 8, s * 8, 0, 0], featureY: [0, s * 9, s * 9, 0, 0] }
            arrows = <Arrow x={0} y={s * 94} dir={s < 0 ? 'up' : 'down'} />
            break
        }
        case 'RAISE_EYEBROWS':
            brows = [true, true]
            hot.add('brow0').add('brow1')
            break
        case 'RAISE_LEFT_BROW':
            brows = [true, false]
            hot.add('brow0')
            break
        case 'RAISE_RIGHT_BROW':
            brows = [false, true]
            hot.add('brow1')
            break
        case 'NOD':
            move = { y: [0, 14, -4, 14, 0, 0] }
            arrows = (
                <>
                    <Arrow x={92} y={-20} dir="up" />
                    <Arrow x={92} y={20} dir="down" />
                </>
            )
            break
        case 'SHAKE_HEAD':
            move = { x: [0, -15, 15, -15, 0, 0] }
            arrows = (
                <>
                    <Arrow x={-24} y={92} dir="left" />
                    <Arrow x={24} y={92} dir="right" />
                </>
            )
            break
    }

    const headAnim = !reduce && move && (move.x || move.y) ? { x: move.x ?? 0, y: move.y ?? 0 } : undefined
    const featAnim = !reduce && move && (move.featureX || move.featureY) ? { x: move.featureX ?? 0, y: move.featureY ?? 0 } : undefined

    return (
        <svg
            viewBox="-110 -110 220 220"
            width={size}
            height={size}
            role="img"
            aria-label={label}
            data-challenge={challenge}
        >
            {arrows}
            <motion.g animate={headAnim} transition={{ duration: 2.4, ...LOOP }}>
                <circle cx={0} cy={0} r={70} fill="none" stroke={INK} strokeWidth={5} />
                <motion.g animate={featAnim} transition={{ duration: 2.4, ...LOOP }}>
                    <Eye side={-1} hot={hot.has('eye0')} blink={eyes[0]} />
                    <Eye side={1} hot={hot.has('eye1')} blink={eyes[1]} />
                    <Brow side={-1} hot={hot.has('brow0')} raise={brows[0]} />
                    <Brow side={1} hot={hot.has('brow1')} raise={brows[1]} />
                    <Mouth kind={mouth} />
                </motion.g>
            </motion.g>
        </svg>
    )
}
