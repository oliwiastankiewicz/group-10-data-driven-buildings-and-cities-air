import type { AnalysisMode } from './Workspace';
export const MODES: [AnalysisMode, string, string][] = [['thermal', 'Thermal', '/thermal'], ['connectivity', 'Connectivity', '/connectivity'], ['interventions', 'Interventions', '/planning']];
export function WorkspaceModeTabs({ mode, onSelect }: { mode: AnalysisMode; onSelect: (path: string) => void }) { return (
        <div
          role="tablist"
          aria-label="Map view"
          className="mode-tabs"
          onKeyDown={(e) => {
            if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key))
              return;
            e.preventDefault();
            const index = MODES.findIndex((m) => m[0] === mode);
            const next =
              e.key === 'Home'
                ? 0
                : e.key === 'End'
                  ? 2
                  : (index + (e.key === 'ArrowRight' ? 1 : 2)) % 3;
            onSelect(MODES[next][2]);
            e.currentTarget
              .querySelectorAll<HTMLButtonElement>('[role="tab"]')[next].focus();
          }}
        >
          {MODES.map(([id, label, path]) => (
            <button
              key={id}
              role="tab"
              id={`tab-${id}`}
              aria-selected={mode === id}
              aria-controls="analysis-panel"
              tabIndex={mode === id ? 0 : -1}
              onClick={() => onSelect(path)}
            >
              {label}
            </button>
          ))}
        </div>
); }
