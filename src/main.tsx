import '@fontsource/barlow/latin-400.css'
import '@fontsource/barlow/latin-ext-400.css'
import '@fontsource/barlow/latin-500.css'
import '@fontsource/barlow/latin-ext-500.css'
import '@fontsource/barlow/latin-600.css'
import '@fontsource/barlow/latin-ext-600.css'
import '@fontsource/barlow-semi-condensed/latin-600.css'
import '@fontsource/barlow-semi-condensed/latin-ext-600.css'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { demoProject } from './model/demo'
import { boot, useStore } from './model/store'
import { stage } from './scene/stage'
import './styles.css'

void boot(demoProject)
if (import.meta.env.DEV) Object.assign(window, { __store: useStore, __stage: stage })
createRoot(document.getElementById('root')!).render(<App />)
