import { AnalysisMap } from '../components/AnalysisMap';
import { HourStrip, ProfileChart } from '../components/AnalysisCharts';
import { Timeline } from '../components/Timeline';
import {
  chainCredit,
  connectedHours,
  dayProfile,
  derive,
  interventions,
  modsFor
} from '../data/cityData';
import { hourLabel, useAppState } from '../state/AppContext';

export function PlanningPage() {
  const {
    scenario,
    hour,
    threshold,
    activeInterventions: active,
    setActiveInterventions: setActive,
    unit,
    temperature
  } = useAppState();
  const mods = modsFor(active);
  const before = derive(scenario, hour, threshold);
  const after = derive(scenario, hour, threshold, mods);
  const beforeH = connectedHours(scenario, threshold),
    afterH = connectedHours(scenario, threshold, mods);
  const cost = interventions
    .filter((i) => active.includes(i.id))
    .reduce(
      (sum, i) =>
        sum +
        Number(i.cost.replace(/[^\d.]/g, '')) *
          (i.cost.includes('M') ? 1000000 : 1000),
      0
    );
  const metrics = [
    [
      'Cooling spaces usable',
      before.accessibleNodes,
      after.accessibleNodes,
      '/ 12'
    ],
    ['Connected outdoor hours', beforeH.toFixed(1), afterH.toFixed(1), 'h'],
    [
      'Usable public realm',
      Math.round(before.usableShare * 100),
      Math.round(after.usableShare * 100),
      '%'
    ]
  ];
  return (
    <main className="workspace workspace--wide workspace--headed" id="main">
      <div className="pagehead">
        <div>
          <h1>Interventions</h1>
          <p>
            Four moves, tested together. Compare the baseline with a simulated
            cooling investment.
          </p>
        </div>
        <span className="chip">{active.length} of 4 selected</span>
      </div>
      <div className="stage planning-stage">
        <AnalysisMap mods={mods} />
        <Timeline />
        <section className="compare">
          <div className="compare__head">
            <span className="kicker">Chain availability · 24 h</span>
            <span className="compare__delta">
              +{(afterH - beforeH).toFixed(1)} h connected
            </span>
          </div>
          <HourStrip
            label="Baseline"
            values={Array.from({ length: 24 }, (_, h) =>
              chainCredit(scenario, h, threshold)
            )}
          />
          <HourStrip
            label="With selection"
            values={Array.from({ length: 24 }, (_, h) =>
              chainCredit(scenario, h, threshold, mods)
            )}
          />
        </section>
        <ProfileChart
          title="Baseline and projected air temperature"
          series={[
            {
              name: 'Baseline',
              color: '#C65B4B',
              values: dayProfile(scenario, threshold).map((p) => p.air)
            },
            {
              name: 'With selection',
              color: '#378B75',
              values: dayProfile(scenario, threshold, mods).map((p) => p.air)
            }
          ]}
        />
      </div>
      <aside className="panel">
        <div className="panel__head">
          <div>
            <span className="kicker">Intervention set · {hourLabel(hour)}</span>
            <h2>Test bed</h2>
          </div>
          <span className="mono">
            {new Intl.NumberFormat('en', {
              style: 'currency',
              currency: 'EUR',
              notation: 'compact',
              maximumFractionDigits: 2
            }).format(cost)}
          </span>
        </div>
        <section className="psec">
          <div className="settings-actions">
            <button
              className="btn btn--sm"
              onClick={() => setActive(['shade', 'link'])}
            >
              Quick shade
            </button>
            <button
              className="btn btn--sm"
              onClick={() => setActive(interventions.map((i) => i.id))}
            >
              Full network
            </button>
            <button className="btn btn--sm" onClick={() => setActive([])}>
              Clear
            </button>
          </div>
          {interventions.map((i) => (
            <div className="intcard" key={i.id} data-on={active.includes(i.id)}>
              <div className="intcard__top">
                <span className="intcard__tag">{i.tag}</span>
                <button
                  className="switch"
                  role="switch"
                  aria-label={i.title}
                  aria-checked={active.includes(i.id)}
                  onClick={() =>
                    setActive(
                      active.includes(i.id)
                        ? active.filter((id) => id !== i.id)
                        : [...active, i.id]
                    )
                  }
                />
              </div>
              <div className="intcard__title">{i.title}</div>
              <div className="intcard__meta">
                <span>{i.where}</span>
                <span>{i.cost}</span>
              </div>
              <p className="note">{i.effort}</p>
            </div>
          ))}
        </section>
        <section className="psec">
          <span className="kicker">Effect at {hourLabel(hour)}</span>
          {metrics.map(([label, b, a, suffix]) => (
            <div className="delta" key={label}>
              <span className="delta__label">{label}</span>
              <span className="delta__nums">
                <b>{b}</b>
                <span className="delta__arrow">→</span>
                <b>{a}</b>
                <small>{suffix}</small>
              </span>
            </div>
          ))}
          <p data-testid="cooling-delta">
            Air temperature: {temperature(before.air)} →{' '}
            {temperature(after.air)} °{unit}
          </p>
          <p className="note">
            Illustrative impact from fixed, additive profiles. Costs are
            exercise placeholders; cooling and delivery times are not measured
            or validated predictions. Selection persists across navigation and
            is previewed on this page.
          </p>
        </section>
      </aside>
    </main>
  );
}
