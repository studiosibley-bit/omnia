import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

// Unmount rendered components between tests (automatic only with vitest globals).
afterEach(() => cleanup())

// jsdom gaps that Radix UI and cmdk rely on.
if (typeof window !== 'undefined') {
  window.HTMLElement.prototype.scrollIntoView ??= function () {}
  window.HTMLElement.prototype.hasPointerCapture ??= () => false
  window.HTMLElement.prototype.releasePointerCapture ??= function () {}
  window.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
}
