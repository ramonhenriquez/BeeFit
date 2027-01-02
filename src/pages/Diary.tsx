import { useMemo, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, Plus, Star, Target, Trash2, X } from 'lucide-react';
import { useStore } from '../store';
import type { Food, Goals, LogEntry, LoggedNutrition, Macros, MaybeMacros, Recipe, Slot, Unit } from '../types';
import { DIARY_EXTRAS, EXTRA_LABELS, EXTRA_UNITS, NUTRIENTS, NUTRIENT_LABELS, NUTRIENT_UNITS, SLOTS, SLOT_LABELS } from '../types';
import { customFood, dayTotals, defaultServing, entryPer, extraTotals, foodNutrition, formatNutrient, isOneOff, isoDate, logFood, logRecipe, perBase, recipeNutrition, resizeEntry, shiftDate, supportedUnits, withEntryNutrition, type CustomFoodInput, type DiaryExtras } from '../lib/nutrition';
import { catalogName, lastServing, searchFoods, SOURCE_LABEL } from '../lib/catalog';
import { chainOf, restaurantChainName, restaurantFoodId, restaurantName, restaurantSourceLine } from '../lib/restaurants';
import { formatQuantity } from '../lib/units';
import { Button, EmptyState, Field, IconButton, Modal, NoResults, NumberInput, SearchInput, UnitSelect } from '../components/ui';

/** One-line summary of a snapshot; unknown values show as a dash, never 0. */
export function nutritionLine(n: LoggedNutrition): string {
  if (NUTRIENTS.every((k) => n[k] === null)) return 'No nutrition data';
  const extra = DIARY_EXTRAS.filter((k) => n.extra?.[k] !== undefined).map((k) => `${EXTRA_LABELS[k]} ${formatNutrient(n.extra![k]!)} ${EXTRA_UNITS[k]}`);
  return [`${n.incomplete ? '≥ ' : ''}${formatNutrient(n.kcal)} kcal · P ${formatNutrient(n.protein)} · C ${formatNutrient(n.carbs)} · F ${formatNutrient(n.fat)}`, ...extra].join(' · ');
}

type Picked = { kind: 'food'; food: Food } | { kind: 'recipe'; recipe: Recipe };
type Hit = { key: string; name: string; tag: string; fav?: boolean; pick: () => Picked };

const blankValues = (): MaybeMacros => ({ kcal: null, protein: null, carbs: null, fat: null });
const num = (v: number | null) => (v === null || Number.isNaN(v) ? null : v);

/** Calories, macros and (collapsed) diary extras. Blank means unknown, never 0. */
function NutritionFields({ values, extra, onChange, open }: {
  values: MaybeMacros; extra: DiaryExtras; open?: boolean;
  onChange: (values: MaybeMacros, extra: DiaryExtras) => void;
}) {
  return (
    <>
      <div className="macro-grid">
        {NUTRIENTS.map((k) => (
          <Field key={k} label={`${NUTRIENT_LABELS[k]} (${NUTRIENT_UNITS[k]})`}>
            <NumberInput value={values[k]} placeholder="?" onChange={(v) => onChange({ ...values, [k]: num(v) }, extra)} />
          </Field>
        ))}
      </div>
      <details className="more-nutrients" open={open}>
        <summary>More nutrients</summary>
        <div className="macro-grid">
          {DIARY_EXTRAS.map((k) => (
            <Field key={k} label={`${EXTRA_LABELS[k]} (${EXTRA_UNITS[k]})`}>
              <NumberInput value={extra[k] ?? null} placeholder="?" onChange={(v) => {
                const next = { ...extra }; const n = num(v);
                if (n === null) delete next[k]; else next[k] = n;
                onChange(values, next);
              }} />
            </Field>
          ))}
        </div>
      </details>
      <p className="muted small">Leave a value blank if you don’t know it. Blank is unknown, not 0.</p>
    </>
  );
}

