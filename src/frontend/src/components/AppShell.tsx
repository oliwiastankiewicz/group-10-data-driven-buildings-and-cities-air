import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { exportFigure } from './exportFigure';
import { getScenario, scenarios } from '../data/cityData';
import { useAppState } from '../state/AppContext';

interface NavItem {
  to: string;
  idx: string;
  label: string;
  end?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { to: '/', idx: '01', label: 'Overview', end: true },
  { to: '/thermal', idx: '02', label: 'Thermal analysis' },
  { to: '/connectivity', idx: '03', label: 'Connectivity' },
  { to: '/planning', idx: '04', label: 'Interventions' },
  { to: '/settings', idx: '05', label: 'Settings & data' }
];

export function AppShell() {
  const {
    scenario,
    hour,
    threshold,
    unit,
    temperature,
    toastMessage,
    setScenario,
    showToast
  } = useAppState();
  const { pathname } = useLocation();
  const activeScenario = getScenario(scenario);

  useEffect(() => {
    const title =
      NAV_ITEMS.find((item) => item.to === pathname)?.label ?? 'Overview';
    document.title = `OPEN CITY — ${title}`;
  }, [pathname]);

  const [menuOpen, setMenuOpen] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const btnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (
        menuRef.current &&
        !menuRef.current.contains(target) &&
        btnRef.current &&
        !btnRef.current.contains(target)
      ) {
        setMenuOpen(false);
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenuOpen(false);
        setNavOpen(false);
      }
    };

    document.addEventListener('click', onDocClick);
    document.addEventListener('keydown', onKeyDown);

    return () => {
      document.removeEventListener('click', onDocClick);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const handleExport = () => {
    exportFigure(scenario, hour, threshold, unit, pathname);
    showToast('SVG figure downloaded');
  };

  return (
    <div className="app">
      <aside className="rail" aria-label="Primary" data-open={String(navOpen)}>
        <div className="rail__brand">
          <Link className="wordmark" to="/" aria-label="OPEN CITY home">
            <span>Open</span>
            <span>City</span>
          </Link>
          <div className="rail__sub">
            <span className="dot" />
            Torino · Digital twin
          </div>
        </div>

        <nav className="rail__nav">
          {NAV_ITEMS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className="navlink"
              onClick={() => setNavOpen(false)}
            >
              <span className="navlink__idx">{item.idx}</span>
              <span className="navlink__text">{item.label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="rail__spacer" />

        <div className="rail__scenario">
          <span className="kicker">Active scenario</span>
          <strong>{activeScenario.label}</strong>
          <div
            className="mono"
            style={{
              fontSize: '9.5px',
              color: 'var(--ink-3)',
              marginTop: '3px'
            }}
          >
            <span>{activeScenario.date}</span> · peak{' '}
            {temperature(Math.max(...activeScenario.curve))} °{unit}
          </div>
        </div>

        <div className="rail__foot">
          <span className="kicker">4TU / EC³ Winter School</span>
          <span className="kicker" style={{ color: 'var(--color-muted)' }}>
            MVP 0.9 — design prototype
          </span>
        </div>
      </aside>

      <header className="topbar">
        <button
          type="button"
          className="iconbtn rail__toggle"
          aria-label="Open navigation"
          style={{ alignSelf: 'center', marginLeft: '10px' }}
          onClick={() => setNavOpen((v) => !v)}
        >
          <svg width="14" height="12" viewBox="0 0 14 12" aria-hidden="true">
            <path
              d="M0 1h14M0 6h14M0 11h14"
              stroke="currentColor"
              strokeWidth="1.4"
            />
          </svg>
        </button>

        <div className="topbar__loc">
          <span className="kicker">District · 1.2 km² study area</span>
          <strong>Centro — San Salvario, Torino</strong>
        </div>

        <div className="topbar__sep" />

        <div
          className="scenario"
          style={{ alignSelf: 'center', paddingLeft: '14px' }}
        >
          <button
            ref={btnRef}
            type="button"
            className="scenario__btn"
            aria-expanded={menuOpen}
            aria-haspopup="true"
            onClick={(e) => {
              e.stopPropagation();
              setMenuOpen((v) => !v);
            }}
          >
            <span className="scenario__label">
              <span className="kicker">Scenario</span>
              <b>
                <span>{activeScenario.label}</span> ·{' '}
                <span>{activeScenario.date}</span>
              </b>
            </span>
            <svg
              className="scenario__caret"
              width="9"
              height="6"
              viewBox="0 0 9 6"
              aria-hidden="true"
            >
              <path d="M0 0l4.5 6L9 0z" fill="currentColor" />
            </svg>
          </button>

          <div
            ref={menuRef}
            className="menu"
            role="menu"
            data-open={String(menuOpen)}
          >
            {scenarios.map((s) => (
              <button
                key={s.id}
                type="button"
                role="menuitem"
                className="menu__item"
                data-active={String(s.id === scenario)}
                onClick={() => {
                  setScenario(s.id);
                  setMenuOpen(false);
                  showToast(`Scenario · ${s.label} / ${s.date}`);
                }}
              >
                <b>{s.label}</b>
                <span className="mono">{s.date}</span>
                <small>{s.sub}</small>
              </button>
            ))}
          </div>
        </div>

        <div className="topbar__right">
          <span
            className="chip chip--sim"
            title="All values in this prototype are simulated sample data, not measurements."
          >
            <span
              className="dot"
              style={{ background: 'var(--color-olive)' }}
            />
            Simulated scenario
          </span>
          <span
            className="mono"
            style={{ fontSize: '10px', color: 'var(--ink-3)' }}
          >
            MODEL RUN 09:41 CET
          </span>
          <div className="topbar__sep" />
          <button type="button" className="btn" onClick={handleExport}>
            <svg width="11" height="11" viewBox="0 0 11 11" aria-hidden="true">
              <path
                d="M5.5 0v7M2.6 4.4L5.5 7.4l2.9-3M0 9.6h11"
                stroke="currentColor"
                strokeWidth="1.2"
                fill="none"
              />
            </svg>
            <span>Export figure</span>
          </button>
        </div>
      </header>

      <Outlet />

      <div
        className="navscrim"
        data-show={String(navOpen)}
        onClick={() => setNavOpen(false)}
      />

      {toastMessage && (
        <div className="toast" role="status" data-show="true">
          <span className="dot" />
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );
}
