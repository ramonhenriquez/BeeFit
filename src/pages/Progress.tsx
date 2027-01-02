import { useMemo, useState } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import { useStore } from '../store';
import type { BodyEntry, Measure, WorkoutExercise } from '../types';
import { MUSCLE_LABELS } from '../types';
import { bodySummary, exerciseHistory, exerciseOptions, muscleFrequency, personalRecords, sortBody, upsertBody, weeklyWorkouts, type ExerciseSession } from '../lib/progress';
import { distanceUnit, formatDuration, formatSet, formatWeight, fromKg, fromKm, KG_PER_LB, measureOf, toKg, type WeightUnit } from '../lib/workouts';
import { exerciseInfo } from '../data/exercises';
import { isoDate } from '../lib/nutrition';
import { Button, EmptyState, Field, IconButton, NumberInput, useConfirm } from '../components/ui';
import { LineChart } from '../components/LineChart';

const signed = (n: number, unit: string) => `${n > 0 ? '+' : ''}${n} ${unit}`;

function BodyWeight() {
  const { data, update, toast } = useStore();
  const confirm = useConfirm();
  const unit = data.settings.weightUnit;
  const [date, setDate] = useState(isoDate);
  const [value, setValue] = useState(NaN);
  const [editingId, setEditingId] = useState<string | undefined>();
  const [error, setError] = useState('');
  const entries = useMemo(() => sortBody(data.body), [data.body]);
  const summary = bodySummary(entries);

  const save = () => {
    if (!(value > 0)) return setError(`Enter a weight above 0 ${unit}.`);
    if (!date) return setError('Choose a date.');
    const replaces = data.body.find((e) => e.date === date && e.id !== editingId);
    update((d) => ({ ...d, body: upsertBody(d.body, date, toKg(value, unit), editingId) }));
    toast(replaces ? `Replaced the ${date} entry.` : editingId ? 'Measurement updated.' : 'Measurement saved.');
    setError(''); setValue(NaN); setEditingId(undefined); setDate(isoDate());
  };
  const edit = (e: BodyEntry) => {
    setEditingId(e.id); setDate(e.date);
    setValue(unit === 'kg' ? e.weight : Math.round((e.weight / KG_PER_LB) * 100) / 100);
  };
  const remove = async (e: BodyEntry) => {
    if (await confirm({ title: `Delete the ${e.date} measurement?`, confirmLabel: 'Delete', danger: true })) {
      update((d) => ({ ...d, body: d.body.filter((x) => x.id !== e.id) }));
      if (editingId === e.id) { setEditingId(undefined); setValue(NaN); }
    }
  };

  return (
    <article className="panel progress-panel" aria-label="Body weight">
      <header className="panel-head"><h2>Body weight</h2></header>
      {summary && (
        <ul className="stat-row">
          <li><span className="muted small">Latest</span><strong data-testid="body-latest">{formatWeight(summary.latest.weight, unit)}</strong><span className="muted small">{summary.latest.date}</span></li>
          <li><span className="muted small">Since first entry</span><strong>{signed(fromKg(summary.change, unit), unit)}</strong></li>
          <li><span className="muted small">Last 30 days</span><strong>{summary.change30 === null ? '—' : signed(fromKg(summary.change30, unit), unit)}</strong></li>
        </ul>
      )}
      <div className="body-form">
        <Field label="Date"><input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
        <Field label={`Weight (${unit})`}><NumberInput value={value} onChange={setValue} /></Field>
        <Button variant="primary" onClick={save}>{editingId ? 'Save changes' : 'Add measurement'}</Button>
        {editingId && <Button variant="ghost" onClick={() => { setEditingId(undefined); setValue(NaN); setDate(isoDate()); }}>Cancel</Button>}
      </div>
      {error && <p className="field-error" role="alert">{error}</p>}
      {entries.length > 0 && (
        <>
          <LineChart title="Body weight" unit={unit}
            points={entries.map((e) => ({ date: e.date, value: fromKg(e.weight, unit), label: `${e.date}: ${formatWeight(e.weight, unit)}` }))} />
          <ul className="food-list">
            {[...entries].reverse().map((e) => (
              <li key={e.id} className="food-row">
                <div className="food-main"><span className="food-name">{formatWeight(e.weight, unit)}</span><span className="muted small">{e.date}</span></div>
                <IconButton label={`Edit ${e.date} measurement`} onClick={() => edit(e)}><Pencil size={16} /></IconButton>
                <IconButton label={`Delete ${e.date} measurement`} onClick={() => remove(e)}><Trash2 size={16} /></IconButton>
              </li>
            ))}
          </ul>
        </>
      )}
    </article>
  );
}

