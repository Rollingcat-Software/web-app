import { Box, Stack } from '@mui/material'
import type { AttemptRow } from '../attemptMachine'
import type { Slot } from '../schedule'

interface Props {
    slots: readonly Slot[]
    rows: readonly AttemptRow[]
    cursor: number
    scheduledCount: number
    rounds: number
}

function colorOf(row: AttemptRow | undefined): string {
    if (!row) return '#3f3f5a'
    if (row.excluded) return '#6b7280'
    return row.passed ? '#34d399' : '#f87171'
}

/** One dot per attempt, grouped by round; appended replacements form a last group. */
export default function AttemptProgress({ slots, rows, cursor, scheduledCount, rounds }: Props) {
    const byAttempt = new Map(rows.map((r) => [r.attempt, r]))
    const groups: Slot[][] = Array.from({ length: rounds + 1 }, () => [])
    for (const s of slots) groups[Math.min(s.round, rounds)].push(s)
    return (
        <Stack direction="row" spacing={1.5} justifyContent="center" flexWrap="wrap" useFlexGap rowGap={1} aria-hidden>
            {groups
                .filter((g) => g.length)
                .map((g) => (
                    <Stack key={g[0].round} direction="row" spacing={0.5}>
                        {g.map((s) => (
                            <Box
                                key={s.attempt}
                                data-attempt={s.attempt}
                                sx={{
                                    width: 9,
                                    height: 9,
                                    borderRadius: '50%',
                                    bgcolor: colorOf(byAttempt.get(s.attempt)),
                                    outline: s.attempt === cursor ? '2px solid #fbbf24' : 'none',
                                    outlineOffset: 1,
                                    opacity: s.attempt >= scheduledCount ? 0.7 : 1,
                                }}
                            />
                        ))}
                    </Stack>
                ))}
        </Stack>
    )
}
