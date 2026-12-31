import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Copy, Pencil, Play, Plus, Trash2, X, Zap } from 'lucide-react';
import { useStore } from '../store';
import type { ActiveWorkout, Equipment, Exercise, Muscle, PlannedSet, Routine, RoutineExercise, Workout } from '../types';
import { EQUIPMENT, EQUIPMENT_LABELS, MUSCLES, MUSCLE_LABELS } from '../types';
import { completedSets, duplicateRoutine, finishWorkout, formatWeight, fromKg, quickWorkout, startFromRoutine, toKg, volumeKg, KG_PER_LB, type WeightUnit } from '../lib/workouts';
import { isoDate } from '../lib/nutrition';
import { uid } from '../lib/id';
import { Button, Chips, EmptyState, Field, IconButton, Modal, NumberInput, useConfirm } from '../components/ui';

type Tab = 'workout' | 'routines' | 'history' | 'exercises';

/** Edits a kg value in the user's unit. Blank = NaN reported as null. */
function WeightInput({ kg, unit, onChange, label }: { kg: number | undefined; unit: WeightUnit; onChange: (kg: number | undefined) => void; label: string }) {
  const shown = kg === undefined ? NaN : unit === 'kg' ? kg : Math.round((kg / KG_PER_LB) * 100) / 100;
  return <NumberInput value={shown} aria-label={label} className="set-input"
    onChange={(n) => onChange(Number.isNaN(n) || n < 0 ? undefined : toKg(n, unit))} />;
}

