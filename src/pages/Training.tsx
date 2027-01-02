import { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Copy, Pencil, Play, Plus, Timer, Trash2, X, Zap } from 'lucide-react';
import { useStore } from '../store';
import type { ActiveWorkout, AppData, Equipment, Exercise, Measure, Muscle, PlannedSet, Routine, RoutineExercise, Workout, WorkoutSet } from '../types';
import { EQUIPMENT, EQUIPMENT_LABELS, MEASURES, MEASURE_LABELS, MOVEMENT_LABELS, MUSCLES, MUSCLE_LABELS } from '../types';
import {
  completedSets, distanceUnit, duplicateRoutine, finishWorkout, formatDuration, formatSet, formatTarget, fromKm, lastPerformance, measureOf, move,
  quickWorkout, startFromRoutine, suggestedSets, toKg, toKm, volumeKg, fromKg, KG_PER_LB, type WeightUnit,
} from '../lib/workouts';
import { exerciseInfo, libraryExercise } from '../data/exercises';
import { PROGRAMS, templateRoutine, type Program, type TemplateDay } from '../data/routineTemplates';
import { isoDate } from '../lib/nutrition';
import { uid } from '../lib/id';
import { Button, Chips, EmptyState, Field, IconButton, Modal, NumberInput, SearchInput, useConfirm } from '../components/ui';

type Tab = 'workout' | 'routines' | 'history' | 'exercises';
type ActiveExercise = ActiveWorkout['exercises'][number];
type ActiveSet = ActiveExercise['sets'][number];

/** Edits a kg value in the user's unit. Blank reports undefined. */
function WeightInput({ kg, unit, onChange, label, placeholder }: { kg: number | undefined; unit: WeightUnit; onChange: (kg: number | undefined) => void; label: string; placeholder?: string }) {
  const shown = kg === undefined ? NaN : unit === 'kg' ? kg : Math.round((kg / KG_PER_LB) * 100) / 100;
  return <NumberInput value={shown} aria-label={label} className="set-input" placeholder={placeholder}
    onChange={(n) => onChange(Number.isNaN(n) || n < 0 ? undefined : toKg(n, unit))} />;
}

const num = (n: number) => (Number.isNaN(n) || n < 0 ? 0 : n);
const matches = (x: Exercise, q: string) => q.split(/\s+/).every((t) => x.name.toLowerCase().includes(t) || (exerciseInfo(x.id)?.primary.join(' ').toLowerCase().includes(t) ?? false));

/** Library exercises a template refers to that the user has deleted come back, so a template always works. */
function withExercises(d: AppData, ids: string[]): AppData {
  const have = new Set(d.exercises.map((x) => x.id));
  const add = [...new Set(ids)].filter((id) => !have.has(id)).map((id) => exerciseInfo(id)).filter((x) => !!x).map((x) => libraryExercise(x!));
  return add.length ? { ...d, exercises: [...d.exercises, ...add] } : d;
}

// ---- Exercise search and filters (shared) ---------------------------------

function useExerciseFilter(list: Exercise[]) {
  const [q, setQ] = useState('');
  const [muscle, setMuscle] = useState<Muscle | 'all'>('all');
  const [equipment, setEquipment] = useState<Equipment | 'all'>('all');
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return list.filter((x) => (muscle === 'all' || x.muscle === muscle) && (equipment === 'all' || x.equipment === equipment) && (!s || matches(x, s)))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [list, q, muscle, equipment]);
  const controls = (
    <div className="exercise-filters">
      <SearchInput value={q} onChange={setQ} placeholder="Search exercises" />
      <Chips<Muscle | 'all'> label="Filter by muscle group" value={muscle} onChange={setMuscle}
        options={[{ value: 'all', label: 'All' }, ...MUSCLES.map((m) => ({ value: m, label: MUSCLE_LABELS[m] }))]} />
      <select aria-label="Filter by equipment" value={equipment} onChange={(e) => setEquipment(e.target.value as Equipment | 'all')}>
        <option value="all">All equipment</option>
        {EQUIPMENT.map((m) => <option key={m} value={m}>{EQUIPMENT_LABELS[m]}</option>)}
      </select>
    </div>
  );
  return { shown, controls, reset: () => { setQ(''); setMuscle('all'); setEquipment('all'); } };
}

