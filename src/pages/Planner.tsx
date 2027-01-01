import { useState } from 'react';
import { CalendarRange, Copy, Plus, Repeat, ShoppingBasket, Trash2, X, Zap } from 'lucide-react';
import { useStore } from '../store';
import type { Day, MealSelection, Slot, WeekPlan } from '../types';
import { DAYS, DAY_LABELS, SLOTS, SLOT_LABELS } from '../types';
import { uid } from '../lib/id';
import { emptyWeek } from '../lib/storage';
import { copyDay, mapWeek } from '../lib/week';
import { Button, Chips, EmptyState, IconButton, Modal, Stepper, useConfirm } from '../components/ui';
import { RecipePicker, type PickedMeal } from '../components/RecipePicker';
import { useGenerateList } from '../hooks';

export type PlannerTab = 'quick' | 'week';

export function todayKey(): Day {
  return DAYS[(new Date().getDay() + 6) % 7];
}

function QuickSelection({ onGenerate }: { onGenerate: () => void }) {
  const { data, update, act, recipeById } = useStore();
  const [picking, setPicking] = useState(false);
  const setQuick = (fn: (q: MealSelection[]) => MealSelection[]) => update((d) => ({ ...d, quick: fn(d.quick) }));

  return (
    <div className="quick">
      {data.quick.length === 0 ? (
        <EmptyState icon={<Zap size={28} />} title="Pick a few meals"
          action={<Button variant="primary" icon={<Plus size={18} />} onClick={() => setPicking(true)}>Choose meals</Button>}>
          Choose what you want to cook, set servings, and get a shopping list right away.
        </EmptyState>
      ) : (
        <>
          <ul className="quick-list">
            {data.quick.map((m) => {
              const r = recipeById.get(m.recipeId);
              if (!r) return null;
              return (
                <li key={m.id} className="quick-item">
                  <span className="quick-emoji" aria-hidden>{r.emoji}</span>
                  <div className="quick-text">
                    <strong>{r.name}</strong>
                    <span className="muted small">Recipe serves {r.servings}</span>
                  </div>
                  <Stepper label="Servings" value={m.servings} onChange={(n) => setQuick((q) => q.map((x) => (x.id === m.id ? { ...x, servings: n } : x)))} />
                  <IconButton label={`Remove ${r.name}`} onClick={() => act((d) => ({ ...d, quick: d.quick.filter((x) => x.id !== m.id) }), `Removed ${r.name}.`)}><X size={18} /></IconButton>
                </li>
              );
            })}
          </ul>
          <div className="quick-foot">
            <Button icon={<Plus size={18} />} onClick={() => setPicking(true)}>Add meal</Button>
            <Button variant="ghost" onClick={() => act((d) => ({ ...d, quick: [] }), 'Cleared the selection.')}>Clear selection</Button>
            <span className="spacer" />
            <Button variant="primary" size="lg" icon={<ShoppingBasket size={20} />} onClick={onGenerate}>Generate shopping list</Button>
          </div>
        </>
      )}
      {picking && (
        <RecipePicker title="Add meals" confirmLabel="Add meal" multiple onClose={() => setPicking(false)}
          onPick={(meals) => { setQuick((q) => [...q, ...meals.map((m) => ({ id: uid(), ...m }))]); setPicking(false); }} />
      )}
    </div>
  );
}

type PickState = { day: Day; slot: Slot; replaceId?: string; recipeId?: string; servings?: number };
type CopyState = { day: Day; slot: Slot; entry: MealSelection };

