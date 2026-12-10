import { FormEvent, useState } from 'react';
import {
  runForm,
  type ComfortableHoursResult,
  type CoolestRouteResult,
  type DestinationRoutesResult,
  type FormRequest,
  type FormResponse,
  type FormTask,
  type InterventionsResult,
  type RouteSummary
} from '../api/form';

/** The supplied SOLWEIG run: 8 July 2026, hourly outputs 01:00–23:00 (CEST). */
const MODEL_DATE = '2026-07-08';
const HOURS = Array.from({ length: 23 }, (_, index) => String(index + 1).padStart(2, '0'));
const COORDINATES = /^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/;

const TASKS: { id: FormTask; label: string }[] = [
  { id: 'comfortable_hours', label: 'When to visit a place' },
  { id: 'coolest_route', label: 'Coolest walk from A to B' },
  { id: 'destinations', label: 'Nearby places with cool routes' },
  { id: 'interventions', label: 'Where to add shade' }
];

/** "Lo scugnizzo" → name; "7.693, 45.061" → longitude, latitude. */
export function placeFields(prefix: 'start' | 'end' | 'origin', value: string): Partial<FormRequest> {
  const match = COORDINATES.exec(value);
  if (match) return { [`${prefix}_lon`]: Number(match[1]), [`${prefix}_lat`]: Number(match[2]) };
  return { [`${prefix}_name`]: value.trim() };
}

const time = (iso: string) => iso.slice(11, 16);
const fixed = (value: number, digits = 1) => value.toFixed(digits);

function RouteRow({ label, route }: { label: string; route: RouteSummary }) {
  return <tr><th scope="row" className="pr-3 text-left font-medium">{label}</th>
    <td className="pr-3">{Math.round(route.distance_m)} m</td>
    <td className="pr-3">{fixed(route.travel_time_min)} min</td>
    <td>{fixed(route.mean_pet_c)} °C</td></tr>;
}

function RouteTable({ rows }: { rows: [string, RouteSummary][] }) {
  return <table className="w-full text-[13px]">
    <thead><tr className="text-left text-xs text-[#626b66]"><th /><th>Distance</th><th>Walk</th><th>Mean UTCI</th></tr></thead>
    <tbody>{rows.map(([label, route]) => <RouteRow key={label} label={label} route={route} />)}</tbody>
  </table>;
}

