/**
 * The authors' bona fide session of Paper B, on a public page (`/author-trial/bonafide`).
 *
 * Each co-author runs the 56-attempt face session at home, with their own
 * webcam. Everything runs in the browser; the page makes no network call of its
 * own and keeps no frame. At the end one `.fivtrial.json` file is downloaded and
 * sent to the session lead by the participant. See `docs/BONAFIDE_TRIAL.md`.
 */
import { Box, ThemeProvider, createTheme } from '@mui/material'
import CameraView from '@/features/bonafide-trial/components/CameraView'
import { CameraStage, DoneStage, LegendStage, RunStage, WelcomeStage } from '@/features/bonafide-trial/components/Stages'
import { useBonafideSession } from '@/features/bonafide-trial/useBonafideSession'
import { useNoIndex } from '@/features/bonafide-trial/useNoIndex'

/** The page is dark whatever the app theme is: pictograms and rings are drawn for it. */
const theme = createTheme({
    palette: {
        mode: 'dark',
        primary: { main: '#fbbf24' },
        warning: { main: '#fbbf24', contrastText: '#1a1405' },
        background: { default: '#14121b', paper: '#1d1a27' },
    },
    typography: { fontFamily: 'Inter, system-ui, sans-serif' },
})

export default function BonafideTrialPage() {
    useNoIndex()
    const s = useBonafideSession()
    const showCamera = s.stream !== null && s.stage !== 'welcome' && s.stage !== 'done'
    return (
        <ThemeProvider theme={theme}>
            <Box
                sx={{
                    minHeight: '100vh',
                    bgcolor: 'background.default',
                    color: 'text.primary',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: 2.5,
                    px: 2,
                    py: { xs: 2.5, sm: 4 },
                }}
            >
                {showCamera && <CameraView setVideo={s.setVideo} size={s.stage === 'camera' ? 'large' : 'small'} framing={s.framing} />}
                {s.stage === 'welcome' && <WelcomeStage s={s} />}
                {s.stage === 'camera' && <CameraStage s={s} />}
                {s.stage === 'legend' && <LegendStage s={s} />}
                {s.stage === 'run' && <RunStage s={s} />}
                {s.stage === 'done' && <DoneStage s={s} />}
            </Box>
        </ThemeProvider>
    )
}
