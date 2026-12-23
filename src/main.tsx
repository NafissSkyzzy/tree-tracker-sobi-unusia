import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/schibsted-grotesk'
import '@fontsource/ibm-plex-mono/400.css'
import '@fontsource/ibm-plex-mono/500.css'
import 'leaflet/dist/leaflet.css'
import './index.css'
import { App } from '@/app/App'

const container = document.getElementById('root')
if (!container) {
  throw new Error('Root container element #root was not found.')
}

createRoot(container).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