function WeekPlanner({ onGenerate }: { onGenerate: () => void }) {
  const { data, update, act, recipeById, toast } = useStore();
  const confirm = useConfirm();
  const [pick, setPick] = useState<PickState | null>(null);
  const [copyFrom, setCopyFrom] = useState<Day | null>(null);
  const [copyTo, setCopyTo] = useState<Day[]>([]);
  const dayCount = (d: Day) => SLOTS.reduce((n, s) => n + data.week[d][s].length, 0);
  const [copy, setCopy] = useState<CopyState | null>(null);
  const [copyDays, setCopyDays] = useState<Day[]>([]);
  const today = todayKey();
  const setWeek = (fn: (w: WeekPlan) => WeekPlan) => update((d) => ({ ...d, week: fn(d.week) }));
  const total = DAYS.reduce((n, d) => n + SLOTS.reduce((m, s) => m + data.week[d][s].length, 0), 0);

  const onPick = (meals: PickedMeal[]) => {
    if (!pick) return;
    setWeek((w) => mapWeek(w, (list, d, s) => {
      if (d !== pick.day || s !== pick.slot) return list;
      if (pick.replaceId) return list.map((m) => (m.id === pick.replaceId ? { ...m, ...meals[0] } : m));
      return [...list, ...meals.map((m) => ({ id: uid(), ...m }))];
    }));
    setPick(null);
  };

  const doCopyDay = () => {
    if (!copyFrom || !copyTo.length) return;
    const n = dayCount(copyFrom);
    act((d) => ({ ...d, week: copyDay(d.week, copyFrom, copyTo) }), `Copied ${n} meal${n === 1 ? '' : 's'} from ${DAY_LABELS[copyFrom]} to ${copyTo.length} day${copyTo.length === 1 ? '' : 's'}.`);
    setCopyFrom(null);
  };

  const doCopy = () => {
    if (!copy || !copyDays.length) return;
    setWeek((w) => mapWeek(w, (list, d, s) => (s === copy.slot && copyDays.includes(d) ? [...list, { ...copy.entry, id: uid() }] : list)));
    toast(`Repeated on ${copyDays.length} day${copyDays.length === 1 ? '' : 's'}.`);
    setCopy(null);
  };

  const clearWeek = async () => {
    if (await confirm({ title: 'Clear the whole week?', message: 'All planned meals will be removed. Your shopping list stays as it is.', confirmLabel: 'Clear week', danger: true })) {
      act((d) => ({ ...d, week: emptyWeek() }), 'Cleared the week.');
    }
  };

  return (
    <div className="week">
      <div className="week-bar">
        <p className="muted">{total ? `${total} meal${total === 1 ? '' : 's'} planned this week.` : 'Add meals to any day. Use repeat to plan the same meal on several days.'}</p>
        <span className="spacer" />
        {total > 0 && <Button variant="ghost" icon={<Trash2 size={16} />} onClick={clearWeek}>Clear week</Button>}
        <Button variant="primary" size="lg" icon={<ShoppingBasket size={20} />} onClick={onGenerate} disabled={!total}>Generate shopping list</Button>
      </div>
      <div className="week-grid">
        {DAYS.map((d) => (
          <article key={d} className={`day ${d === today ? 'is-today' : ''}`} aria-label={DAY_LABELS[d]}>
            <h3 className="day-name">{DAY_LABELS[d]}{d === today && <span className="today-pill">Today</span>}
              {dayCount(d) > 0 && <IconButton label={`Copy ${DAY_LABELS[d]} to other days`} className="day-copy" onClick={() => { setCopyFrom(d); setCopyTo([]); }}><Copy size={15} /></IconButton>}
            </h3>
            {SLOTS.map((s) => (
              <div key={s} className="slot">
                <div className="slot-head">
                  <span className="slot-name">{SLOT_LABELS[s]}</span>
                  <IconButton label={`Add ${SLOT_LABELS[s].toLowerCase()} on ${DAY_LABELS[d]}`} onClick={() => setPick({ day: d, slot: s })}><Plus size={16} /></IconButton>
                </div>
                {data.week[d][s].map((m) => {
                  const r = recipeById.get(m.recipeId);
                  if (!r) return null;
                  return (
                    <div key={m.id} className="meal-chip">
                      <button type="button" className="meal-chip-name" title="Replace meal"
                        onClick={() => setPick({ day: d, slot: s, replaceId: m.id, recipeId: m.recipeId, servings: m.servings })}>
                        <span aria-hidden>{r.emoji}</span> {r.name}
                      </button>
                      <div className="meal-chip-tools">
                        <Stepper label="Servings" value={m.servings}
                          onChange={(n) => setWeek((w) => mapWeek(w, (list) => list.map((x) => (x.id === m.id ? { ...x, servings: n } : x))))} />
                        <IconButton label={`Repeat ${r.name} on other days`} onClick={() => { setCopy({ day: d, slot: s, entry: m }); setCopyDays([]); }}><Repeat size={15} /></IconButton>
                        <IconButton label={`Remove ${r.name}`} onClick={() => act((dd) => ({ ...dd, week: mapWeek(dd.week, (list) => list.filter((x) => x.id !== m.id)) }), `Removed ${r.name}.`)}><X size={15} /></IconButton>
                      </div>
                    </div>
                  );
                })}
              </div>
            ))}
          </article>
        ))}
      </div>

      {pick && (
        <RecipePicker title={pick.replaceId ? `Replace ${SLOT_LABELS[pick.slot].toLowerCase()}` : `${SLOT_LABELS[pick.slot]} on ${DAY_LABELS[pick.day]}`}
          confirmLabel={pick.replaceId ? 'Replace meal' : 'Add meal'} initialRecipeId={pick.recipeId} initialServings={pick.servings} multiple={!pick.replaceId}
          onPick={onPick} onClose={() => setPick(null)} />
      )}
      {copyFrom && (
        <Modal title={`Copy ${DAY_LABELS[copyFrom]}`} onClose={() => setCopyFrom(null)}
          footer={<><Button variant="ghost" onClick={() => setCopyFrom(null)}>Cancel</Button><Button variant="primary" icon={<Copy size={16} />} disabled={!copyTo.length} onClick={doCopyDay}>Copy meals</Button></>}>
          <p className="muted">Copy all {dayCount(copyFrom)} meals, with their servings and meal times, to:</p>
          <div className="day-checks">
            {DAYS.filter((d) => d !== copyFrom).map((d) => (
              <label key={d} className="check">
                <input type="checkbox" checked={copyTo.includes(d)} onChange={(e) => setCopyTo((l) => (e.target.checked ? [...l, d] : l.filter((x) => x !== d)))} />
                {DAY_LABELS[d]}{dayCount(d) > 0 && <span className="muted small"> · {dayCount(d)} planned</span>}
              </label>
            ))}
          </div>
          {copyTo.some((d) => dayCount(d) > 0) && (
            <p className="notice-inline small" role="note">Meals already planned on {copyTo.filter((d) => dayCount(d) > 0).map((d) => DAY_LABELS[d]).join(', ')} are kept. The copied meals are added alongside them.</p>
          )}
        </Modal>
      )}
      {copy && (
        <Modal title={`Repeat ${recipeById.get(copy.entry.recipeId)?.name ?? 'meal'}`} onClose={() => setCopy(null)}
          footer={<><Button variant="ghost" onClick={() => setCopy(null)}>Cancel</Button><Button variant="primary" icon={<Copy size={16} />} disabled={!copyDays.length} onClick={doCopy}>Repeat meal</Button></>}>
          <p className="muted">Add it as {SLOT_LABELS[copy.slot].toLowerCase()} on:</p>
          <div className="day-checks">
            {DAYS.filter((d) => d !== copy.day).map((d) => (
              <label key={d} className="check">
                <input type="checkbox" checked={copyDays.includes(d)} onChange={(e) => setCopyDays((l) => (e.target.checked ? [...l, d] : l.filter((x) => x !== d)))} />
                {DAY_LABELS[d]}
              </label>
            ))}
          </div>
          <Button size="sm" variant="ghost" onClick={() => setCopyDays(DAYS.filter((d) => d !== copy.day))}>Select every other day</Button>
        </Modal>
      )}
    </div>
  );
}

export function PlannerPage({ tab, setTab, goShopping }: { tab: PlannerTab; setTab: (t: PlannerTab) => void; goShopping: () => void }) {
  const generate = useGenerateList();
  const run = (src: 'quick' | 'week') => { if (generate(src)) goShopping(); };
  return (
    <section className="page">
      <header className="page-head">
        <div>
          <h1>Meal planner</h1>
          <p className="muted">Pick meals for a quick shop, or plan the whole week.</p>
        </div>
      </header>
      <Chips label="Planning mode" value={tab} onChange={setTab}
        options={[{ value: 'quick', label: 'Quick selection' }, { value: 'week', label: 'Weekly plan' }]} />
      <div className="tab-panel">
        {tab === 'quick' ? <QuickSelection onGenerate={() => run('quick')} /> : <WeekPlanner onGenerate={() => run('week')} />}
      </div>
      <p className="muted small tab-hint"><CalendarRange size={14} aria-hidden /> The shopping list can also combine both. Choose that on the Shopping list page.</p>
    </section>
  );
}