/** Pick one or more exercises, in the order tapped. */
function ExerciseBrowser({ title, onAdd, onClose }: { title: string; onAdd: (list: Exercise[]) => void; onClose: () => void }) {
  const { data } = useStore();
  const { shown, controls } = useExerciseFilter(data.exercises);
  const [picked, setPicked] = useState<string[]>([]);
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const add = () => { onAdd(picked.map((id) => data.exercises.find((x) => x.id === id)!).filter(Boolean)); onClose(); };
  return (
    <Modal wide title={title} onClose={onClose}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" disabled={!picked.length} onClick={add}>{picked.length ? `Add ${picked.length} exercise${picked.length === 1 ? '' : 's'}` : 'Select exercises'}</Button></>}>
      {controls}
      {shown.length === 0 ? <p className="muted">No exercises match.</p> : (
        <ul className="pick-list" aria-label="Exercises">
          {shown.map((x) => {
            const n = picked.indexOf(x.id);
            return (
              <li key={x.id}>
                <label className="pick-item">
                  <input type="checkbox" checked={n >= 0} onChange={() => toggle(x.id)} aria-label={x.name} />
                  <span className="pick-main"><span>{x.name}</span><span className="muted small">{MUSCLE_LABELS[x.muscle]} · {EQUIPMENT_LABELS[x.equipment]}</span></span>
                  {n >= 0 && <span className="tag" aria-hidden>{n + 1}</span>}
                </label>
              </li>
            );
          })}
        </ul>
      )}
    </Modal>
  );
}

// ---- Set fields by measure --------------------------------------------------

/** The two value columns for a set, by how the exercise is measured. */
function SetValues({ set, measure, unit, label, onChange }: { set: WorkoutSet; measure: Measure; unit: WeightUnit; label: string; onChange: (patch: Partial<WorkoutSet>) => void }) {
  if (measure === 'cardio') {
    return <>
      <NumberInput value={set.seconds === undefined ? NaN : Math.round((set.seconds / 60) * 100) / 100} aria-label={`${label} minutes`} className="set-input" placeholder="min"
        onChange={(n) => onChange({ seconds: Number.isNaN(n) ? undefined : Math.round(num(n) * 60) })} />
      <NumberInput value={set.distance === undefined ? NaN : fromKm(set.distance, unit)} aria-label={`${label} distance (${distanceUnit(unit)})`} className="set-input" placeholder={distanceUnit(unit)}
        onChange={(n) => onChange({ distance: Number.isNaN(n) ? undefined : toKm(num(n), unit) })} />
    </>;
  }
  const first = measure === 'time'
    ? <NumberInput value={set.seconds ?? NaN} aria-label={`${label} seconds`} className="set-input" placeholder="s" onChange={(n) => onChange({ seconds: Number.isNaN(n) ? undefined : num(n) })} />
    : <NumberInput value={set.reps} aria-label={`${label} reps`} className="set-input" onChange={(n) => onChange({ reps: num(n) })} />;
  return <>
    {first}
    <WeightInput kg={set.weight || (measure === 'weight' ? 0 : undefined)} unit={unit} label={`${label} weight`} placeholder={measure === 'weight' ? unit : `+${unit}`}
      onChange={(kg) => onChange({ weight: kg ?? 0 })} />
  </>;
}

const HEADS: Record<Measure, [string, string]> = { weight: ['Reps', 'Weight'], bodyweight: ['Reps', 'Added'], time: ['Seconds', 'Added'], cardio: ['Minutes', 'Distance'] };

// ---- Rest timer -----------------------------------------------------------

const REST_KEY = 'beefit:rest-end';
function useRestTimer() {
  const [end, setEnd] = useState<number | null>(() => { const v = Number(sessionStorage.getItem(REST_KEY)); return v > Date.now() ? v : null; });
  const [, tick] = useState(0);
  useEffect(() => {
    if (end === null) { sessionStorage.removeItem(REST_KEY); return; }
    sessionStorage.setItem(REST_KEY, String(end));
    const t = setInterval(() => { if (Date.now() >= end) { setEnd(null); navigator.vibrate?.(200); } else tick((n) => n + 1); }, 500);
    return () => clearInterval(t);
  }, [end]);
  return { left: end === null ? 0 : Math.max(0, Math.ceil((end - Date.now()) / 1000)), start: (sec: number) => setEnd(Date.now() + sec * 1000), add: (sec: number) => setEnd((e) => (e ?? Date.now()) + sec * 1000), stop: () => setEnd(null) };
}

// ---- Active session -------------------------------------------------------

