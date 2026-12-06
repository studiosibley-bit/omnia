import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

// Inter is bundled with the app (no internet needed). SIL Open Font License.
import '@fontsource-variable/inter/opsz.css'
import '@fontsource-variable/inter/opsz-italic.css'

import './styles/tokens.css'
import './styles/base.css'

import { App } from './app/App'
import { applyThemePreference, loadThemePreference } from './app/theme'
import { applyAppearance, loadAppearance } from './app/palette'
import { applyTextSize, loadTextSize } from './app/preferences'
import { createWorkspaceStore } from './state/workspace'
import { openLinksInBrowser } from './ui/externalLinks'
import { createIndexedDbAdapter, requestPersistentStorage } from './storage/indexeddb'

// Apply the saved theme before first paint to avoid a flash of the wrong theme.
let storage: Storage | undefined
try {
  storage = window.localStorage
} catch {
  storage = undefined
}
applyThemePreference(document.documentElement, loadThemePreference(storage))
applyAppearance(document, loadAppearance(storage))
applyTextSize(document.documentElement, loadTextSize(storage))
openLinksInBrowser()
// Encouragements were removed (D82): forget their saved choices.
try {
  storage?.removeItem('studio.encouragements')
} catch {
  /* Nothing to do. */
}

const store = createWorkspaceStore({ adapter: createIndexedDbAdapter() })

// Save immediately whenever the window is hidden or closed.
const flush = () => void store.getState().flush()
document.addEventListener(
  'visibilitychange',
  () => document.visibilityState === 'hidden' && flush(),
)
window.addEventListener('pagehide', flush)

void requestPersistentStorage()

const root = createRoot(document.getElementById('root')!)
store
  .getState()
  .init()
  .then(() => {
    root.render(
      <StrictMode>
        <App store={store} />
      </StrictMode>,
    )
  })
  .catch((err: unknown) => {
    // Storage unavailable (e.g. a locked-down browser profile). Never render a
    // working-looking app that silently can't save.
    console.error(err)
    root.render(
      <div
        style={{ maxWidth: '32rem', margin: '20vh auto', padding: '0 1rem', textAlign: 'center' }}
      >
        <h1>Omnia can’t open its storage</h1>
        <p style={{ marginTop: '1rem', color: 'var(--color-text-muted)' }}>
          Your work hasn’t been touched. Try closing other Omnia windows and reopening the app.
          Details: {err instanceof Error ? err.message : String(err)}
        </p>
      </div>,
    )
  })