function Results({ response }: { response: FormResponse }) {
  if (!response.success) return <p role="alert" className="rounded border border-[#d6b7a8] bg-[#fff7f2] p-3 text-xs leading-relaxed">{response.error}</p>;

  if (response.task === 'comfortable_hours') {
    const result = response.results as ComfortableHoursResult;
    return <div><p className="text-xs text-[#626b66]">Hours at {result.destination} with the largest share of the area below 38 °C UTCI.</p>
      <ol className="mt-2 flex flex-col gap-1 text-[13px]">{result.hours.map((hour) =>
        <li key={hour.start_time}>{time(hour.start_time)}–{time(hour.end_time)} · {Math.round(hour.fraction_below_38 * 100)}% below 38 °C</li>)}</ol></div>;
  }

  if (response.task === 'coolest_route') {
    const result = response.results as CoolestRouteResult;
    const { comparison } = result;
    return <div className="flex flex-col gap-2">
      <RouteTable rows={[['Shortest', result.routes.shortest], ['Coolest', result.routes.coolest]]} />
      <p className="text-xs leading-relaxed">The coolest route is {Math.round(comparison.additional_distance_m)} m longer and {fixed(Math.abs(comparison.thermal_difference_c))} °C {comparison.thermal_difference_c <= 0 ? 'cooler' : 'warmer'} on average.</p>
      <p className="text-xs text-[#626b66]">Thermal map: {result.thermal_raster_used}</p>
    </div>;
  }

  if (response.task === 'destinations') {
    const results = response.results as DestinationRoutesResult[];
    if (!results.length) return <p className="text-xs">No reachable places found in this category.</p>;
    return <ol className="flex flex-col gap-3">{results.map((item) =>
      <li key={item.destination.name} className="border-b border-[#dde1dd] pb-2">
        <strong className="text-[13px]">{item.destination.name}</strong>
        {item.destination.address && <span className="text-xs text-[#626b66]"> · {item.destination.address}</span>}
        <RouteTable rows={[['Coolest', item.coolest_route], ['Balanced', item.balanced_route]]} />
      </li>)}</ol>;
  }

  const result = response.results as InterventionsResult;
  return <ol className="flex flex-col gap-1 text-[13px]">{result.candidates.map((candidate) =>
    <li key={candidate.rank}>#{candidate.rank} · {Math.round(candidate.length_m)} m hot, sunny stretch at {fixed(candidate.latitude, 5)}, {fixed(candidate.longitude, 5)}</li>)}</ol>;
}

export function OfflineForm() {
  const [task, setTask] = useState<FormTask>('comfortable_hours');
  const [place, setPlace] = useState('Lo scugnizzo');
  const [start, setStart] = useState('7.693038, 45.061286');
  const [end, setEnd] = useState('Mamma mia');
  const [hour, setHour] = useState('15');
  const [category, setCategory] = useState<'restaurant' | 'grocery' | 'school'>('restaurant');
  const [count, setCount] = useState(5);
  const [pending, setPending] = useState(false);
  const [response, setResponse] = useState<FormResponse | null>(null);

  const departure = `${MODEL_DATE}T${hour}:00:00+02:00`;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const request: FormRequest =
      task === 'comfortable_hours' ? { task, destination_name: place.trim(), top_n: 5 }
        : task === 'coolest_route' ? { task, ...placeFields('start', start), ...placeFields('end', end), departure_time: departure }
          : task === 'destinations' ? { task, ...placeFields('origin', start), category, departure_time: departure, top_n: 2 }
            : { task, top_n: count };
    setPending(true);
    setResponse(null);
    setResponse(await runForm(request));
    setPending(false);
  };

  const field = 'shade-form__field';
  const placeHelp = 'A place name from the dataset, or longitude, latitude.';

  return (
    <form onSubmit={submit} className="shade-form" aria-label="Quick analysis form">
      <div className="shade-form__intro">
        <span className="shade-form__badge">Works without AI</span>
        <p>Run a focused analysis directly on the 8 July 2026 model data.</p>
      </div>
      <label className="flex flex-col gap-1 text-xs">Question
        <select value={task} disabled={pending} onChange={(event) => { setTask(event.target.value as FormTask); setResponse(null); }}>
          {TASKS.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
        </select>
      </label>

      {task === 'comfortable_hours' && <label className="flex flex-col gap-1 text-xs">Place
        <input className={field} value={place} required disabled={pending} onChange={(event) => setPlace(event.target.value)} />
      </label>}

      {(task === 'coolest_route' || task === 'destinations') && <label className="flex flex-col gap-1 text-xs">From
        <input className={field} value={start} required disabled={pending} title={placeHelp} onChange={(event) => setStart(event.target.value)} />
      </label>}

      {task === 'coolest_route' && <label className="flex flex-col gap-1 text-xs">To
        <input className={field} value={end} required disabled={pending} title={placeHelp} onChange={(event) => setEnd(event.target.value)} />
      </label>}

      {task === 'destinations' && <label className="flex flex-col gap-1 text-xs">Looking for
        <select value={category} disabled={pending} onChange={(event) => setCategory(event.target.value as typeof category)}>
          <option value="restaurant">Restaurants</option>
          <option value="grocery">Grocery stores</option>
          <option value="school">Schools</option>
        </select>
      </label>}

      {(task === 'coolest_route' || task === 'destinations') && <>
        <p className="text-xs text-[#626b66]">{placeHelp}</p>
        <label className="flex flex-col gap-1 text-xs">Leaving at
          <select value={hour} disabled={pending} onChange={(event) => setHour(event.target.value)}>
            {HOURS.map((value) => <option key={value} value={value}>{value}:00</option>)}
          </select>
        </label>
      </>}

      {task === 'interventions' && <label className="flex flex-col gap-1 text-xs">How many locations
        <input className={field} type="number" min={1} max={20} value={count} disabled={pending} onChange={(event) => setCount(Number(event.target.value))} />
      </label>}

      <button type="submit" disabled={pending} className="shade-form__submit">{pending ? 'Calculating…' : 'Run'}<span aria-hidden="true">↗</span></button>
      {pending && <p role="status" className="text-xs text-[#626b66]">{task === 'destinations' ? 'Comparing routes to several places; this can take up to a minute…' : 'Calculating…'}</p>}
      {response && <div aria-live="polite" className="shade-form__result"><span className="shade-form__result-label">Analysis result</span><Results response={response} /></div>}
    </form>
  );
}