function ActiveSession({ active }: { active: ActiveWorkout }) {
  const { data, update, toast } = useStore();
  const confirm = useConfirm();
  const unit = data.settings.weightUnit;
  const [adding, setAdding] = useState(false);
  const rest = useRestTimer();
  const exById = useMemo(() => new Map(data.exercises.map((x) => [x.id, x])), [data.exercises]);
  const set = (fn: (a: ActiveWorkout) => ActiveWorkout) => update((d) => (d.activeWorkout ? { ...d, activeWorkout: fn(d.activeWorkout) } : d));
  const editEx = (i: number, fn: (e: ActiveExercise) => ActiveExercise) => set((a) => ({ ...a, exercises: a.exercises.map((e, j) => (j === i ? fn(e) : e)) }));
  const editSet = (i: number, k: number, patch: Partial<ActiveSet>) => editEx(i, (e) => ({ ...e, sets: e.sets.map((x, j) => {
    if (j !== k) return x;
    const next = { ...x, ...patch };
    for (const key of ['seconds', 'distance'] as const) if (next[key] === undefined) delete next[key];
    return next;
  }) }));
  const done = active.exercises.reduce((n, e) => n + e.sets.filter((s) => s.done).length, 0);
  const measure = (e: ActiveExercise) => measureOf(e.exerciseId ? exById.get(e.exerciseId) : undefined, e.exerciseId, e.measure);

  const finish = () => {
    const w = finishWorkout(active);
    if (!w) return toast('Tick off at least one completed set first.');
    update((d) => ({ ...d, workouts: [w, ...d.workouts], activeWorkout: null }));
    rest.stop();
    toast(`Saved ${w.name}: ${completedSets(w)} sets.`);
  };
  const discard = async () => {
    if (await confirm({ title: 'Discard this workout?', message: 'Nothing from this session will be saved.', confirmLabel: 'Discard', danger: true })) {
      update((d) => ({ ...d, activeWorkout: null }));
      rest.stop();
    }
  };
  const addExercises = (list: Exercise[]) => set((a) => ({
    ...a, exercises: [...a.exercises, ...list.map((x) => {
      const m = measureOf(x);
      return { name: x.name, exerciseId: x.id, measure: m, sets: suggestedSets(m, lastPerformance(data.workouts, x.id, x.name)) };
    })],
  }));

  return (
    <article className="panel workout-active" aria-label="Workout in progress">
      <div className="row-2">
        <Field label="Workout name"><input value={active.name} onChange={(e) => set((a) => ({ ...a, name: e.target.value }))} /></Field>
        <Field label="Date"><input type="date" value={active.date} onChange={(e) => e.target.value && set((a) => ({ ...a, date: e.target.value }))} /></Field>
      </div>
      <div className="rest-bar">
        <Chips<string> label="Rest timer" value={String(data.settings.restSec)} onChange={(v) => update((d) => ({ ...d, settings: { ...d.settings, restSec: Number(v) } }))}
          options={[{ value: '0', label: 'No rest timer' }, ...[60, 90, 120, 180].map((s) => ({ value: String(s), label: formatDuration(s) }))]} />
        {rest.left > 0 && (
          <div className="rest-count" role="timer" aria-live="off" aria-label="Rest time left">
            <Timer size={18} aria-hidden /><strong>{formatDuration(rest.left)}</strong>
            <Button size="sm" variant="ghost" onClick={() => rest.add(30)}>+30 s</Button>
            <Button size="sm" variant="ghost" onClick={rest.stop}>Skip rest</Button>
          </div>
        )}
      </div>
      {active.exercises.length === 0 && <p className="muted">Add exercises to start logging.</p>}
      {active.exercises.map((ex, i) => {
        const m = measure(ex);
        const last = lastPerformance(data.workouts, ex.exerciseId, ex.name);
        return (
          <fieldset key={`${ex.exerciseId ?? ex.name}-${i}`} className="ing-editor">
            <legend>{ex.name}</legend>
            <p className="muted small set-context">
                <span className="set-units">{HEADS[m][0]} · {m === 'cardio' ? distanceUnit(unit) : m === 'weight' ? unit : `added ${unit}`}</span>
                {ex.target && <span>Target {ex.target}</span>}
                {last && <span data-testid="last-time">Last time ({last.date}): {last.sets.map((s) => formatSet(s, m, unit)).join(', ')}</span>}
            </p>
            <div className="set-head muted small" aria-hidden><span>Set</span><span>{HEADS[m][0]}</span><span>{HEADS[m][1]}{m === 'weight' ? ` (${unit})` : ''}</span><span>Notes</span><span>Done</span><span /></div>
            {ex.sets.map((s, k) => (
              <div key={k} className={`set-row${s.done ? ' is-done' : ''}`}>
                <span className="muted">{k + 1}</span>
                <SetValues set={s} measure={m} unit={unit} label={`${ex.name} set ${k + 1}`} onChange={(p) => editSet(i, k, p)} />
                <input value={s.notes ?? ''} aria-label={`${ex.name} set ${k + 1} notes`} placeholder="Notes" onChange={(ev) => editSet(i, k, { notes: ev.target.value })} />
                <input type="checkbox" checked={s.done} aria-label={`${ex.name} set ${k + 1} done`}
                  onChange={(ev) => { editSet(i, k, { done: ev.target.checked }); if (ev.target.checked && data.settings.restSec > 0) rest.start(data.settings.restSec); }} />
                <IconButton label={`Remove ${ex.name} set ${k + 1}`} onClick={() => editEx(i, (e) => ({ ...e, sets: e.sets.filter((_, j) => j !== k) }))}><X size={14} /></IconButton>
              </div>
            ))}
            <div className="ing-actions">
              <Button size="sm" icon={<Plus size={14} />} aria-label={`Add set to ${ex.name}`} onClick={() => editEx(i, (e) => {
                const prev = e.sets[e.sets.length - 1];
                const next: ActiveSet = prev ? { ...prev, done: false, notes: undefined } : suggestedSets(m, null)[0];
                delete next.notes;
                return { ...e, sets: [...e.sets, next] };
              })}>Add set</Button>
              <IconButton className="push-end" label={`Move ${ex.name} up`} disabled={i === 0} onClick={() => set((a) => ({ ...a, exercises: move(a.exercises, i, -1) }))}><ArrowUp size={16} /></IconButton>
              <IconButton label={`Move ${ex.name} down`} disabled={i === active.exercises.length - 1} onClick={() => set((a) => ({ ...a, exercises: move(a.exercises, i, 1) }))}><ArrowDown size={16} /></IconButton>
              <IconButton label={`Remove ${ex.name}`} onClick={() => set((a) => ({ ...a, exercises: a.exercises.filter((_, j) => j !== i) }))}><Trash2 size={16} /></IconButton>
            </div>
          </fieldset>
        );
      })}
      <div className="btn-row"><Button icon={<Plus size={18} />} onClick={() => setAdding(true)}>Add exercises</Button></div>
      <Field label="Session notes"><textarea rows={2} value={active.notes ?? ''} onChange={(e) => set((a) => ({ ...a, notes: e.target.value }))} /></Field>
      <div className="btn-row">
        <Button variant="primary" onClick={finish}>Finish workout ({done} set{done === 1 ? '' : 's'} done)</Button>
        <Button variant="ghost" onClick={discard}>Discard</Button>
      </div>
      {adding && <ExerciseBrowser title="Add exercises to this workout" onAdd={addExercises} onClose={() => setAdding(false)} />}
    </article>
  );
}

