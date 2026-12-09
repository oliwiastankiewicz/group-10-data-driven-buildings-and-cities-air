import '@testing-library/jest-dom/vitest';
import { vi } from 'vitest';

// jsdom has no drawing context; pixel rendering is checked in the browser.
vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);

if (!globalThis.ResizeObserver) {
  globalThis.ResizeObserver = class ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}

if (!window.matchMedia) {
  window.matchMedia = () =>
    ({
      matches: false,
      media: '',
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false
    }) as MediaQueryList;
}
