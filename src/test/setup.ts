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
  // The map canvas (React Flow) reads the zoom level from the viewport's transform.
  ;(window as unknown as { DOMMatrixReadOnly: unknown }).DOMMatrixReadOnly ??= class {
    m22: number
    constructor(transform?: string) {
      const scale = transform?.match(/scale\(([0-9.]+)\)/)?.[1]
      this.m22 = scale ? Number(scale) : 1
    }
  }
}