// ---- Routines -------------------------------------------------------------

function defaultPlan(m: Measure): PlannedSet[] {
  if (m === 'cardio') return [{ reps: 0, seconds: 20 * 60 }];
  if (m === 'time') return [1, 2, 3].map(() => ({ reps: 0, seconds: 30 }));
  return [1, 2, 3].map(() => ({ reps: 8, repsMax: 12 }));
}

function RoutineEditor({ routine, onClose }: { routine?: Routine; onClose: () => void }) {
  const { data, update, toast } = useStore();
  const unit = data.settings.weightUnit;
  const exById = useMemo(() => new Map(data.exercises.map((x) => [x.id, x])), [data.exercises]);
  const exName = (id: string) => exById.get(id)?.name ?? exerciseInfo(id)?.name ?? 'Deleted exercise';
  const [name, setName] = useState(routine?.name ?? '');
  const [notes, setNotes] = useState(routine?.notes ?? '');
  const [items, setItems] = useState<RoutineExercise[]>(() => structuredClone(routine?.exercises ?? []));
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState('');
  const editItem = (i: number, fn: (r: RoutineExercise) => RoutineExercise) => setItems((l) => l.map((r, j) => (j === i ? fn(r) : r)));
  const editSet = (i: number, k: number, patch: Partial<PlannedSet>) => editItem(i, (r) => ({ ...r, sets: r.sets.map((s, j) => {
    if (j !== k) return s;
    const next = { ...s, ...patch };
    for (const key of ['weight', 'repsMax', 'seconds'] as const) if (next[key] === undefined) delete next[key];
    return next;
  }) }));

  const save = () => {
    const n = name.trim();
    if (!n) return setError('Enter a routine name.');
    if (!items.length) return setError('Add at least one exercise.');
    if (items.some((r) => !r.sets.length || r.sets.some((s) => !(s.reps >= 0)))) return setError('Each exercise needs sets with reps of 0 or more.');
    const r: Routine = { id: routine?.id ?? `rt-${uid()}`, name: n, exercises: items };
    if (notes.trim()) r.notes = notes.trim();
    update((d) => ({ ...d, routines: d.routines.some((x) => x.id === r.id) ? d.routines.map((x) => (x.id === r.id ? r : x)) : [...d.routines, r] }));
    toast(`Saved ${r.name}.`);
    onClose();
  };

  return (
    <Modal wide title={routine ? `Edit ${routine.name}` : 'New routine'} onClose={onClose}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" onClick={save}>Save routine</Button></>}>
      <div className="form-grid">
        <Field label="Routine name"><input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Push day" /></Field>
        {items.map((r, i) => {
          const label = exName(r.exerciseId);
          const m = measureOf(exById.get(r.exerciseId), r.exerciseId);
          return (
            <fieldset key={`${r.exerciseId}-${i}`} className="ing-editor">
              <legend>{i + 1}. {label}</legend>
              {r.sets.map((s, k) => (
                <div key={k} className="set-row set-row-plan">
                  <span className="muted">Set {k + 1}</span>
                  {m === 'time' || m === 'cardio' ? (<>
                    <NumberInput value={s.seconds === undefined ? NaN : m === 'cardio' ? s.seconds / 60 : s.seconds} aria-label={`${label} set ${k + 1} target ${m === 'cardio' ? 'minutes' : 'seconds'}`} className="set-input"
                      onChange={(n) => editSet(i, k, { seconds: Number.isNaN(n) ? undefined : Math.round(num(n) * (m === 'cardio' ? 60 : 1)) })} />
                    <span className="muted small">{m === 'cardio' ? 'min' : 's'}</span>
                  </>) : (<>
                    <NumberInput value={s.reps} aria-label={`${label} set ${k + 1} target reps`} className="set-input" onChange={(n) => editSet(i, k, { reps: num(n) })} />
                    <NumberInput value={s.repsMax ?? NaN} aria-label={`${label} set ${k + 1} top of rep range`} className="set-input" placeholder="to"
                      onChange={(n) => editSet(i, k, { repsMax: Number.isNaN(n) || n <= 0 ? undefined : n })} />
                  </>)}
                  {m === 'cardio' ? <span /> : <WeightInput kg={s.weight} unit={unit} label={`${label} set ${k + 1} target weight (${unit})`} placeholder={unit} onChange={(kg) => editSet(i, k, { weight: kg })} />}
                  <IconButton label={`Remove ${label} set ${k + 1}`} onClick={() => editItem(i, (x) => ({ ...x, sets: x.sets.filter((_, j) => j !== k) }))}><X size={14} /></IconButton>
                </div>
              ))}
              <div className="ing-actions">
                <Button size="sm" icon={<Plus size={14} />} onClick={() => editItem(i, (x) => ({ ...x, sets: [...x.sets, { ...(x.sets[x.sets.length - 1] ?? defaultPlan(m)[0]) }] }))}>Add set</Button>
                <IconButton label={`Move ${label} up`} disabled={i === 0} onClick={() => setItems((l) => move(l, i, -1))}><ArrowUp size={16} /></IconButton>
                <IconButton label={`Move ${label} down`} disabled={i === items.length - 1} onClick={() => setItems((l) => move(l, i, 1))}><ArrowDown size={16} /></IconButton>
                <Button size="sm" variant="ghost" onClick={() => setItems((l) => l.filter((_, j) => j !== i))}>Remove exercise</Button>
              </div>
            </fieldset>
          );
        })}
        <div className="btn-row"><Button icon={<Plus size={18} />} onClick={() => setAdding(true)}>Add exercises</Button></div>
        <Field label="Notes" hint="Optional."><textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
        {error && <p className="field-error" role="alert">{error}</p>}
      </div>
      {adding && <ExerciseBrowser title="Add exercises to the routine" onClose={() => setAdding(false)}
        onAdd={(list) => setItems((l) => [...l, ...list.map((x) => ({ exerciseId: x.id, sets: defaultPlan(measureOf(x)) }))])} />}
    </Modal>
  );
}