const validValues = (values: MaybeMacros, extra: DiaryExtras) =>
  NUTRIENTS.every((k) => values[k] === null || values[k]! >= 0) && Object.values(extra).every((v) => v >= 0);

function AddEntry({ date, slot, onClose }: { date: string; slot: Slot; onClose: () => void }) {
  const { data, update, foodById, adoptFood, adoptRestaurant } = useStore();
  const meal = SLOT_LABELS[slot].toLowerCase();
  const [q, setQ] = useState('');
  const [picked, setPicked] = useState<Picked | null>(null);
  const [custom, setCustom] = useState<null | (CustomFoodInput & { amount: number; save: boolean })>(null);
  const [qty, setQty] = useState(NaN);
  const [unit, setUnit] = useState<Unit>('serving');
  const [error, setError] = useState('');
  const [added, setAdded] = useState<string[]>([]);

  const food = picked?.kind === 'food' ? foodById.get(picked.food.id) ?? picked.food : undefined;
  const recipe = picked?.kind === 'recipe' ? picked.recipe : undefined;
  const last = food ? lastServing(data.log, food.id) : null;
  const units = food ? supportedUnits(food) : [];

  const pickFood = (f: Food): Picked => {
    const d = defaultServing(f, lastServing(data.log, f.id));
    setQty(d.quantity); setUnit(d.unit);
    return { kind: 'food', food: f };
  };
  const pickRecipe = (r: Recipe): Picked => { setQty(1); setUnit('serving'); return { kind: 'recipe', recipe: r }; };

  const hits = useMemo((): Hit[] => {
    const terms = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (!terms.length) {
      return data.foods.filter((f) => f.favorite).sort((a, b) => a.name.localeCompare(b.name))
        .map((f) => ({ key: f.id, name: f.name, tag: '★', fav: true, pick: () => pickFood(f) }));
    }
    const recipes: Hit[] = data.recipes.filter((r) => terms.every((t) => r.name.toLowerCase().includes(t))).slice(0, 4)
      .map((r) => ({ key: `r-${r.id}`, name: r.name, tag: 'Recipe', pick: () => pickRecipe(r) }));
    const foods: Hit[] = searchFoods(q, data.foods, 10).map((h) => h.kind === 'mine'
      ? { key: h.food.id, name: h.food.name, fav: h.food.favorite, tag: h.food.restaurant ? restaurantChainName(h.food) || 'Restaurant' : h.food.source ? 'USDA' : h.food.custom ? 'Yours' : 'Built-in', pick: () => pickFood(h.food) }
      : h.kind === 'catalog'
        ? { key: `usda-${h.item.fdcId}`, name: catalogName(h.item), tag: 'USDA', pick: () => pickFood(adoptFood(h.item.fdcId)) }
        : { key: restaurantFoodId(h.item.id), name: restaurantName(h.item), tag: chainOf(h.item.chain)?.name ?? 'Restaurant', pick: () => pickFood(adoptRestaurant(h.item.id)) });
    // Recipes follow the best few food matches, so a food search still leads with foods.
    return [...foods.slice(0, 3), ...recipes, ...foods.slice(3)];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, data.foods, data.recipes]);

  const toggleFavorite = (f: Food) => update((d) => ({ ...d, foods: d.foods.map((x) => (x.id === f.id ? { ...x, favorite: !x.favorite || undefined } : x)) }));
  const startCustom = () => { setCustom({ name: q.trim(), serving: '', values: blankValues(), extra: {}, amount: 1, save: false }); setPicked(null); setError(''); };
  const reset = () => { setPicked(null); setCustom(null); setQ(''); setError(''); };

  const add = (entry: LogEntry, saveFood?: Food) => {
    update((d) => ({ ...d, foods: saveFood ? [...d.foods, saveFood] : d.foods, log: [...d.log, entry] }));
    setAdded((a) => [...a, entry.name]);
    reset();
  };

  const save = () => {
    if (custom) {
      if (!custom.name.trim()) return setError('Enter a name.');
      if (!(custom.amount > 0)) return setError('Enter how many servings you ate (above 0).');
      if (!validValues(custom.values, custom.extra)) return setError('Nutrition values can’t be negative.');
      const f = customFood(custom, custom.save);
      return add(logFood(f, custom.amount, 'serving', date, slot), custom.save ? f : undefined);
    }
    if (!(qty > 0)) return setError('Enter an amount above 0.');
    if (food) return add(logFood(food, qty, unit, date, slot));
    if (recipe) return add(logRecipe(recipe, qty, foodById, date, slot));
  };

  const preview = food && qty > 0 ? foodNutrition(food, qty, unit) : recipe && qty > 0 ? recipeNutrition(recipe, qty, foodById) : null;
  const servingBased = food?.nutrition?.unit === 'serving' || !!recipe;
  const chip = (label: string, q2: number, u: Unit) => (
    <button key={label} type="button" className={`chip ${qty === q2 && unit === u ? 'is-active' : ''}`} onClick={() => { setQty(q2); setUnit(u); }}>{label}</button>
  );
  const active = !!(picked || custom);

  return (
    <Modal title={`Add to ${meal}`} onClose={onClose}
      footer={active
        ? <><Button variant="ghost" onClick={reset}>Back</Button><Button variant="primary" onClick={save}>{`Add to ${meal}`}</Button></>
        : <Button variant={added.length ? 'primary' : 'ghost'} onClick={onClose}>Done</Button>}>
      <div className="form-grid log-sheet">
        {added.length > 0 && !active && (
          <p className="added-line small" role="status"><Check size={14} aria-hidden /> Added {added.join(', ')}</p>
        )}
        {custom ? (
          <>
            <Field label="Food name"><input value={custom.name} onChange={(e) => setCustom({ ...custom, name: e.target.value })} placeholder="e.g. Sushi combo" autoComplete="off" /></Field>
            <div className="pair">
              <Field label="Serving (optional)"><input value={custom.serving} onChange={(e) => setCustom({ ...custom, serving: e.target.value })} placeholder="e.g. 1 bar" autoComplete="off" /></Field>
              <Field label="Servings eaten"><NumberInput value={custom.amount} onChange={(v) => setCustom({ ...custom, amount: v })} /></Field>
            </div>
            <div className="chips" role="group" aria-label="Servings eaten presets">
              {[0.5, 0.8, 1, 2].map((n) => (
                <button key={n} type="button" className={`chip ${custom.amount === n ? 'is-active' : ''}`} onClick={() => setCustom({ ...custom, amount: n })}>{n === 0.5 ? '½' : n}</button>
              ))}
            </div>
            <p className="muted small">Nutrition for one serving:</p>
            <NutritionFields values={custom.values} extra={custom.extra} onChange={(values, extra) => setCustom({ ...custom, values, extra })} />
            <label className="check-line"><input type="checkbox" checked={custom.save} onChange={(e) => setCustom({ ...custom, save: e.target.checked })} /> Save to my foods for next time</label>
          </>
        ) : picked ? (
          <>
            <div className="picked">
              <div className="food-main">
                <strong>{food?.name ?? recipe?.name}</strong>
                <span className="muted small">
                  {food ? (food.source ? `${SOURCE_LABEL[food.source.dataset]} ${food.source.version} · FDC ${food.source.fdcId}` : restaurantSourceLine(food) ?? (food.custom ? 'Your food' : 'Built-in food')) : 'Recipe'}
                </span>
              </div>
              {food && (
                <IconButton label={food.favorite ? 'Remove from favorites' : 'Add to favorites'} aria-pressed={!!food.favorite} onClick={() => toggleFavorite(food)}>
                  <Star size={16} fill={food.favorite ? 'currentColor' : 'none'} />
                </IconButton>
              )}
              <IconButton label="Choose something else" onClick={() => setPicked(null)}><X size={16} /></IconButton>
            </div>
            {(servingBased || food?.portions || (last && units.includes(last.unit))) && (
              <div className="chips" role="group" aria-label="Serving sizes">
                {last && units.includes(last.unit) && chip(`Last time · ${formatQuantity(last.quantity, last.unit)}`, last.quantity, last.unit)}
                {servingBased && [0.5, 1, 2].map((n) => chip(`${n === 0.5 ? '½' : n} serving${n > 1 ? 's' : ''}`, n, 'serving'))}
                {food?.portions?.map((p) => units.includes('g') && chip(`${p.label} · ${p.grams} g`, p.grams, 'g'))}
              </div>
            )}
            <div className="pair">
              <Field label={recipe ? 'Servings eaten' : 'Amount eaten'}><NumberInput value={qty} onChange={setQty} /></Field>
              {food && units.length > 1 && <Field label="Unit"><UnitSelect value={unit} units={units} onChange={(u) => u && setUnit(u)} /></Field>}
              {food && units.length === 1 && <div className="field"><span className="field-label">Unit</span><span className="unit-static">{formatQuantity(null, unit)}</span></div>}
            </div>
            {preview && <p className="muted small" data-testid="entry-preview">{nutritionLine(preview)}</p>}
          </>
        ) : (
          <>
            <div className="log-search">
              <SearchInput value={q} onChange={setQ} placeholder="Search foods and recipes" />
              <Button variant="ghost" size="sm" icon={<Plus size={16} />} onClick={startCustom}>Add custom food</Button>
            </div>
            {hits.length > 0 ? (
              <ul className="pick-list" aria-label={q.trim() ? 'Search results' : 'Favorites'}>
                {hits.map((h) => (
                  <li key={h.key}>
                    <button type="button" className="pick-item" onClick={() => { setPicked(h.pick()); setError(''); }}>
                      <span>{h.fav && q.trim() ? '★ ' : ''}{h.name}</span>
                      {h.tag !== '★' && <span className="tag">{h.tag}</span>}
                    </button>
                  </li>
                ))}
              </ul>
            ) : q.trim() ? (
              <NoResults query={q} what="foods or recipes">
                <Button size="sm" variant="primary" icon={<Plus size={14} />} onClick={startCustom}>{`Add “${q.trim()}” as a custom food`}</Button>
              </NoResults>
            ) : (
              <p className="muted small">Search your foods, USDA foods, restaurants and recipes. Starred foods appear here.</p>
            )}
          </>
        )}
        {error && <p className="field-error" role="alert">{error}</p>}
      </div>
    </Modal>
  );
}