function ExercisePicker({ onPick, label = 'Add exercise' }: { onPick: (e: Exercise) => void; label?: string }) {
  const { data } = useStore();
  return (
    <select aria-label={label} value="" onChange={(e) => { const x = data.exercises.find((ex) => ex.id === e.target.value); if (x) onPick(x); }}>
      <option value="">{label}…</option>
      {MUSCLES.map((m) => {
        const list = data.exercises.filter((x) => x.muscle === m).sort((a, b) => a.name.localeCompare(b.name));
        return list.length ? <optgroup key={m} label={MUSCLE_LABELS[m]}>{list.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</optgroup> : null;
      })}
    </select>
  );
}

// ---- Active session -------------------------------------------------------

function ActiveSession({ active }: { active: ActiveWorkout }) {
  const { data, update, toast } = useStore();
  const confirm = useConfirm();
  const unit = data.settings.weightUnit;
  const set = (fn: (a: ActiveWorkout) => ActiveWorkout) => update((d) => (d.activeWorkout ? { ...d, activeWorkout: fn(d.activeWorkout) } : d));
  const editEx = (i: number, fn: (e: ActiveWorkout['exercises'][number]) => ActiveWorkout['exercises'][number]) =>
    set((a) => ({ ...a, exercises: a.exercises.map((e, j) => (j === i ? fn(e) : e)) }));
  const done = active.exercises.reduce((n, e) => n + e.sets.filter((s) => s.done).length, 0);

  const finish = () => {
    const w = finishWorkout(active);
    if (!w) return toast('Tick off at least one completed set first.');
    update((d) => ({ ...d, workouts: [w, ...d.workouts], activeWorkout: null }));
    toast(`Saved ${w.name}: ${completedSets(w)} sets.`);
  };
  const discard = async () => {
    if (await confirm({ title: 'Discard this workout?', message: 'Nothing from this session will be saved.', confirmLabel: 'Discard', danger: true })) {
      update((d) => ({ ...d, activeWorkout: null }));
    }
  };

  return (
    <article className="panel workout-active" aria-label="Workout in progress">
      <div className="row-2">
        <Field label="Workout name"><input value={active.name} onChange={(e) => set((a) => ({ ...a, name: e.target.value }))} /></Field>
        <Field label="Date"><input type="date" value={active.date} onChange={(e) => e.target.value && set((a) => ({ ...a, date: e.target.value }))} /></Field>
      </div>
      {active.exercises.map((ex, i) => (
        <fieldset key={i} className="ing-editor">
          <legend>{ex.name}</legend>
          <div className="set-head muted small" aria-hidden><span>Set</span><span>Reps</span><span>Weight ({unit})</span><span>Notes</span><span>Done</span><span /></div>
          {ex.sets.map((s, k) => (
            <div key={k} className="set-row">
              <span className="muted">{k + 1}</span>
              <NumberInput value={s.reps} aria-label={`${ex.name} set ${k + 1} reps`} className="set-input"
                onChange={(n) => editEx(i, (e) => ({ ...e, sets: e.sets.map((x, j) => (j === k ? { ...x, reps: Number.isNaN(n) || n < 0 ? 0 : n } : x)) }))} />
              <WeightInput kg={s.weight} unit={unit} label={`${ex.name} set ${k + 1} weight`}
                onChange={(kg) => editEx(i, (e) => ({ ...e, sets: e.sets.map((x, j) => (j === k ? { ...x, weight: kg ?? 0 } : x)) }))} />
              <input value={s.notes ?? ''} aria-label={`${ex.name} set ${k + 1} notes`} placeholder="Notes"
                onChange={(ev) => editEx(i, (e) => ({ ...e, sets: e.sets.map((x, j) => (j === k ? { ...x, notes: ev.target.value } : x)) }))} />
              <input type="checkbox" checked={s.done} aria-label={`${ex.name} set ${k + 1} done`}
                onChange={(ev) => editEx(i, (e) => ({ ...e, sets: e.sets.map((x, j) => (j === k ? { ...x, done: ev.target.checked } : x)) }))} />
              <IconButton label={`Remove ${ex.name} set ${k + 1}`} onClick={() => editEx(i, (e) => ({ ...e, sets: e.sets.filter((_, j) => j !== k) }))}><X size={14} /></IconButton>
            </div>
          ))}
          <div className="ing-actions">
            <Button size="sm" icon={<Plus size={14} />} onClick={() => editEx(i, (e) => {
              const last = e.sets[e.sets.length - 1];
              return { ...e, sets: [...e.sets, { reps: last?.reps ?? 10, weight: last?.weight ?? 0, done: false }] };
            })}>Add set to {ex.name}</Button>
            <Button size="sm" variant="ghost" onClick={() => set((a) => ({ ...a, exercises: a.exercises.filter((_, j) => j !== i) }))}>Remove {ex.name}</Button>
          </div>
        </fieldset>
      ))}
      <ExercisePicker onPick={(x) => set((a) => ({ ...a, exercises: [...a.exercises, { name: x.name, exerciseId: x.id, sets: [{ reps: 10, weight: 0, done: false }] }] }))} />
      <Field label="Session notes"><textarea rows={2} value={active.notes ?? ''} onChange={(e) => set((a) => ({ ...a, notes: e.target.value }))} /></Field>
      <div className="btn-row">
        <Button variant="primary" onClick={finish}>Finish workout ({done} set{done === 1 ? '' : 's'} done)</Button>
        <Button variant="ghost" onClick={discard}>Discard</Button>
      </div>
    </article>
  );
}

// ---- Routines -------------------------------------------------------------

function RoutineEditor({ routine, onClose }: { routine?: Routine; onClose: () => void }) {
  const { data, update, toast } = useStore();
  const unit = data.settings.weightUnit;
  const exName = (id: string) => data.exercises.find((x) => x.id === id)?.name ?? 'Deleted exercise';
  const [name, setName] = useState(routine?.name ?? '');
  const [notes, setNotes] = useState(routine?.notes ?? '');
  const [items, setItems] = useState<RoutineExercise[]>(() => structuredClone(routine?.exercises ?? []));
  const [error, setError] = useState('');
  const editItem = (i: number, fn: (r: RoutineExercise) => RoutineExercise) => setItems((l) => l.map((r, j) => (j === i ? fn(r) : r)));
  const editSet = (i: number, k: number, patch: Partial<PlannedSet>) => editItem(i, (r) => ({ ...r, sets: r.sets.map((s, j) => {
    if (j !== k) return s;
    const next = { ...s, ...patch };
    if (next.weight === undefined) delete next.weight;
    return next;
  }) }));
  const move = (i: number, by: number) => setItems((l) => {
    const j = i + by; if (j < 0 || j >= l.length) return l;
    const c = [...l]; [c[i], c[j]] = [c[j], c[i]]; return c;
  });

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
        {items.map((r, i) => (
          <fieldset key={i} className="ing-editor">
            <legend>{i + 1}. {exName(r.exerciseId)}</legend>
            {r.sets.map((s, k) => (
              <div key={k} className="set-row set-row-plan">
                <span className="muted">Set {k + 1}</span>
                <NumberInput value={s.reps} aria-label={`${exName(r.exerciseId)} set ${k + 1} target reps`} className="set-input" onChange={(n) => editSet(i, k, { reps: n })} />
                <WeightInput kg={s.weight} unit={unit} label={`${exName(r.exerciseId)} set ${k + 1} target weight (${unit})`} onChange={(kg) => editSet(i, k, { weight: kg })} />
                <span className="muted small">{unit}</span>
                <IconButton label={`Remove set ${k + 1}`} onClick={() => editItem(i, (x) => ({ ...x, sets: x.sets.filter((_, j) => j !== k) }))}><X size={14} /></IconButton>
              </div>
            ))}
            <div className="ing-actions">
              <Button size="sm" icon={<Plus size={14} />} onClick={() => editItem(i, (x) => ({ ...x, sets: [...x.sets, { ...(x.sets[x.sets.length - 1] ?? { reps: 10 }) }] }))}>Add set</Button>
              <IconButton label={`Move ${exName(r.exerciseId)} up`} disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp size={16} /></IconButton>
              <IconButton label={`Move ${exName(r.exerciseId)} down`} disabled={i === items.length - 1} onClick={() => move(i, 1)}><ArrowDown size={16} /></IconButton>
              <Button size="sm" variant="ghost" onClick={() => setItems((l) => l.filter((_, j) => j !== i))}>Remove exercise</Button>
            </div>
          </fieldset>
        ))}
        <ExercisePicker onPick={(x) => setItems((l) => [...l, { exerciseId: x.id, sets: [{ reps: 10 }, { reps: 10 }, { reps: 10 }] }])} />
        <Field label="Notes" hint="Optional."><textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
        {error && <p className="field-error" role="alert">{error}</p>}
      </div>
    </Modal>
  );
}

