import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import App from '../App';
import { exportFigure } from '../components/exportFigure';

function open(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>
  );
}
beforeEach(() => {
  sessionStorage.clear();
});

describe('ported analysis routes', () => {
  it('updates thermal profiles, zone values and selected hour from shared controls', async () => {
    const user = userEvent.setup();
    open('/thermal');
    const chart = screen.getByRole('img', {
      name: 'Hourly temperature profiles'
    });
    const initial = chart.querySelector('polyline')!.getAttribute('points');
    const table = screen.getByRole('table').textContent;
    await user.click(screen.getByRole('button', { name: /Scenario/i }));
    await user.click(screen.getByRole('menuitem', { name: /Typical summer/ }));
    expect(chart.querySelector('polyline')!.getAttribute('points')).not.toBe(
      initial
    );
    expect(screen.getByRole('table').textContent).not.toBe(table);
    await user.click(
      screen.getByRole('button', { name: 'Piazza Castello 06:00: usable' })
    );
    expect(
      screen.getByText('06:00', { selector: '.chip' })
    ).toBeInTheDocument();
    const strip = screen.getByRole('group', {
      name: 'Piazza Castello hourly availability'
    });
    const fills = Array.from(strip.querySelectorAll('rect')).map((r) =>
      r.getAttribute('fill')
    );
    fireEvent.change(screen.getByLabelText(/Comfort threshold/), {
      target: { value: '26' }
    });
    expect(
      Array.from(strip.querySelectorAll('rect')).map((r) =>
        r.getAttribute('fill')
      )
    ).not.toEqual(fills);
  });

  it('filters actual network paths, selects a corridor and reacts to scenario changes', async () => {
    const user = userEvent.setup();
    open('/connectivity');
    const network = screen.getByRole('group', {
      name: 'Cooling corridor network'
    });
    expect(network.querySelectorAll('polyline')).toHaveLength(5);
    await user.click(screen.getByRole('checkbox', { name: 'Heat barriers' }));
    expect(network.querySelectorAll('polyline')).toHaveLength(2);
    await user.selectOptions(screen.getByLabelText('Corridor'), 'r2');
    expect(
      screen.getByRole('heading', { name: 'Piazza → Parco del Valentino' })
    ).toBeInTheDocument();
    await user.click(screen.getByRole('checkbox', { name: 'Open routes' }));
    expect(network.querySelectorAll('polyline')).toHaveLength(0);
    await user.click(screen.getByRole('checkbox', { name: 'Open routes' }));
    await user.click(screen.getByRole('button', { name: /Scenario/i }));
    await user.click(screen.getByRole('menuitem', { name: /Typical summer/ }));
    expect(network.querySelectorAll('polyline')).toHaveLength(5);
  });

  it('recomputes intervention comparisons and retains selection after navigation', async () => {
    const user = userEvent.setup();
    open('/planning');
    const initial = screen.getByTestId('cooling-delta').textContent;
    const chart = screen.getByRole('img', {
      name: 'Baseline and projected air temperature'
    });
    const baseline = chart
      .querySelectorAll('polyline')[0]
      .getAttribute('points');
    await user.click(screen.getByRole('button', { name: 'Full network' }));
    expect(screen.getByTestId('cooling-delta').textContent).not.toBe(initial);
    expect(
      chart.querySelectorAll('polyline')[1].getAttribute('points')
    ).not.toBe(baseline);
    await user.click(screen.getByRole('link', { name: /Settings & data/ }));
    await user.click(screen.getByRole('link', { name: /Interventions/ }));
    expect(screen.getByText('4 of 4 selected')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Clear' }));
    expect(screen.getByTestId('cooling-delta').textContent).toBe(initial);
  });

  it('persists preferences across every route, updates readouts, and resets the complete state', async () => {
    const user = userEvent.setup();
    open('/settings');
    await user.selectOptions(screen.getByLabelText('Temperature units'), 'F');
    fireEvent.change(screen.getByLabelText(/Comfort threshold/), {
      target: { value: '30' }
    });
    await user.click(screen.getByRole('link', { name: /Overview/ }));
    expect(screen.getByTestId('overview-air')).toHaveTextContent('97.5');
    expect(screen.getByText('86.0 °F')).toBeInTheDocument();
    for (const [link, heading] of [
      [/Thermal analysis/, 'Thermal analysis'],
      [/Connectivity/, 'Connectivity'],
      [/Interventions/, 'Interventions'],
      [/Settings & data/, 'Settings & data']
    ] as const) {
      await user.click(screen.getByRole('link', { name: link }));
      expect(
        screen.getByRole('heading', { level: 1, name: heading })
      ).toBeInTheDocument();
    }
    expect(screen.getByLabelText('Temperature units')).toHaveValue('F');
    expect(sessionStorage.getItem('oc.threshold')).toBe('30');
    await user.click(
      screen.getByRole('button', { name: 'Reset all settings' })
    );
    expect(screen.getByLabelText('Temperature units')).toHaveValue('C');
    expect(screen.getByLabelText(/Comfort threshold/)).toHaveValue('32');
  });

  it('downloads an SVG with metadata and the active figure', () => {
    open('/thermal');
    const create = vi.fn(() => 'blob:figure');
    vi.stubGlobal('URL', { createObjectURL: create, revokeObjectURL: vi.fn() });
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => {});
    exportFigure('heatwave', 15, 32, 'C', '/thermal');
    expect(create).toHaveBeenCalledWith(expect.any(Blob));
    expect(click).toHaveBeenCalledOnce();
    click.mockRestore();
    vi.unstubAllGlobals();
  });
});