/** Ready-made programs: start a day now, or copy days into your routines to edit. */
function Templates({ onStart, onCopy }: { onStart: (p: Program, d: TemplateDay) => void; onCopy?: (p: Program, days: TemplateDay[]) => void }) {
  const exName = (id: string) => exerciseInfo(id)?.name ?? id;
  return (
    <section className="group" aria-label="Workout templates">
      <h2 className="group-title">Templates <span className="count">{PROGRAMS.length}</span></h2>
      <ul className="history-list">
        {PROGRAMS.map((p) => (
          <li key={p.id} className="panel">
            <details>
              <summary><strong>{p.name}</strong> <span className="muted small">{p.schedule} · {p.days.length} workout{p.days.length === 1 ? '' : 's'}</span></summary>
              <p className="muted small">{p.about}</p>
              <ul className="food-list">
                {p.days.map((d) => (
                  <li key={d.id} className="food-row">
                    <div className="food-main">
                      <span className="food-name">{d.name}</span>
                      <span className="muted small">{d.exercises.map((e) => `${exName(e.exerciseId)} ${formatTarget(e.sets, exerciseInfo(e.exerciseId)?.measure ?? 'weight')}`).join(' · ')}</span>
                    </div>
                    <IconButton label={`Start ${d.name}`} onClick={() => onStart(p, d)}><Play size={16} /></IconButton>
                    {onCopy && <IconButton label={`Add ${d.name} to my routines`} onClick={() => onCopy(p, [d])}><Plus size={16} /></IconButton>}
                  </li>
                ))}
              </ul>
              {onCopy && p.days.length > 1 && <Button size="sm" icon={<Copy size={14} />} onClick={() => onCopy(p, p.days)}>Add all {p.days.length} {p.name} workouts to my routines</Button>}
            </details>
          </li>
        ))}
      </ul>
    </section>
  );
}

