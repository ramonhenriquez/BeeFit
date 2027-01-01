import { useMemo, useState } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import { useStore } from '../store';
import type { BodyEntry } from '../types';
import { bodySummary, exerciseHistory, exerciseOptions, personalBest, sortBody, upsertBody } from '../lib/progress';
import { formatWeight, fromKg, KG_PER_LB, toKg } from '../lib/workouts';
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

function ExerciseProgress() {
  const { data } = useStore();
  const unit = data.settings.weightUnit;
  const options = useMemo(() => exerciseOptions(data.workouts), [data.workouts]);
  const [key, setKey] = useState('');
  const current = options.find((o) => o.key === key) ?? options[0];
  const history = useMemo(() => (current ? exerciseHistory(data.workouts, current.key) : []), [data.workouts, current]);
  const best = personalBest(history);
  const recent = [...history].reverse().slice(0, 5);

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
          {best && (
            <ul className="stat-row">
              <li><span className="muted small">Best recorded</span><strong data-testid="exercise-best">{formatWeight(best.topWeight, unit)} × {best.topReps}</strong><span className="muted small">{best.date}</span></li>
              <li><span className="muted small">Sessions</span><strong>{history.length}</strong></li>
              <li><span className="muted small">Last session</span><strong>{formatWeight(history[history.length - 1].topWeight, unit)} × {history[history.length - 1].topReps}</strong></li>
            </ul>
          )}
          <LineChart title={`${current.name} top weight`} unit={unit}
            points={history.map((s) => ({ date: s.date, value: fromKg(s.topWeight, unit), label: `${s.date}: ${formatWeight(s.topWeight, unit)} × ${s.topReps}` }))} />
          <h3>Recent sessions</h3>
          <ul className="history-list">
            {recent.map((s) => (
              <li key={s.workoutId} className="food-row">
                <div className="food-main">
                  <span className="food-name">{s.date} · {s.workoutName}</span>
                  <span className="muted small">{s.sets.map((x) => `${x.reps}×${x.weight === 0 ? 'BW' : fromKg(x.weight, unit)}`).join(', ')} {unit} · {s.totalReps} reps · {fromKg(s.volume, unit)} {unit} volume</span>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </article>
  );
}

export function ProgressPage() {
  return (
    <section className="page">
      <header className="page-head">
        <div>
          <h1>Progress</h1>
          <p className="muted">Body weight and lifts from your completed workouts.</p>
        </div>
      </header>
      <div className="progress-grid">
        <BodyWeight />
        <ExerciseProgress />
      </div>
    </section>
  );
}