/** The value charted for an exercise, by how it is measured. */
function chartValue(s: ExerciseSession, m: Measure, unit: WeightUnit): { value: number; label: string; title: string; unit: string } {
  if (m === 'cardio') {
    const km = Math.max(0, ...s.sets.map((x) => x.distance ?? 0));
    if (km > 0) return { value: fromKm(km, unit), label: `${fromKm(km, unit)} ${distanceUnit(unit)}`, title: 'distance', unit: distanceUnit(unit) };
    const sec = s.sets.reduce((n, x) => n + (x.seconds ?? 0), 0);
    return { value: Math.round(sec / 60), label: formatDuration(sec), title: 'minutes', unit: 'min' };
  }
  if (m === 'time') { const sec = Math.max(0, ...s.sets.map((x) => x.seconds ?? 0)); return { value: sec, label: `${sec} s`, title: 'longest hold', unit: 's' }; }
  if (m === 'bodyweight' && s.topWeight === 0) { const r = Math.max(...s.sets.map((x) => x.reps)); return { value: r, label: `${r} reps`, title: 'most reps', unit: 'reps' }; }
  return { value: fromKg(s.topWeight, unit), label: `${formatWeight(s.topWeight, unit)} × ${s.topReps}`, title: 'top weight', unit };
}

function useMeasureOf() {
  const { data } = useStore();
  const byId = useMemo(() => new Map(data.exercises.map((x) => [x.id, x])), [data.exercises]);
  return (e: Pick<WorkoutExercise, 'exerciseId' | 'measure'>) => measureOf(e.exerciseId ? byId.get(e.exerciseId) : undefined, e.exerciseId, e.measure);
}