function RoutinesTab({ onStart, onTemplate }: { onStart: (r: Routine) => void; onTemplate: (p: Program, d: TemplateDay) => void }) {
  const { data, update, toast } = useStore();
  const confirm = useConfirm();
  const [editing, setEditing] = useState<Routine | 'new' | null>(null);
  const exName = (id: string) => data.exercises.find((x) => x.id === id)?.name ?? exerciseInfo(id)?.name ?? 'Deleted exercise';
  const remove = async (r: Routine) => {
    if (!(await confirm({ title: `Delete ${r.name}?`, message: 'Completed workouts started from it are kept.', confirmLabel: 'Delete', danger: true }))) return;
    update((d) => ({ ...d, routines: d.routines.filter((x) => x.id !== r.id) }));
    toast(`Deleted ${r.name}.`);
  };
  const copy = (p: Program, days: TemplateDay[]) => {
    update((d) => withExercises({ ...d, routines: [...d.routines, ...days.map((x) => templateRoutine(p, x, `rt-${uid()}`))] }, days.flatMap((x) => x.exercises.map((e) => e.exerciseId))));
    toast(days.length === 1 ? `Added ${days[0].name} to your routines.` : `Added ${days.length} ${p.name} workouts to your routines.`);
  };
  return (
    <>
      <div className="btn-row"><Button variant="primary" icon={<Plus size={18} />} onClick={() => setEditing('new')}>New routine</Button></div>
      {data.routines.length === 0 ? <EmptyState title="No routines yet">Create a reusable plan, or add one from the templates below.</EmptyState> : (
        <ul className="food-list" aria-label="My routines">
          {data.routines.map((r) => (
            <li key={r.id} className="food-row">
              <div className="food-main">
                <span className="food-name">{r.name}</span>
                <span className="muted small">{r.exercises.map((e) => `${exName(e.exerciseId)} ${e.sets.length}×`).join(', ')}</span>
              </div>
              <IconButton label={`Start ${r.name}`} onClick={() => onStart(r)}><Play size={16} /></IconButton>
              <IconButton label={`Edit ${r.name}`} onClick={() => setEditing(r)}><Pencil size={16} /></IconButton>
              <IconButton label={`Duplicate ${r.name}`} onClick={() => { update((d) => ({ ...d, routines: [...d.routines, duplicateRoutine(r)] })); toast(`Duplicated ${r.name}.`); }}><Copy size={16} /></IconButton>
              <IconButton label={`Delete ${r.name}`} onClick={() => remove(r)}><Trash2 size={16} /></IconButton>
            </li>
          ))}
        </ul>
      )}
      <Templates onStart={onTemplate} onCopy={copy} />
      {editing && <RoutineEditor routine={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
    </>
  );
}

// ---- History --------------------------------------------------------------

/** Explicit edit of a completed session. Nothing changes until Save. */
function WorkoutEditor({ workout, onClose }: { workout: Workout; onClose: () => void }) {
  const { data, update, toast } = useStore();
  const unit = data.settings.weightUnit;
  const exById = useMemo(() => new Map(data.exercises.map((x) => [x.id, x])), [data.exercises]);
  const [w, setW] = useState<Workout>(() => structuredClone(workout));
  const [error, setError] = useState('');
  const editEx = (i: number, fn: (e: Workout['exercises'][number]) => Workout['exercises'][number]) => setW((x) => ({ ...x, exercises: x.exercises.map((e, j) => (j === i ? fn(e) : e)) }));
  const save = () => {
    const exercises = w.exercises.filter((e) => e.sets.length);
    if (!w.name.trim()) return setError('Enter a name.');
    if (!exercises.length) return setError('Keep at least one set, or delete the session instead.');
    const next: Workout = { ...w, name: w.name.trim(), exercises };
    if (!next.notes?.trim()) delete next.notes;
    update((d) => ({ ...d, workouts: d.workouts.map((x) => (x.id === next.id ? next : x)) }));
    toast('Session updated.');
    onClose();
  };
  return (
    <Modal wide title={`Edit ${workout.name}`} onClose={onClose}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" onClick={save}>Save session</Button></>}>
      <div className="form-grid">
        <div className="row-2">
          <Field label="Workout name"><input value={w.name} onChange={(e) => setW((x) => ({ ...x, name: e.target.value }))} /></Field>
          <Field label="Date"><input type="date" value={w.date} onChange={(e) => e.target.value && setW((x) => ({ ...x, date: e.target.value }))} /></Field>
        </div>
        {w.exercises.map((e, i) => {
          const m = measureOf(e.exerciseId ? exById.get(e.exerciseId) : undefined, e.exerciseId, e.measure);
          return (
            <fieldset key={i} className="ing-editor">
              <legend>{e.name}</legend>
              {e.sets.map((s, k) => (
                <div key={k} className="set-row set-row-edit">
                  <span className="muted">{k + 1}</span>
                  <SetValues set={s} measure={m} unit={unit} label={`${e.name} set ${k + 1}`} onChange={(p) => editEx(i, (x) => ({ ...x, sets: x.sets.map((y, j) => {
                    if (j !== k) return y;
                    const next = { ...y, ...p };
                    for (const key of ['seconds', 'distance'] as const) if (next[key] === undefined) delete next[key];
                    return next;
                  }) }))} />
                  <IconButton label={`Remove ${e.name} set ${k + 1}`} onClick={() => editEx(i, (x) => ({ ...x, sets: x.sets.filter((_, j) => j !== k) }))}><X size={14} /></IconButton>
                </div>
              ))}
            </fieldset>
          );
        })}
        <Field label="Notes"><textarea rows={2} value={w.notes ?? ''} onChange={(e) => setW((x) => ({ ...x, notes: e.target.value }))} /></Field>
        {error && <p className="field-error" role="alert">{error}</p>}
      </div>
    </Modal>
  );
}

function HistoryTab() {
  const { data, update } = useStore();
  const confirm = useConfirm();
  const unit = data.settings.weightUnit;
  const [editing, setEditing] = useState<Workout | null>(null);
  const exById = useMemo(() => new Map(data.exercises.map((x) => [x.id, x])), [data.exercises]);
  const list = useMemo(() => [...data.workouts].sort((a, b) => b.date.localeCompare(a.date)), [data.workouts]);
  const remove = async (w: Workout) => {
    if (await confirm({ title: `Delete ${w.name} on ${w.date}?`, confirmLabel: 'Delete', danger: true })) {
      update((d) => ({ ...d, workouts: d.workouts.filter((x) => x.id !== w.id) }));
    }
  };
  if (!list.length) return <EmptyState title="No completed workouts">Finished sessions appear here.</EmptyState>;
  return (
    <>
      <ul className="history-list">
        {list.map((w) => (
          <li key={w.id} className="panel">
            <details>
              <summary>
                <strong>{w.name}</strong> <span className="muted small">{w.date} · {completedSets(w)} sets{w.durationMin !== undefined ? ` · ${w.durationMin} min` : ''}{volumeKg(w) > 0 ? ` · ${fromKg(volumeKg(w), unit)} ${unit} volume` : ''}</span>
              </summary>
              {w.exercises.map((e, i) => {
                const m = measureOf(e.exerciseId ? exById.get(e.exerciseId) : undefined, e.exerciseId, e.measure);
                return (
                  <div key={i} className="history-ex">
                    <strong>{e.name}</strong>
                    <ol>{e.sets.map((s, k) => <li key={k}>{formatSet(s, m, unit)}{s.notes ? ` (${s.notes})` : ''}</li>)}</ol>
                  </div>
                );
              })}
              {w.notes && <p className="muted">{w.notes}</p>}
              <div className="btn-row">
                <Button size="sm" variant="ghost" icon={<Pencil size={14} />} onClick={() => setEditing(w)}>Edit session</Button>
                <Button size="sm" variant="ghost" icon={<Trash2 size={14} />} onClick={() => remove(w)}>Delete session</Button>
              </div>
            </details>
          </li>
        ))}
      </ul>
      {editing && <WorkoutEditor workout={editing} onClose={() => setEditing(null)} />}
    </>
  );
}

// ---- Exercise library -----------------------------------------------------

function ExerciseEditor({ onClose }: { onClose: () => void }) {
  const { data, update, toast } = useStore();
  const [name, setName] = useState('');
  const [muscle, setMuscle] = useState<Muscle>('chest');
  const [equipment, setEquipment] = useState<Equipment>('barbell');
  const [measure, setMeasure] = useState<Measure>('weight');
  const [error, setError] = useState('');
  const save = () => {
    const n = name.trim();
    if (!n) return setError('Enter a name.');
    if (data.exercises.some((x) => x.name.toLowerCase() === n.toLowerCase())) return setError(`“${n}” is already in your library.`);
    update((d) => ({ ...d, exercises: [...d.exercises, { id: `x-${uid()}`, name: n, muscle, equipment, measure, custom: true }] }));
    toast(`Added ${n}.`);
    onClose();
  };
  return (
    <Modal title="Add an exercise" onClose={onClose}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" onClick={save}>Add exercise</Button></>}>
      <div className="form-grid">
        <Field label="Exercise name" error={error}><input value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <div className="row-2">
          <Field label="Muscle group"><select value={muscle} onChange={(e) => setMuscle(e.target.value as Muscle)}>{MUSCLES.map((m) => <option key={m} value={m}>{MUSCLE_LABELS[m]}</option>)}</select></Field>
          <Field label="Equipment"><select value={equipment} onChange={(e) => setEquipment(e.target.value as Equipment)}>{EQUIPMENT.map((m) => <option key={m} value={m}>{EQUIPMENT_LABELS[m]}</option>)}</select></Field>
        </div>
        <Field label="Logged as"><select value={measure} onChange={(e) => setMeasure(e.target.value as Measure)}>{MEASURES.map((m) => <option key={m} value={m}>{MEASURE_LABELS[m]}</option>)}</select></Field>
      </div>
    </Modal>
  );
}

function ExercisesTab() {
  const { data, update, toast } = useStore();
  const confirm = useConfirm();
  const [adding, setAdding] = useState(false);
  const { shown, controls } = useExerciseFilter(data.exercises);
  const remove = async (x: Exercise) => {
    const used = data.routines.filter((r) => r.exercises.some((e) => e.exerciseId === x.id));
    if (used.length) {
      await confirm({ title: `${x.name} is used in routines`, message: `Remove it from ${used.map((r) => r.name).join(', ')} first.`, confirmLabel: 'OK' });
      return;
    }
    if (!(await confirm({ title: `Delete ${x.name}?`, message: 'Completed workouts keep their records.', confirmLabel: 'Delete', danger: true }))) return;
    update((d) => ({ ...d, exercises: d.exercises.filter((e) => e.id !== x.id) }));
    toast(`Deleted ${x.name}.`);
  };
  return (
    <>
      <div className="btn-row"><Button variant="primary" icon={<Plus size={18} />} onClick={() => setAdding(true)}>Add exercise</Button></div>
      {controls}
      <p className="muted small" aria-live="polite">{shown.length} of {data.exercises.length} exercises</p>
      {shown.length === 0 ? <EmptyState title="No exercises match">Try another search or filter.</EmptyState> : (
        <ul className="history-list" aria-label="Exercise library">
          {shown.map((x) => {
            const info = exerciseInfo(x.id);
            return (
              <li key={x.id} className="panel exercise-item">
                <details>
                  <summary>
                    <span className="food-name">{x.name}{x.custom && <span className="tag">Yours</span>}</span>
                    <span className="muted small"> {MUSCLE_LABELS[x.muscle]} · {EQUIPMENT_LABELS[x.equipment]}</span>
                  </summary>
                  <dl className="exercise-facts">
                    {info && <><dt>Primary</dt><dd>{info.primary.join(', ')}</dd></>}
                    {info && info.secondary.length > 0 && <><dt>Secondary</dt><dd>{info.secondary.join(', ')}</dd></>}
                    {info && <><dt>Movement</dt><dd>{MOVEMENT_LABELS[info.movement]}</dd></>}
                    <dt>Logged as</dt><dd>{MEASURE_LABELS[measureOf(x)]}</dd>
                  </dl>
                  {info && <p>{info.how}</p>}
                  {info && <p className="muted"><strong>Form:</strong> {info.form}</p>}
                  <Button size="sm" variant="ghost" icon={<Trash2 size={14} />} onClick={() => remove(x)}>Delete {x.name}</Button>
                </details>
              </li>
            );
          })}
        </ul>
      )}
      {adding && <ExerciseEditor onClose={() => setAdding(false)} />}
    </>
  );
}

// ---- Page -----------------------------------------------------------------

export function TrainingPage() {
  const { data, update, toast } = useStore();
  const [tab, setTab] = useState<Tab>('workout');
  const exById = useMemo(() => new Map(data.exercises.map((x) => [x.id, x])), [data.exercises]);
  const begin = (a: ActiveWorkout, ids: string[] = []) => {
    if (data.activeWorkout) { setTab('workout'); return toast('Finish or discard the current workout first.'); }
    update((d) => ({ ...withExercises(d, ids), activeWorkout: a }));
    setTab('workout');
  };
  const startRoutine = (r: Routine) => begin(startFromRoutine(r, exById, isoDate(), new Date(), data.workouts));
  const startTemplate = (p: Program, d: TemplateDay) => {
    const r = templateRoutine(p, d, d.id);
    begin(startFromRoutine(r, exById, isoDate(), new Date(), data.workouts), r.exercises.map((e) => e.exerciseId));
  };
  return (
    <section className="page">
      <header className="page-head">
        <div>
          <h1>Training</h1>
          <p className="muted">Routines are plans. Finished workouts are saved separately as history.</p>
        </div>
      </header>
      <div className="toolbar">
        <Chips<WeightUnit> label="Weight unit" value={data.settings.weightUnit} onChange={(u) => update((d) => ({ ...d, settings: { ...d.settings, weightUnit: u } }))}
          options={[{ value: 'kg', label: 'kg' }, { value: 'lb', label: 'lb' }]} />
        <Chips<Tab> label="Training section" value={tab} onChange={setTab}
          options={[{ value: 'workout', label: data.activeWorkout ? 'Workout (in progress)' : 'Workout' }, { value: 'routines', label: 'Routines' }, { value: 'history', label: 'History' }, { value: 'exercises', label: 'Exercises' }]} />
      </div>
      {tab === 'workout' && (data.activeWorkout ? <ActiveSession active={data.activeWorkout} /> : (
        <>
          <div className="btn-row">
            <Button variant="primary" size="lg" icon={<Zap size={20} />} onClick={() => begin(quickWorkout(isoDate()))}>Start quick workout</Button>
          </div>
          {data.routines.length > 0 && (
            <ul className="food-list" aria-label="My routines">
              {data.routines.map((r) => (
                <li key={r.id} className="food-row">
                  <div className="food-main"><span className="food-name">{r.name}</span><span className="muted small">{r.exercises.length} exercises</span></div>
                  <Button size="sm" icon={<Play size={14} />} onClick={() => startRoutine(r)}>Start {r.name}</Button>
                </li>
              ))}
            </ul>
          )}
          <Templates onStart={startTemplate} />
        </>
      ))}
      {tab === 'routines' && <RoutinesTab onStart={startRoutine} onTemplate={startTemplate} />}
      {tab === 'history' && <HistoryTab />}
      {tab === 'exercises' && <ExercisesTab />}
    </section>
  );
}
