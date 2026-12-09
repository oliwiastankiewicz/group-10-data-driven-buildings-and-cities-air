import { AnalysisMap } from '../components/AnalysisMap';
import { HourStrip, ProfileChart } from '../components/AnalysisCharts';
import { Timeline } from '../components/Timeline';
import { defaultThreshold, derive, getScenario, nodes } from '../data/cityData';
import { hourLabel, useAppState } from '../state/AppContext';

export function ThermalPage() {
  const { scenario, hour, threshold, setThreshold, temperature, unit } =
    useAppState();
  const d = derive(scenario, hour, threshold);
  const curve = getScenario(scenario).curve;
  const environments = [nodes[0], nodes[1], nodes[2]];
  const series = environments.map((n, i) => ({
    name: n.name,
    color: ['#C65B4B', '#378B75', '#55AFA5'][i],
    values: curve.map((t) => t + n.shade)
  }));
  return (
    <main className="workspace workspace--wide workspace--headed" id="main">
      <div className="pagehead">
        <div>
          <h1>Thermal analysis</h1>
          <p>
            When does the city become usable? Compare open squares, shaded
            arcades and parks across the day.
          </p>
        </div>
        <span className="chip chip--sim">Simulated hourly profiles</span>
      </div>
      <div className="stage">
        <AnalysisMap />
        <Timeline />
        <ProfileChart title="Hourly temperature profiles" series={series} />
      </div>
      <aside className="panel">
        <div className="panel__head">
          <div>
            <span className="kicker">Thermal comfort</span>
            <h2>Usable hours</h2>
          </div>
          <span className="chip">{hourLabel(hour)}</span>
        </div>
        <section className="psec">
          <span className="kicker">Air temperature</span>
          <div className="tempbig">
            {temperature(d.air)}
            <span className="deg">°{unit}</span>
          </div>
          <span
            className={
              d.air > threshold ? 'chip chip--warn' : 'chip chip--good'
            }
          >
            {d.air > threshold ? 'Above threshold' : 'Within threshold'}
          </span>
          <p>{Math.round(d.usableShare * 100)}% usable public realm</p>
        </section>
        <section className="psec">
          <label htmlFor="thermal-threshold" className="kicker">
            Comfort threshold · {temperature(threshold)} °{unit}
          </label>
          <input
            id="thermal-threshold"
            className="range"
            type="range"
            min="26"
            max="36"
            step="0.5"
            value={threshold}
            aria-valuetext={`${temperature(threshold)} °${unit}`}
            onChange={(e) => setThreshold(Number(e.target.value))}
          />
          <div className="settings-actions">
            {[30, 32, 34].map((t) => (
              <button
                className="btn btn--sm"
                key={t}
                onClick={() => setThreshold(t)}
              >
                {temperature(t)} °{unit}
              </button>
            ))}
            <button
              className="btn btn--sm"
              onClick={() => setThreshold(defaultThreshold)}
            >
              Reset threshold
            </button>
          </div>
          <p className="note">
            Illustrative temperature cutoff, not a medical heat-stress index.
          </p>
        </section>
        <section className="psec">
          <span className="kicker">24-hour usability · select an hour</span>
          {series.map((s) => (
            <div key={s.name}>
              <HourStrip
                label={s.name}
                values={s.values.map((v) => (v <= threshold ? 1 : 0))}
              />
              <p className="note">
                {s.values.slice(0, 24).filter((v) => v <= threshold).length}{' '}
                usable hours
              </p>
            </div>
          ))}
        </section>
        <section className="psec">
          <span className="kicker">District zones · {hourLabel(hour)}</span>
          <table className="data-table">
            <thead>
              <tr>
                <th>Zone</th>
                <th>Mean °{unit}</th>
                <th>Usable spaces</th>
              </tr>
            </thead>
            <tbody>
              {Array.from(new Set(d.nodes.map((n) => n.area))).map((area) => {
                const group = d.nodes.filter((n) => n.area === area);
                return (
                  <tr key={area}>
                    <td>{area}</td>
                    <td>
                      {temperature(
                        group.reduce((sum, n) => sum + n.temp, 0) / group.length
                      )}
                    </td>
                    <td>
                      {group.filter((n) => n.usable).length} / {group.length}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      </aside>
    </main>
  );
}
