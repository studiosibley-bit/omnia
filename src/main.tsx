import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

// Fonts are bundled with the app (no internet needed). All are SIL Open Font License.
import '@fontsource-variable/cormorant-garamond/wght.css'
import '@fontsource-variable/cormorant-garamond/wght-italic.css'
import '@fontsource-variable/eb-garamond/wght.css'
import '@fontsource-variable/eb-garamond/wght-italic.css'
import '@fontsource-variable/newsreader/opsz.css'
import '@fontsource-variable/newsreader/opsz-italic.css'
import '@fontsource-variable/inter/opsz.css'

import './styles/tokens.css'
import './styles/base.css'

import { App } from './app/App'
import { applyThemePreference, loadThemePreference } from './app/theme'
import { createWorkspaceStore } from './state/workspace'
import { createIndexedDbAdapter, requestPersistentStorage } from './storage/indexeddb'

// Apply the saved theme before first paint to avoid a flash of the wrong theme.
let storage: Storage | undefined
try {
  storage = window.localStorage
} catch {
  storage = undefined
}
applyThemePreference(document.documentElement, loadThemePreference(storage))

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
        <h1>Story Studio can’t open its storage</h1>
        <p style={{ marginTop: '1rem', color: 'var(--color-text-muted)' }}>
          Your work hasn’t been touched. Try closing other Story Studio windows and reopening the
          app. Details: {err instanceof Error ? err.message : String(err)}
        </p>
      </div>,
    )
  })
