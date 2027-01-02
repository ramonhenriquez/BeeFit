import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Pencil, Plus, Star, Target, Trash2 } from 'lucide-react';
import { useStore } from '../store';
import type { Food, Goals, LogEntry, LoggedNutrition, Macros, Slot, Unit } from '../types';
import { DIARY_EXTRAS, EXTRA_LABELS, EXTRA_UNITS, NUTRIENTS, NUTRIENT_LABELS, NUTRIENT_UNITS, SLOTS, SLOT_LABELS } from '../types';
import { dayTotals, extraTotals, foodNutrition, formatNutrient, isoDate, logFood, logRecipe, resizeEntry, shiftDate } from '../lib/nutrition';
import { catalogName, lastServing, recentFoodIds, searchFoods, SOURCE_LABEL, type SearchHit } from '../lib/catalog';
import { chainOf, restaurantChainName, restaurantFoodId, restaurantName, restaurantSourceLine } from '../lib/restaurants';
import { formatQuantity } from '../lib/units';
import { Button, Chips, EmptyState, Field, FoodSelect, IconButton, Modal, NoResults, NumberInput, SearchInput, UnitSelect } from '../components/ui';

/** One-line summary of a snapshot; unknown values show as a dash, never 0. */
export function nutritionLine(n: LoggedNutrition): string {
  if (NUTRIENTS.every((k) => n[k] === null)) return 'No nutrition data';
  const extra = DIARY_EXTRAS.filter((k) => n.extra?.[k] !== undefined).map((k) => `${EXTRA_LABELS[k]} ${formatNutrient(n.extra![k]!)} ${EXTRA_UNITS[k]}`);
  return [`${n.incomplete ? '≥ ' : ''}${formatNutrient(n.kcal)} kcal · P ${formatNutrient(n.protein)} · C ${formatNutrient(n.carbs)} · F ${formatNutrient(n.fat)}`, ...extra].join(' · ');
}

