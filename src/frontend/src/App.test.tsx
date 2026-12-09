import { describe, expect, it, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import App from './App';
import {
  derive,
  connectedHours,
  dayProfile,
  tempColor,
  buildCity
} from './data/cityData';

describe('cityData model', () => {
  it('derives scenario metrics deterministically', () => {
    const heatwave = derive('heatwave', 15, 32.0);
    const typical = derive('typical', 15, 32.0);

    expect(heatwave.air).toBeCloseTo(36.4, 1);
    expect(typical.air).toBeCloseTo(32.0, 1);
    expect(heatwave.nodes).toHaveLength(12);
    expect(heatwave.routes).toHaveLength(5);
    expect(typical.usableShare).toBeGreaterThan(heatwave.usableShare);
  });

  it('computes connected hours, day profile, temp colors, and city blocks', () => {
    expect(connectedHours('typical', 32.0)).toBeGreaterThan(
      connectedHours('heatwave', 32.0)
    );
    expect(connectedHours('typical', 36)).toBeLessThanOrEqual(15);
    expect(dayProfile('heatwave', 32.0)).toHaveLength(25);
    expect(tempColor(22)).toBe('rgb(54,126,155)');
    expect(tempColor(40)).toBe('rgb(198,91,75)');
    expect(buildCity().length).toBeGreaterThan(20);
  });
});

describe('Overview shell and interactivity', () => {
  beforeEach(() => {
    window.sessionStorage.clear();
  });

  it('renders navigation rail, scenario selector, simulated badge, and map canvas', () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <App />
      </MemoryRouter>
    );

    const nav = screen.getByRole('navigation');
    expect(within(nav).getAllByRole('link')).toHaveLength(5);

    expect(screen.getByText('Simulated scenario')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Scenario/i })
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(/3D model of central Torino/i)
    ).toBeInTheDocument();
  });

  it('updates displayed scenario metadata and Overview KPIs when switching scenario', async () => {
    const user = userEvent.setup();

    render(
      <MemoryRouter initialEntries={['/']}>
        <App />
      </MemoryRouter>
    );

    expect(screen.getByTestId('overview-air')).toHaveTextContent('36.4');

    const scenarioBtn = screen.getByRole('button', { name: /Scenario/i });
    await user.click(scenarioBtn);
    await user.click(screen.getByRole('menuitem', { name: /Typical summer/i }));

    expect(screen.getByTestId('overview-air')).toHaveTextContent('32.0');
    expect(screen.getAllByText(/Typical summer/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/03 Jul/i).length).toBeGreaterThan(0);
  });

  it('toggles map layer switches and updates aria-checked state', async () => {
    const user = userEvent.setup();

    render(
      <MemoryRouter initialEntries={['/']}>
        <App />
      </MemoryRouter>
    );

    const thermalSwitch = screen.getByRole('switch', {
      name: /Temperature field/i
    });
    expect(thermalSwitch).toHaveAttribute('aria-checked', 'true');

    await user.click(thermalSwitch);
    expect(thermalSwitch).toHaveAttribute('aria-checked', 'false');
  });
});
