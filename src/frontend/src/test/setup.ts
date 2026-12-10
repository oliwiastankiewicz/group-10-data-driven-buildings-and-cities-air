import '@testing-library/jest-dom/vitest';
import { beforeEach, vi } from 'vitest';
import { apiClient } from '../api/client';
import { thermalFixture } from './thermalFixture';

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


beforeEach(() => {
  apiClient.defaults.adapter = async (config) => {
    if (config.url !== '/analysis/thermal') throw new Error('Unmocked test HTTP request');
    const params = config.params;
    return { data: thermalFixture({ scenario: params.scenario, hour: params.hour, threshold: params.threshold,
      activeInterventions: params.interventions ? params.interventions.split(',') : [], comparison: params.comparison }),
      status: 200, statusText: 'OK', headers: {}, config };
  };
});
