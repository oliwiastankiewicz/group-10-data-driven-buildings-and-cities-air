import {Link} from 'react-router-dom';
import { useEffect, useRef } from "react";
import { useAppState } from "../state/AppContext";
export type Utility = "layers" | "settings" | "info";
const LAYERS = [
  ["thermal", "Temperature field"],
  ["buildings", "Buildings"],
  ["routes", "Cooling routes"],
  ["nodes", "Cooling nodes"],
  ["barriers", "Heat barriers"],
] as const;

export function WorkspaceUtilities({
  utility,
  setUtility,
  reset,
}: {
  utility: Utility | null;
  setUtility: (value: Utility | null) => void;
  reset: () => void;
}) {
  const {
    colorblind,
    setColorblind,
    highContrast,
    setHighContrast,
    layers,
    toggleLayer,
    unit,
    setUnit,
    threshold,
    setThreshold,
    temperature,
  } = useAppState();
  const utilitiesRef = useRef<HTMLDivElement>(null);
  const utilityButton = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    const dismiss = (event: PointerEvent) => {
      if (!utilitiesRef.current?.contains(event.target as Node))
        setUtility(null);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && utility) {
        setUtility(null);
        utilityButton.current?.focus();
      }
    };
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("keydown", escape);
    };
  }, [utility, setUtility]);
  const toggleUtility = (value: Utility, button: HTMLButtonElement) => {
    utilityButton.current = button;
    setUtility(utility === value ? null : value);
  };
  return (
    <div className="toolbar-actions" ref={utilitiesRef}>
      {(["layers", "settings", "info"] as const).map((value) => (
        <button
          key={value}
          aria-label={value[0].toUpperCase() + value.slice(1)}
          title={value[0].toUpperCase() + value.slice(1)}
          aria-expanded={utility === value}
          aria-controls="workspace-utility"
          onClick={(e) => toggleUtility(value, e.currentTarget)}
        >
          <svg
            className="utility-icon"
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            aria-hidden="true"
          >
            {value === "layers" ? (
              <path d="m3 8 9-5 9 5-9 5-9-5Zm0 5 9 5 9-5M3 18l9 5 9-5" />
            ) : value === "settings" ? (
              <>
                <circle cx="12" cy="12" r="4" />
                <path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2" />
              </>
            ) : (
              <>
                <circle cx="12" cy="12" r="9" />
                <path d="M12 10v7m0-11v1" />
              </>
            )}
          </svg>
          <span>{value[0].toUpperCase() + value.slice(1)}</span>
        </button>
      ))}
      {utility && (
        <section
          id="workspace-utility"
          className="utility-popover"
          role="dialog"
          aria-label={utility[0].toUpperCase() + utility.slice(1)}
        >
          <div className="utility-heading">
            <h2>{utility[0].toUpperCase() + utility.slice(1)}</h2>
            <button
              aria-label="Close menu"
              onClick={() => {
                setUtility(null);
                utilityButton.current?.focus();
              }}
            >
              ×
            </button>
          </div>
          {utility === "layers" &&
            LAYERS.map(([key, label]) => (
              <label className="check-label" key={key}>
                <input
                  type="checkbox"
                  checked={layers[key]}
                  onChange={() => toggleLayer(key)}
                />
                {label}
              </label>
            ))}
          {utility === "settings" && (
            <>
              <label className="field-label" htmlFor="units">
                Temperature units
              </label>
              <select
                id="units"
                value={unit}
                onChange={(e) => setUnit(e.target.value as "C" | "F")}
              >
                <option value="C">Celsius (°C)</option>
                <option value="F">Fahrenheit (°F)</option>
              </select>
              <label className="field-label" htmlFor="settings-threshold">
                Comfort threshold{" "}
                <span>
                  {temperature(threshold)} °{unit}
                </span>
              </label>
              <input
                id="settings-threshold"
                type="range"
                min="26"
                max="36"
                step="0.5"
                value={threshold}
                aria-valuetext={`${temperature(threshold)} °${unit}`}
                onChange={(e) => setThreshold(Number(e.target.value))}
              />
              <label className="check-label"><input type="checkbox" checked={highContrast} onChange={(e) => setHighContrast(e.target.checked)} />High contrast</label>
              <label className="check-label"><input type="checkbox" checked={colorblind} onChange={(e) => setColorblind(e.target.checked)} />Colorblind-friendly palette</label>
              <button className="reset-settings" onClick={reset}>
                Reset all settings
              </button>
            </>
          )}
          {utility === "info" && (
            <>
              <p><Link to="/data">Open supplied SOLWEIG data</Link></p>
              <p>
                Temperatures, cooling spaces, routes, intervention effects and
                costs are deterministic sample data for Torino. No live sensor
                feed or calibrated thermal-comfort model is connected.
              </p>
              <p>
                Usability compares local temperature with your comfort
                threshold. Connected hours measure fractional chain availability
                from 07:00 to 22:00.
              </p>
              <p>
                Selected interventions apply across views. Before shows the
                baseline; After shows their projected effects. Preferences last
                for this browser session.
              </p>
            </>
          )}
        </section>
      )}
    </div>
  );
}