function RoutinesTab({ onStart }: { onStart: (r: Routine) => void }) {
  const { data, update, toast } = useStore();
  const confirm = useConfirm();
  const [editing, setEditing] = useState<Routine | 'new' | null>(null);
  const exName = (id: string) => data.exercises.find((x) => x.id === id)?.name ?? 'Deleted exercise';
  const remove = async (r: Routine) => {
    if (!(await confirm({ title: `Delete ${r.name}?`, message: 'Completed workouts started from it are kept.', confirmLabel: 'Delete', danger: true }))) return;
    update((d) => ({ ...d, routines: d.routines.filter((x) => x.id !== r.id) }));
    toast(`Deleted ${r.name}.`);
  };
  return (
    <>
      <div className="btn-row"><Button variant="primary" icon={<Plus size={18} />} onClick={() => setEditing('new')}>New routine</Button></div>
      {data.routines.length === 0 ? <EmptyState title="No routines yet">Create a reusable plan of exercises and sets.</EmptyState> : (
        <ul className="food-list">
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
      {editing && <RoutineEditor routine={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
    </>
  );
}

// ---- History --------------------------------------------------------------

function HistoryTab() {
  const { data, update } = useStore();
  const confirm = useConfirm();
  const unit = data.settings.weightUnit;
  const list = useMemo(() => [...data.workouts].sort((a, b) => b.date.localeCompare(a.date)), [data.workouts]);
  const remove = async (w: Workout) => {
    if (await confirm({ title: `Delete ${w.name} on ${w.date}?`, confirmLabel: 'Delete', danger: true })) {
      update((d) => ({ ...d, workouts: d.workouts.filter((x) => x.id !== w.id) }));
    }
  };
  if (!list.length) return <EmptyState title="No completed workouts">Finished sessions appear here.</EmptyState>;
  return (
    <ul className="history-list">
      {list.map((w) => (
        <li key={w.id} className="panel">
          <details>
            <summary>
              <strong>{w.name}</strong> <span className="muted small">{w.date} · {completedSets(w)} sets{w.durationMin !== undefined ? ` · ${w.durationMin} min` : ''} · {fromKg(volumeKg(w), unit)} {unit} volume</span>
            </summary>
            {w.exercises.map((e, i) => (
              <div key={i} className="history-ex">
                <strong>{e.name}</strong>
                <ol>{e.sets.map((s, k) => <li key={k}>{s.reps} reps × {formatWeight(s.weight, unit)}{s.notes ? ` (${s.notes})` : ''}</li>)}</ol>
              </div>
            ))}
            {w.notes && <p className="muted">{w.notes}</p>}
            <Button size="sm" variant="ghost" icon={<Trash2 size={14} />} onClick={() => remove(w)}>Delete session</Button>
          </details>
        </li>
      ))}
    </ul>
  );
}

// ---- Exercise library -----------------------------------------------------

function ExerciseEditor({ onClose }: { onClose: () => void }) {
  const { data, update, toast } = useStore();
  const [name, setName] = useState('');
  const [muscle, setMuscle] = useState<Muscle>('chest');
  const [equipment, setEquipment] = useState<Equipment>('barbell');
  const [error, setError] = useState('');
  const save = () => {
    const n = name.trim();
    if (!n) return setError('Enter a name.');
    if (data.exercises.some((x) => x.name.toLowerCase() === n.toLowerCase())) return setError(`“${n}” is already in your library.`);
    update((d) => ({ ...d, exercises: [...d.exercises, { id: `x-${uid()}`, name: n, muscle, equipment, custom: true }] }));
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
      </div>
    </Modal>
  );
}

function ExercisesTab() {
  const { data, update, toast } = useStore();
  const confirm = useConfirm();
  const [adding, setAdding] = useState(false);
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
      {MUSCLES.map((m) => {
        const list = data.exercises.filter((x) => x.muscle === m).sort((a, b) => a.name.localeCompare(b.name));
        if (!list.length) return null;
        return (
          <div key={m} className="group">
            <h2 className="group-title">{MUSCLE_LABELS[m]} <span className="count">{list.length}</span></h2>
            <ul className="food-list">
              {list.map((x) => (
                <li key={x.id} className="food-row">
                  <div className="food-main">
                    <span className="food-name">{x.name}{x.custom && <span className="tag">Yours</span>}</span>
                    <span className="muted small">{EQUIPMENT_LABELS[x.equipment]}</span>
                  </div>
                  <IconButton label={`Delete ${x.name}`} onClick={() => remove(x)}><Trash2 size={16} /></IconButton>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
      {adding && <ExerciseEditor onClose={() => setAdding(false)} />}
    </>
  );
}

// ---- Page -----------------------------------------------------------------

export function TrainingPage() {
  const { data, update, toast } = useStore();
  const [tab, setTab] = useState<Tab>('workout');
  const exById = useMemo(() => new Map(data.exercises.map((x) => [x.id, x])), [data.exercises]);
  const begin = (a: ActiveWorkout) => {
    if (data.activeWorkout) { setTab('workout'); return toast('Finish or discard the current workout first.'); }
    update((d) => ({ ...d, activeWorkout: a }));
    setTab('workout');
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
            <ul className="food-list">
              {data.routines.map((r) => (
                <li key={r.id} className="food-row">
                  <div className="food-main"><span className="food-name">{r.name}</span><span className="muted small">{r.exercises.length} exercises</span></div>
                  <Button size="sm" icon={<Play size={14} />} onClick={() => begin(startFromRoutine(r, exById, isoDate()))}>Start {r.name}</Button>
                </li>
              ))}
            </ul>
          )}
        </>
      ))}
      {tab === 'routines' && <RoutinesTab onStart={(r) => begin(startFromRoutine(r, exById, isoDate()))} />}
      {tab === 'history' && <HistoryTab />}
      {tab === 'exercises' && <ExercisesTab />}
    </section>
  );
}
