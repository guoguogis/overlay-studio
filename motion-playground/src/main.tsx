import { StrictMode, lazy, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './captions/captions.css'
import App from './App.tsx'
import { ExportView } from './ExportView.tsx'
import { EulaGate } from './EulaGate.tsx'
import { CrashGate } from './CrashGate.tsx'

// ?export=1 → 导出专用纯净视图(透明底,仅动效,供无头浏览器逐帧截图)
const StyleGallery = import.meta.env.DEV ? lazy(() => import('./effects/styles/StyleGallery').then((m) => ({ default: m.StyleGallery }))) : null;
const FamilyGallery = import.meta.env.DEV ? lazy(() => import('./effects/styles/FamilyGallery').then(m => ({ default: m.FamilyGallery }))) : null;
const PaperScene = import.meta.env.DEV ? lazy(() => import('./effects/styles/PaperScene').then(m => ({ default: m.PaperScene }))) : null;
const MotionGallery = import.meta.env.DEV ? lazy(() => import('./effects/styles/MotionGallery').then(m => ({ default: m.MotionGallery }))) : null;
const isMotionGallery = import.meta.env.DEV && new URLSearchParams(location.search).has('motion-gallery');
const isPaperScene = import.meta.env.DEV && new URLSearchParams(location.search).has('paper-scene');
const isFamilyGallery = import.meta.env.DEV && new URLSearchParams(location.search).has('style-family');
const isStyleGallery = import.meta.env.DEV && new URLSearchParams(location.search).has('style-gallery');
const isExport = new URLSearchParams(location.search).get('export') === '1'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <CrashGate>{ isMotionGallery && MotionGallery ? <Suspense fallback={<div>正在载入动法对照…</div>}><MotionGallery /></Suspense> : isPaperScene && PaperScene ? <Suspense fallback={<div>正在载入整段检查…</div>}><PaperScene /></Suspense> : isFamilyGallery && FamilyGallery ? <Suspense fallback={<div>正在载入整套风格…</div>}><FamilyGallery /></Suspense> : isStyleGallery && StyleGallery ? <Suspense fallback={<div>正在载入风格对照…</div>}><StyleGallery /></Suspense> : isExport ? <ExportView /> : <EulaGate><App /></EulaGate>}</CrashGate>
  </StrictMode>,
)
