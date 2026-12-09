import { defaultThreshold } from '../data/cityData';
import { useAppState } from '../state/AppContext';

export function SettingsPage() {
  const {
    threshold,
    setThreshold,
    unit,
    setUnit,
    temperature,
    resetState,
    showToast
  } = useAppState();
  return (
    <main className="workspace workspace--single" id="main">
      <div className="pagehead">
        <div>
          <h1>Settings &amp; data</h1>
          <p>Configure the test bed and understand the figures behind it.</p>
        </div>
      </div>
      <div className="settings-grid">
        <section className="settings-card">
          <span className="kicker">Display preferences</span>
          <h2>Units &amp; comfort</h2>
          <label className="preference">
            Temperature units
            <select
              value={unit}
              onChange={(e) => setUnit(e.target.value as 'C' | 'F')}
            >
              <option value="C">Celsius (°C)</option>
              <option value="F">Fahrenheit (°F)</option>
            </select>
          </label>
          <label className="preference" htmlFor="settings-threshold">
            Comfort threshold · {temperature(threshold)} °{unit}
          </label>
          <input
            id="settings-threshold"
            className="range"
            type="range"
            min="26"
            max="36"
            step="0.5"
            value={threshold}
            aria-valuetext={`${temperature(threshold)} °${unit}`}
            onChange={(e) => setThreshold(Number(e.target.value))}
          />
          <p className="note">
            Preferences persist across routes and reloads in this browser
            session. The underlying model uses Celsius.
          </p>
          <button
            className="btn"
            onClick={() => setThreshold(defaultThreshold)}
          >
            Reset threshold
          </button>
        </section>
        <section className="settings-card">
          <span className="kicker">Data provenance</span>
          <h2>A simulated city</h2>
          <span className="chip chip--sim">Simulated scenario</span>
          <p>
            All temperatures, cooling spaces, network geometries, intervention
            impacts and costs are deterministic sample values for the Torino
            design prototype. They are not measurements or operational guidance.
          </p>
          <p>
            Three illustrative hourly scenarios represent a heatwave, typical
            summer and a river breeze. Local shade and route exposure offsets
            determine usability against your comfort threshold.
          </p>
          <p className="note">
            No live sensor feed or calibrated thermal comfort model is
            connected. Connected hours use fractional chain availability between
            07:00 and 22:00.
          </p>
        </section>
        <section className="settings-card">
          <span className="kicker">Figure export</span>
          <h2>Keep a comparison</h2>
          <p>
            Use Export figure in the top bar on Thermal analysis, Connectivity
            or Interventions to download the current SVG figure with its
            scenario, time and threshold.
          </p>
        </section>
        <section className="settings-card">
          <span className="kicker">Session</span>
          <h2>Restore the baseline</h2>
          <p>
            Reset the scenario, hour, threshold, units, map layers and
            intervention selection.
          </p>
          <button
            className="btn"
            onClick={() => {
              resetState();
              showToast('Baseline restored');
            }}
          >
            Reset all settings
          </button>
        </section>
      </div>
    </main>
  );
}