function AddEntry({ date, slot: slot0, onClose }: { date: string; slot: Slot; onClose: () => void }) {
  const { data, update, foodById, recipeById, toast, adoptFood, adoptRestaurant } = useStore();
  const [q, setQ] = useState('');
  const [kind, setKind] = useState<'food' | 'recipe'>('food');
  const [slot, setSlot] = useState<Slot>(slot0);
  const [foodId, setFoodId] = useState('');
  const [recipeId, setRecipeId] = useState('');
  const [qty, setQty] = useState(NaN);
  const [unit, setUnit] = useState<Unit>('g');
  const [servings, setServings] = useState(1);
  const [error, setError] = useState('');
  const recipes = useMemo(() => [...data.recipes].sort((a, b) => a.name.localeCompare(b.name)), [data.recipes]);

  // Suggest the serving used last time for this food, else its usual quantity.
  const pickFood = (id: string, f: Food | undefined = foodById.get(id)) => {
    setFoodId(id);
    const last = lastServing(data.log, id);
    if (last) { setQty(last.quantity); setUnit(last.unit); } else if (f) { setQty(f.defaultQuantity); setUnit(f.defaultUnit); }
  };
  const last = foodId ? lastServing(data.log, foodId) : null;
  const selected = foodById.get(foodId);
  const hits = useMemo(() => searchFoods(q, data.foods, 8), [q, data.foods]);
  const favorites = data.foods.filter((f) => f.favorite).sort((a, b) => a.name.localeCompare(b.name));
  const recent = recentFoodIds(data.log).map((id) => foodById.get(id)).filter((f): f is Food => !!f);
  const toggleFavorite = (f: Food) => update((d) => ({ ...d, foods: d.foods.map((x) => (x.id === f.id ? { ...x, favorite: !x.favorite || undefined } : x)) }));
  const preview = selected && qty > 0 ? foodNutrition(selected, qty, unit) : null;
  const hitInfo = (h: SearchHit) => h.kind === 'mine'
    ? { id: h.food.id, name: h.food.name, tag: h.food.restaurant ? restaurantChainName(h.food) || 'Restaurant' : h.food.source ? 'USDA' : h.food.custom ? 'Yours' : 'Built-in', pick: () => h.food }
    : h.kind === 'catalog'
      ? { id: `usda-${h.item.fdcId}`, name: catalogName(h.item), tag: 'USDA', pick: () => adoptFood(h.item.fdcId) }
      : { id: restaurantFoodId(h.item.id), name: restaurantName(h.item), tag: chainOf(h.item.chain)?.name ?? 'Restaurant', pick: () => adoptRestaurant(h.item.id) };
  const servingBased = selected?.nutrition?.unit === 'serving';
  const quickRow = (label: string, foods: Food[]) => foods.length > 0 && (
    <div className="pick-row">
      <span className="muted small">{label}</span>
      <div className="chips" role="group" aria-label={label}>
        {foods.slice(0, 8).map((f) => <button key={f.id} type="button" className={`chip ${f.id === foodId ? 'is-active' : ''}`} onClick={() => pickFood(f.id, f)}>{f.name}</button>)}
      </div>
    </div>
  );

  const save = () => {
    let entry: LogEntry;
    if (kind === 'food') {
      const f = foodById.get(foodId);
      if (!f) return setError('Choose a food.');
      if (!(qty > 0)) return setError('Enter an amount above 0.');
      entry = logFood(f, qty, unit, date, slot);
    } else {
      const r = recipeById.get(recipeId);
      if (!r) return setError('Choose a recipe.');
      if (!(servings > 0)) return setError('Enter servings above 0.');
      entry = logRecipe(r, servings, foodById, date, slot);
    }
    update((d) => ({ ...d, log: [...d.log, entry] }));
    toast(`Logged ${entry.name}.`);
    onClose();
  };

  return (
    <Modal title="Log what you ate" onClose={onClose}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" onClick={save}>Add to diary</Button></>}>
      <div className="form-grid">
        <Chips label="Entry type" value={kind} onChange={(k) => { setKind(k); setError(''); }}
          options={[{ value: 'food', label: 'Food' }, { value: 'recipe', label: 'Recipe' }]} />
        <Field label="Meal">
          <select value={slot} onChange={(e) => setSlot(e.target.value as Slot)}>
            {SLOTS.map((s) => <option key={s} value={s}>{SLOT_LABELS[s]}</option>)}
          </select>
        </Field>
        {kind === 'food' ? (
          <>
            <SearchInput value={q} onChange={setQ} placeholder="Search foods, restaurants and USDA" />
            {q.trim() ? (
              hits.length ? (
                <ul className="pick-list" aria-label="Search results">
                  {hits.map((h) => {
                    const { id, name, tag, pick } = hitInfo(h);
                    return (
                      <li key={id}>
                        <button type="button" className={`pick-item ${id === foodId ? 'is-active' : ''}`}
                          onClick={() => { const f = pick(); pickFood(f.id, f); setQ(''); }}>
                          <span>{h.kind === 'mine' && h.food.favorite ? '★ ' : ''}{name}</span>
                          <span className="tag">{tag}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              ) : <NoResults query={q} what="foods" onClear={() => setQ('')}>You can add your own on the Foods page.</NoResults>
            ) : <>{quickRow('Favorites', favorites)}{quickRow('Recent', recent)}</>}
            <Field label="Food"><FoodSelect foods={data.foods} value={foodId} onChange={pickFood} restaurants /></Field>
            {selected && (
              <div className="food-detail">
                <span className="muted small">
                  {selected.source ? `${SOURCE_LABEL[selected.source.dataset]} ${selected.source.version} · FDC ${selected.source.fdcId}` : restaurantSourceLine(selected) ?? (selected.custom ? 'Your food' : 'Built-in food')}
                </span>
                <IconButton label={selected.favorite ? 'Remove from favorites' : 'Add to favorites'} aria-pressed={!!selected.favorite} onClick={() => toggleFavorite(selected)}>
                  <Star size={16} fill={selected.favorite ? 'currentColor' : 'none'} />
                </IconButton>
              </div>
            )}
            {(selected?.portions || last || servingBased) && (
              <div className="chips" role="group" aria-label="Serving sizes">
                {last && <button type="button" className="chip" onClick={() => { setQty(last.quantity); setUnit(last.unit); }}>Last time · {formatQuantity(last.quantity, last.unit)}</button>}
                {servingBased && [0.5, 1, 2].map((n) => (
                  <button key={n} type="button" className="chip" onClick={() => { setQty(n); setUnit('serving'); }}>{n === 0.5 ? '½' : n} serving{n > 1 ? 's' : ''}</button>
                ))}
                {selected?.portions?.map((p) => (
                  <button key={p.label} type="button" className="chip" onClick={() => { setQty(p.grams); setUnit('g'); }}>{p.label} · {p.grams} g</button>
                ))}
              </div>
            )}
            <div className="row-2">
              <Field label="Amount eaten"><NumberInput value={qty} onChange={setQty} /></Field>
              <Field label="Unit"><UnitSelect value={unit} onChange={(u) => u && setUnit(u)} /></Field>
            </div>
            {preview && (
              <p className="muted small" data-testid="entry-preview">
                {selected?.nutrition && preview.kcal === null && preview.protein === null
                  ? `Nutrition is recorded per ${formatQuantity(selected.nutrition.per, selected.nutrition.unit)}; pick a compatible unit to calculate it.`
                  : nutritionLine(preview)}
              </p>
            )}
          </>
        ) : (
          <>
            <Field label="Recipe">
              <select value={recipeId} onChange={(e) => setRecipeId(e.target.value)}>
                {!recipeId && <option value="">Choose a recipe…</option>}
                {recipes.map((r) => <option key={r.id} value={r.id}>{r.emoji} {r.name}</option>)}
              </select>
            </Field>
            <Field label="Servings eaten"><NumberInput value={servings} onChange={setServings} /></Field>
          </>
        )}
        {error && <p className="field-error" role="alert">{error}</p>}
      </div>
    </Modal>
  );
}

function EditAmount({ entry, onClose }: { entry: LogEntry; onClose: () => void }) {
  const { update } = useStore();
  const [amount, setAmount] = useState(entry.kind === 'food' ? entry.quantity : entry.servings);
  const [error, setError] = useState('');
  const save = () => {
    if (!(amount > 0)) return setError('Enter an amount above 0.');
    update((d) => ({ ...d, log: d.log.map((e) => (e.id === entry.id ? resizeEntry(e, amount) : e)) }));
    onClose();
  };
  return (
    <Modal title={`Edit ${entry.name}`} onClose={onClose}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" onClick={save}>Save</Button></>}>
      <Field label={entry.kind === 'food' ? `Amount (${formatQuantity(null, entry.unit)})` : 'Servings'} error={error}
        hint="Nutrition is rescaled from the values recorded when this was logged.">
        <NumberInput value={amount} onChange={setAmount} />
      </Field>
    </Modal>
  );
}

function GoalsEditor({ onClose }: { onClose: () => void }) {
  const { data, update, toast } = useStore();
  const [g, setG] = useState<Macros>({ ...data.goals });
  const [error, setError] = useState('');
  const save = () => {
    if (NUTRIENTS.some((k) => !(g[k] >= 0))) return setError('Enter 0 or more for each goal.');
    update((d) => ({ ...d, goals: { ...d.goals, ...g } as Goals }));
    toast('Goals saved.');
    onClose();
  };
  return (
    <Modal title="Daily goals" onClose={onClose}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" onClick={save}>Save goals</Button></>}>
      <div className="row-2">
        {NUTRIENTS.map((k) => (
          <Field key={k} label={`${NUTRIENT_LABELS[k]} (${NUTRIENT_UNITS[k]})`}>
            <NumberInput value={g[k]} onChange={(v) => setG((x) => ({ ...x, [k]: v }))} />
          </Field>
        ))}
      </div>
      {error && <p className="field-error" role="alert">{error}</p>}
    </Modal>
  );
}

const amountLabel = (e: LogEntry) => e.kind === 'food'
  ? formatQuantity(e.quantity, e.unit)
  : `${e.servings} serving${e.servings === 1 ? '' : 's'}`;

export function DiaryPage() {
  const { data, act, foodById, recipeById } = useStore();
  const [date, setDate] = useState(isoDate);
  const [adding, setAdding] = useState<Slot | null>(null);
  const [editing, setEditing] = useState<LogEntry | null>(null);
  const [goals, setGoals] = useState(false);
  const entries = useMemo(() => data.log.filter((e) => e.date === date), [data.log, date]);
  const totals = dayTotals(entries);
  const extras = extraTotals(entries);
  const today = isoDate();

  return (
    <section className="page">
      <header className="page-head">
        <div>
          <h1>Food diary</h1>
          <p className="muted">What you actually ate. Planned meals are not counted until you log them.</p>
        </div>
        <Button variant="primary" icon={<Plus size={18} />} onClick={() => setAdding('breakfast')}>Log food</Button>
      </header>

      <div className="toolbar">
        <IconButton label="Previous day" onClick={() => setDate((d) => shiftDate(d, -1))}><ChevronLeft size={18} /></IconButton>
        <input type="date" aria-label="Diary date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
        <IconButton label="Next day" onClick={() => setDate((d) => shiftDate(d, 1))}><ChevronRight size={18} /></IconButton>
        {date !== today && <Button size="sm" onClick={() => setDate(today)}>Today</Button>}
      </div>

      <article className="panel" aria-label="Daily totals">
        <header className="panel-head"><h2>Totals vs goals</h2>
          <Button size="sm" variant="ghost" icon={<Target size={16} />} onClick={() => setGoals(true)}>Edit goals</Button>
        </header>
        <ul className="nutrient-totals">
          {NUTRIENTS.map((k) => {
            const t = totals[k]; const goal = data.goals[k];
            const pct = goal > 0 ? Math.min(100, (t.total / goal) * 100) : 0;
            const left = Math.round(goal - t.total);
            return (
              <li key={k} data-nutrient={k}>
                <div className="nt-line">
                  <strong>{NUTRIENT_LABELS[k]}</strong>
                  <span className="qty">{t.partial && t.total > 0 ? '≥ ' : ''}{Math.round(t.total)} / {goal} {NUTRIENT_UNITS[k]}</span>
                </div>
                <div className="progress" aria-hidden><span style={{ width: `${pct}%` }} /></div>
                <span className="muted small">
                  {left >= 0 ? `${left} ${NUTRIENT_UNITS[k]} left` : `${-left} ${NUTRIENT_UNITS[k]} over`}
                  {t.unknown > 0 && ` · ${t.unknown} entr${t.unknown === 1 ? 'y' : 'ies'} without data`}
                  {t.unknown === 0 && t.partial && ' · some ingredients without data'}
                </span>
              </li>
            );
          })}
        </ul>
        {entries.length > 0 && (
          <p className="muted small" data-testid="extra-totals">
            {DIARY_EXTRAS.map((k) => {
              const t = extras[k];
              const v = t.unknown === entries.length ? '—' : `${t.partial ? '≥ ' : ''}${Math.round(t.total * 10) / 10}`;
              return `${EXTRA_LABELS[k]} ${v} ${EXTRA_UNITS[k]}`;
            }).join(' · ')}
            {DIARY_EXTRAS.some((k) => extras[k].partial && extras[k].unknown < entries.length) && ' (≥ means some entries have no data)'}
          </p>
        )}
      </article>

      {SLOTS.map((s) => {
        const list = entries.filter((e) => e.slot === s);
        return (
          <div key={s} className="group">
            <h2 className="group-title">{SLOT_LABELS[s]} <span className="count">{list.length}</span>
              <Button size="sm" variant="ghost" icon={<Plus size={14} />} onClick={() => setAdding(s)}>{`Add ${SLOT_LABELS[s].toLowerCase()}`}</Button>
            </h2>
            {list.length > 0 && (
              <ul className="food-list">
                {list.map((e) => {
                  const gone = e.kind === 'food' ? !foodById.has(e.foodId) : !recipeById.has(e.recipeId);
                  const n = e.nutrition;
                  return (
                    <li key={e.id} className="food-row">
                      <div className="food-main">
                        <span className="food-name">{e.name}{gone && <span className="tag">Deleted</span>}</span>
                        <span className="muted small">{amountLabel(e)}</span>
                        <span className="muted small">{nutritionLine(n)}</span>
                      </div>
                      <IconButton label={`Edit ${e.name}`} onClick={() => setEditing(e)}><Pencil size={16} /></IconButton>
                      <IconButton label={`Remove ${e.name}`} onClick={() => act((d) => ({ ...d, log: d.log.filter((x) => x.id !== e.id) }), `Removed ${e.name}.`)}><Trash2 size={16} /></IconButton>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        );
      })}
      {entries.length === 0 && <EmptyState title="Nothing logged for this day">Log foods or recipe servings you ate.</EmptyState>}

      {adding && <AddEntry date={date} slot={adding} onClose={() => setAdding(null)} />}
      {editing && <EditAmount entry={editing} onClose={() => setEditing(null)} />}
      {goals && <GoalsEditor onClose={() => setGoals(false)} />}
    </section>
  );
}