function EditEntry({ entry, onClose, onDelete }: { entry: LogEntry; onClose: () => void; onDelete: () => void }) {
  const { update, foodById } = useStore();
  const [amount, setAmount] = useState(entry.kind === 'food' ? entry.quantity : entry.servings);
  const start = entry.kind === 'food' ? entryPer(entry) : null;
  const [per, setPer] = useState(start);
  const [dirty, setDirty] = useState(false);
  const saved = entry.kind === 'food' ? foodById.get(entry.foodId) : undefined;
  const canUpdateFood = !!saved?.custom && !saved.source && !saved.restaurant && (!saved.nutrition || saved.nutrition.unit === (entry.kind === 'food' ? entry.unit : null));
  const [alsoFood, setAlsoFood] = useState(false);
  const [error, setError] = useState('');
  const unknown = NUTRIENTS.some((k) => entry.nutrition[k] === null);
  const base = entry.kind === 'food' ? formatQuantity(perBase(entry.unit), entry.unit) : '';

  const save = () => {
    if (!(amount > 0)) return setError('Enter an amount above 0.');
    if (per && !validValues(per.values, per.extra)) return setError('Nutrition values can’t be negative.');
    const next = entry.kind === 'food' && dirty && per ? withEntryNutrition(entry, amount, per) : resizeEntry(entry, amount);
    update((d) => ({
      ...d,
      log: d.log.map((e) => (e.id === entry.id ? next : e)),
      foods: alsoFood && dirty && per && saved && entry.kind === 'food'
        ? d.foods.map((f) => {
          if (f.id !== saved.id) return f;
          const extra = { ...f.nutrition?.extra };
          for (const k of DIARY_EXTRAS) { if (per.extra[k] === undefined) delete extra[k]; else extra[k] = per.extra[k]; }
          return { ...f, nutrition: { per: perBase(entry.unit), unit: entry.unit, ...per.values, ...(Object.keys(extra).length ? { extra } : {}) } };
        })
        : d.foods,
    }));
    onClose();
  };
  return (
    <Modal title={entry.name} onClose={onClose}
      footer={<>
        <Button variant="ghost" className="push-start danger-text" icon={<Trash2 size={16} />} onClick={onDelete}>Delete</Button>
        <Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" onClick={save}>Save</Button>
      </>}>
      <div className="form-grid">
        <Field label={entry.kind === 'food' ? `Amount (${formatQuantity(null, entry.unit)})` : 'Servings'}>
          <NumberInput value={amount} onChange={setAmount} />
        </Field>
        {per ? (
          <details className="more-nutrients" open={unknown}>
            <summary>Nutrition per {base}</summary>
            <NutritionFields values={per.values} extra={per.extra} onChange={(values, extra) => { setPer({ values, extra }); setDirty(true); }} />
            {canUpdateFood && <label className="check-line"><input type="checkbox" checked={alsoFood} onChange={(e) => setAlsoFood(e.target.checked)} /> Also use these values for {saved!.name} next time</label>}
            <p className="muted small">Changes apply to this entry only{canUpdateFood ? ' unless you tick the box' : ''}. Other days stay as logged.</p>
          </details>
        ) : <p className="muted small">Nutrition is rescaled from the values recorded when this was logged.</p>}
        {error && <p className="field-error" role="alert">{error}</p>}
      </div>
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

/** Meal for the general "Log food" button, from the time of day. */
const slotNow = (h = new Date().getHours()): Slot => (h < 11 ? 'breakfast' : h < 16 ? 'lunch' : h < 21 ? 'dinner' : 'snack');

const amountLabel = (e: LogEntry) => e.kind === 'food'
  ? e.unit === 'serving' ? `${formatQuantity(e.quantity, null)} serving${e.quantity === 1 ? '' : 's'}` : formatQuantity(e.quantity, e.unit)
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
  const remove = (e: LogEntry) => act((d) => ({ ...d, log: d.log.filter((x) => x.id !== e.id) }), `Removed ${e.name}.`);

  return (
    <section className="page">
      <header className="page-head">
        <div>
          <h1>Food diary</h1>
          <p className="muted">What you ate. Planned meals count once logged.</p>
        </div>
        <Button variant="primary" icon={<Plus size={18} />} onClick={() => setAdding(slotNow())}>Log food</Button>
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
                  {t.unknown > 0 && ` · ${t.unknown} without data`}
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
              <ul className="food-list diary-list">
                {list.map((e) => {
                  const gone = e.kind === 'food' ? !isOneOff(e.foodId) && !foodById.has(e.foodId) : !recipeById.has(e.recipeId);
                  return (
                    <li key={e.id} className="diary-row">
                      <button type="button" className="diary-entry" aria-label={`Edit ${e.name}`} onClick={() => setEditing(e)}>
                        <span className="food-name">{e.name}{gone && <span className="tag">Deleted</span>}</span>
                        <span className="muted small">{amountLabel(e)} · {nutritionLine(e.nutrition)}</span>
                      </button>
                      <IconButton className="quiet" label={`Remove ${e.name}`} onClick={() => remove(e)}><Trash2 size={15} /></IconButton>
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
      {editing && <EditEntry entry={editing} onClose={() => setEditing(null)} onDelete={() => { remove(editing); setEditing(null); }} />}
      {goals && <GoalsEditor onClose={() => setGoals(false)} />}
    </section>
  );
}