function ExerciseProgress() {
  const { data } = useStore();
  const unit = data.settings.weightUnit;
  const measureFor = useMeasureOf();
  const options = useMemo(() => exerciseOptions(data.workouts), [data.workouts]);
  const [key, setKey] = useState('');
  const current = options.find((o) => o.key === key) ?? options[0];
  const history = useMemo(() => (current ? exerciseHistory(data.workouts, current.key) : []), [data.workouts, current]);
  const measure = current ? measureFor({ exerciseId: current.key.startsWith('name:') ? undefined : current.key, measure: data.workouts.flatMap((w) => w.exercises).find((e) => (e.exerciseId ?? '') === current.key)?.measure }) : 'weight';
  const fmt = { weight: (kg: number) => formatWeight(kg, unit), time: (s: number) => (measure === 'cardio' ? formatDuration(s) : `${s} s`), distance: (km: number) => `${fromKm(km, unit)} ${distanceUnit(unit)}` };
  const records = personalRecords(history, measure, fmt);
  const recent = [...history].reverse().slice(0, 5);
  const last = history[history.length - 1];
  const chart = history.map((s) => chartValue(s, measure, unit));
  return (
    <article className="panel progress-panel" aria-label="Exercise progress">
      <header className="panel-head"><h2>Exercise progress</h2></header>
      {!current ? <EmptyState title="No completed workouts yet">Finish a workout in Training to see progress here.</EmptyState> : (
        <>
          <Field label="Exercise">
            <select value={current.key} onChange={(e) => setKey(e.target.value)}>
              {options.map((o) => <option key={o.key} value={o.key}>{o.name} ({o.sessions})</option>)}
            </select>
          </Field>
          <ul className="stat-row" aria-label="Records for this exercise">
            {records.map((r, i) => (
              <li key={r.label}><span className="muted small">{r.label}</span><strong data-testid={i === 0 ? 'exercise-best' : undefined}>{r.text}</strong><span className="muted small">{r.date}</span></li>
            ))}
            <li><span className="muted small">Sessions</span><strong>{history.length}</strong></li>
            {last && <li><span className="muted small">Last session</span><strong>{chartValue(last, measure, unit).label}</strong><span className="muted small">{last.date}</span></li>}
          </ul>
          <LineChart title={`${current.name} ${chart[0]?.title ?? ''}`} unit={chart[0]?.unit ?? unit}
            points={history.map((s, i) => ({ date: s.date, value: chart[i].value, label: `${s.date}: ${chart[i].label}` }))} />
          <h3>Recent sessions</h3>
          <ul className="history-list">
            {recent.map((s) => (
              <li key={s.workoutId} className="food-row">
                <div className="food-main">
                  <span className="food-name">{s.date} · {s.workoutName}</span>
                  <span className="muted small">{s.sets.map((x) => formatSet(x, measure, unit)).join(', ')}{measure === 'weight' || s.volume > 0 ? ` · ${s.totalReps} reps · ${fromKg(s.volume, unit)} ${unit} volume` : measure === 'bodyweight' ? ` · ${s.totalReps} reps` : ''}</span>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </article>
  );
}

function TrainingFrequency() {
  const { data } = useStore();
  const today = isoDate();
  const byId = useMemo(() => new Map(data.exercises.map((x) => [x.id, x])), [data.exercises]);
  const weeks = useMemo(() => weeklyWorkouts(data.workouts, today, 8), [data.workouts, today]);
  const muscles = useMemo(() => muscleFrequency(data.workouts, (e) => (e.exerciseId ? byId.get(e.exerciseId)?.muscle ?? exerciseInfo(e.exerciseId)?.muscle : undefined), today, 30), [data.workouts, byId, today]);
  const last4 = weeks.slice(-4).reduce((n, w) => n + w.count, 0);
  return (
    <article className="panel progress-panel" aria-label="Training frequency">
      <header className="panel-head"><h2>Training frequency</h2></header>
      {!data.workouts.length ? <EmptyState title="No completed workouts yet">Your weekly count and the muscle groups you train appear here.</EmptyState> : (
        <>
          <ul className="stat-row">
            <li><span className="muted small">This week</span><strong data-testid="workouts-this-week">{weeks[weeks.length - 1].count}</strong></li>
            <li><span className="muted small">Last 4 weeks</span><strong>{last4}</strong><span className="muted small">{Math.round((last4 / 4) * 10) / 10} a week</span></li>
            <li><span className="muted small">All time</span><strong>{data.workouts.length}</strong></li>
          </ul>
          <table className="freq-table" aria-label="Workouts per week">
            <thead><tr><th>Week of</th><th className="num">Workouts</th></tr></thead>
            <tbody>{[...weeks].reverse().map((w) => <tr key={w.week}><td>{w.week}</td><td className="num">{w.count}</td></tr>)}</tbody>
          </table>
          <h3>Muscle groups, last 30 days</h3>
          {muscles.length === 0 ? <p className="muted">No library exercises in the last 30 days.</p> : (
            <table className="freq-table" aria-label="Muscle groups trained in the last 30 days">
              <thead><tr><th>Muscle group</th><th className="num">Sessions</th><th className="num">Sets</th><th>Last</th></tr></thead>
              <tbody>{muscles.map((m) => <tr key={m.muscle}><td>{MUSCLE_LABELS[m.muscle]}</td><td className="num">{m.sessions}</td><td className="num">{m.sets}</td><td>{m.last}</td></tr>)}</tbody>
            </table>
          )}
        </>
      )}
    </article>
  );
}

function PersonalRecordsList() {
  const { data } = useStore();
  const unit = data.settings.weightUnit;
  const measureFor = useMeasureOf();
  const rows = useMemo(() => exerciseOptions(data.workouts).map((o) => {
    const snap = data.workouts.flatMap((w) => w.exercises).find((e) => (e.exerciseId ?? `name:${e.name.trim().toLowerCase()}`) === o.key);
    const m = measureFor({ exerciseId: snap?.exerciseId, measure: snap?.measure });
    const fmt = { weight: (kg: number) => formatWeight(kg, unit), time: (s: number) => (m === 'cardio' ? formatDuration(s) : `${s} s`), distance: (km: number) => `${fromKm(km, unit)} ${distanceUnit(unit)}` };
    return { o, best: personalRecords(exerciseHistory(data.workouts, o.key), m, fmt)[0] };
  }).filter((r) => r.best), [data.workouts, unit, measureFor]);
  if (!rows.length) return null;
  return (
    <article className="panel progress-panel" aria-label="Personal records">
      <header className="panel-head"><h2>Personal records</h2></header>
      <table className="freq-table">
        <thead><tr><th>Exercise</th><th>Best</th><th>Date</th></tr></thead>
        <tbody>{rows.map(({ o, best }) => <tr key={o.key}><td>{o.name}</td><td>{best!.text}</td><td>{best!.date}</td></tr>)}</tbody>
      </table>
    </article>
  );
}

export function ProgressPage() {
  return (
    <section className="page">
      <header className="page-head">
        <div>
          <h1>Progress</h1>
          <p className="muted">Body weight, personal records and training frequency from your completed workouts.</p>
        </div>
      </header>
      <div className="progress-grid">
        <BodyWeight />
        <ExerciseProgress />
        <TrainingFrequency />
        <PersonalRecordsList />
      </div>
    </section>
  );
}
