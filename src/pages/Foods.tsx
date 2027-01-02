import { useMemo, useState } from 'react';
import { Database, Pencil, Plus, Star, Trash2 } from 'lucide-react';
import { useStore } from '../store';
import type { Category, Extras, Food, MaybeMacros, Nutrition, Unit } from '../types';
import { CATEGORIES, CATEGORY_LABELS, DIARY_EXTRAS, EXTRA_LABELS, EXTRA_NUTRIENTS, EXTRA_UNITS, NUTRIENTS, NUTRIENT_LABELS, NUTRIENT_UNITS } from '../types';
import { catalogName, foodMatches, searchFoods, SOURCE_LABEL, type CatalogFood } from '../lib/catalog';
import { dimensionOf } from '../lib/units';
import { formatMoney } from '../lib/budget';
import { formatQuantity } from '../lib/units';
import { uid } from '../lib/id';
import { CATALOG } from '../lib/catalog';
import { chainDisplayName, chainOf, findAdoptedRestaurant, restaurantChainName, RESTAURANT_CHAINS, RESTAURANT_ITEMS, restaurantName, restaurantSourceLine, type RestaurantItem } from '../lib/restaurants';
import { pendingStarterFoods, starterFoodUpdate } from '../lib/starter';
import { Button, CategorySelect, Chips, EmptyState, Field, IconButton, Modal, NoResults, NumberInput, SearchInput, UnitSelect, useConfirm } from '../components/ui';

/** Order-independent comparison of two nutrition records. */
export function sameNutrition(a: Nutrition | undefined, b: Nutrition | undefined): boolean {
  if (!a || !b) return a === b;
  if (a.per !== b.per || a.unit !== b.unit || NUTRIENTS.some((k) => a[k] !== b[k])) return false;
  return EXTRA_NUTRIENTS.every((k) => a.extra?.[k] === b.extra?.[k]);
}

export function FoodEditor({ food, onSave, onClose, onDelete }: { food?: Food; onSave: (f: Food) => void; onClose: () => void; onDelete?: () => void }) {
  const { data } = useStore();
  const [name, setName] = useState(food?.name ?? '');
  const [category, setCategory] = useState<Category>(food?.category ?? 'other');
  const [qty, setQty] = useState(food?.defaultQuantity ?? 1);
  const [unit, setUnit] = useState<Unit>(food?.defaultUnit ?? 'piece');
  const [notes, setNotes] = useState(food?.notes ?? '');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const n0 = food?.nutrition;
  const massDefault = dimensionOf(food?.defaultUnit ?? 'piece') === 'mass';
  const [nPer, setNPer] = useState(n0?.per ?? (massDefault ? 100 : food?.defaultQuantity ?? 1));
  const [nUnit, setNUnit] = useState<Unit>(n0?.unit ?? (massDefault ? 'g' : food?.defaultUnit ?? 'piece'));
  // NaN = blank = unknown. Never coerced to 0.
  const [macros, setMacros] = useState<Record<string, number>>(() =>
    Object.fromEntries(NUTRIENTS.map((k) => [k, n0?.[k] ?? NaN])));
  const [extra, setExtra] = useState<Record<string, number>>(() =>
    Object.fromEntries(DIARY_EXTRAS.map((k) => [k, n0?.extra?.[k] ?? NaN])));
  // Other USDA micronutrients are shown read-only and kept as they are.
  const micros = EXTRA_NUTRIENTS.filter((k) => !(DIARY_EXTRAS as readonly string[]).includes(k) && n0?.extra?.[k] !== undefined);

  const [pAmount, setPAmount] = useState(food?.price?.amount ?? NaN);
  const [pPer, setPPer] = useState(food?.price?.per ?? food?.defaultQuantity ?? 1);
  const [pUnit, setPUnit] = useState<Unit>(food?.price?.unit ?? food?.defaultUnit ?? 'piece');

  const save = () => {
    const e: Record<string, string> = {};
    const n = name.trim();
    if (!n) e.name = 'Enter a name.';
    else if (data.foods.some((f) => f.id !== food?.id && f.name.toLowerCase() === n.toLowerCase())) e.name = `“${n}” is already in your foods.`;
    if (!(qty > 0)) e.qty = 'Enter a quantity above 0.';
    const entered = NUTRIENTS.filter((k) => !Number.isNaN(macros[k]));
    for (const k of entered) if (!(macros[k] >= 0)) e[k] = 'Enter 0 or more, or leave blank if unknown.';
    for (const k of DIARY_EXTRAS) if (!Number.isNaN(extra[k]) && !(extra[k] >= 0)) e[k] = 'Enter 0 or more, or leave blank if unknown.';
    if (entered.length && !(nPer > 0)) e.nPer = 'Enter an amount above 0.';
    const priced = !Number.isNaN(pAmount);
    if (priced && !(pAmount >= 0)) e.pAmount = 'Enter 0 or more, or leave blank if unknown.';
    if (priced && !(pPer > 0)) e.pPer = 'Enter an amount above 0.';
    setErrors(e);
    if (Object.keys(e).length) return;
    let nutrition: Nutrition | undefined;
    if (entered.length) {
      const m = {} as MaybeMacros;
      for (const k of NUTRIENTS) m[k] = Number.isNaN(macros[k]) ? null : macros[k];
      nutrition = { per: nPer, unit: nUnit, ...m };
      const ex: Extras = {};
      for (const k of micros) ex[k] = n0!.extra![k];
      for (const k of DIARY_EXTRAS) if (!Number.isNaN(extra[k])) ex[k] = extra[k];
      if (Object.keys(ex).length) nutrition.extra = ex;
    }
    const next: Food = { ...food, id: food?.id ?? `f-${uid()}`, name: n, category, defaultQuantity: qty, defaultUnit: unit, notes: notes.trim() || undefined, custom: food ? food.custom : true };
    if (nutrition) next.nutrition = nutrition; else delete next.nutrition;
    if (priced) next.price = { amount: pAmount, per: pPer, unit: pUnit }; else delete next.price;
    // Changed values are no longer USDA's: the food keeps its id but becomes the user's own.
    if (food?.source && !sameNutrition(nutrition, food.nutrition)) { delete next.source; next.custom = true; }
    if (food?.restaurant && !sameNutrition(nutrition, food.nutrition)) { delete next.restaurant; next.custom = true; }
    onSave(next);
  };

  return (
    <Modal title={food ? `Edit ${food.name}` : 'Add a food'} onClose={onClose}
      footer={<>
        {food && onDelete && <Button variant="ghost" icon={<Trash2 size={16} />} onClick={onDelete} className="footer-start danger-text" aria-label={`Delete ${food.name}`}>Delete</Button>}
        <Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" onClick={save}>{food ? 'Save changes' : 'Add food'}</Button>
      </>}>
      <div className="form-grid">
        <Field label="Name" error={errors.name}><input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Feta cheese" /></Field>
        <Field label="Category"><CategorySelect value={category} onChange={setCategory} /></Field>
        <div className="row-2">
          <Field label="Usual quantity" error={errors.qty}><NumberInput value={qty} onChange={setQty} /></Field>
          <Field label="Unit"><UnitSelect value={unit} onChange={(u) => u && setUnit(u)} /></Field>
        </div>
        <Field label="Notes" hint="Optional, e.g. brand or where to find it."><textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
        <fieldset className="ing-editor">
          <legend>Nutrition <span className="muted small">(optional; leave blank if unknown, 0 means none)</span></legend>
          {food?.source && <p className="muted small">From {SOURCE_LABEL[food.source.dataset]} {food.source.version}, FDC {food.source.fdcId}. Changing these values makes this your own food.</p>}
          {food?.restaurant && <p className="muted small" data-testid="restaurant-source">From {restaurantSourceLine(food) ?? 'the restaurant library'}. Changing these values makes this your own food.</p>}
          {food?.unitWeights?.length ? <p className="muted small" data-testid="unit-weights">Verified unit weights: {food.unitWeights.map((w) => `1 ${formatQuantity(null, w.unit)} = ${w.grams} g`).join(', ')} (from USDA household measures).</p> : null}
          <div className="row-2">
            <Field label="Per amount" error={errors.nPer}><NumberInput value={nPer} onChange={setNPer} /></Field>
            <Field label="Per unit"><UnitSelect value={nUnit} onChange={(u) => u && setNUnit(u)} /></Field>
          </div>
          <div className="row-2">
            {NUTRIENTS.map((k) => (
              <Field key={k} label={`${NUTRIENT_LABELS[k]} (${NUTRIENT_UNITS[k]})`} error={errors[k]}>
                <NumberInput value={macros[k]} onChange={(v) => setMacros((m) => ({ ...m, [k]: v }))} />
              </Field>
            ))}
            {DIARY_EXTRAS.map((k) => (
              <Field key={k} label={`${EXTRA_LABELS[k]} (${EXTRA_UNITS[k]})`} error={errors[k]}>
                <NumberInput value={extra[k]} onChange={(v) => setExtra((m) => ({ ...m, [k]: v }))} />
              </Field>
            ))}
          </div>
          {micros.length > 0 && (
            <p className="muted small">Also per {formatQuantity(n0!.per, n0!.unit)}: {micros.map((k) => `${EXTRA_LABELS[k]} ${n0!.extra![k]} ${EXTRA_UNITS[k]}`).join(', ')}.</p>
          )}
        </fieldset>
        <fieldset className="ing-editor">
          <legend>Price <span className="muted small">(optional; leave blank if unknown)</span></legend>
          <Field label={`Price (${data.settings.currency})`} error={errors.pAmount}><NumberInput value={pAmount} onChange={setPAmount} /></Field>
          <div className="row-2">
            <Field label="Price per amount" error={errors.pPer}><NumberInput value={pPer} onChange={setPPer} /></Field>
            <Field label="Price per unit"><UnitSelect value={pUnit} onChange={(u) => u && setPUnit(u)} /></Field>
          </div>
        </fieldset>
      </div>
    </Modal>
  );
}

/** Review verified USDA values for unchanged starter foods and apply the chosen ones. */
function StarterReview({ foods, onApply, onClose }: { foods: Food[]; onApply: (ids: string[]) => void; onClose: () => void }) {
  const [chosen, setChosen] = useState<string[]>(() => foods.map((f) => f.id));
  return (
    <Modal wide title="USDA nutrition for starter foods" onClose={onClose}
      footer={<><Button variant="ghost" onClick={onClose}>Not now</Button><Button variant="primary" disabled={!chosen.length} onClick={() => onApply(chosen)}>Apply to {chosen.length} food{chosen.length === 1 ? '' : 's'}</Button></>}>
      <p className="muted">Each food keeps its name, category, units and price. Diary entries you already logged keep their recorded values. Foods with no single clear USDA match are not listed and stay as they are.</p>
      <ul className="review-list">
        {foods.map((f) => {
          const u = starterFoodUpdate(f)!;
          const item = CATALOG.find((c) => c.fdcId === u.source!.fdcId)!;
          return (
            <li key={f.id}>
              <label className="check">
                <input type="checkbox" checked={chosen.includes(f.id)} onChange={(e) => setChosen((l) => (e.target.checked ? [...l, f.id] : l.filter((x) => x !== f.id)))} />
                <span>
                  <strong>{f.name}</strong> → {item.usda}
                  <span className="muted small"> · {SOURCE_LABEL[u.source!.dataset]}, FDC {u.source!.fdcId} · {u.nutrition!.kcal} kcal per 100 g</span>
                  {u.unitWeights?.map((w) => <span key={w.unit} className="muted small block">1 {formatQuantity(null, w.unit)} = {w.grams} g ({w.label.split(' (')[1]?.replace(')', '')})</span>)}
                </span>
              </label>
            </li>
          );
        })}
      </ul>
    </Modal>
  );
}

export function FoodsPage() {
  const { data, update, toast, act, adoptFood, adoptRestaurant } = useStore();
  const confirm = useConfirm();
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<Category | 'all' | 'fav'>('all');
  const [chain, setChain] = useState('all');
  const hits = useMemo(() => (q.trim().length >= 2 ? searchFoods(q, data.foods, 400) : []), [q, data.foods]);
  const catalogHits = useMemo(() => hits.filter((h): h is { kind: 'catalog'; item: CatalogFood } => h.kind === 'catalog').filter((h) => cat === 'all' || h.item.category === cat).slice(0, 12), [hits, cat]);
  // Restaurant menu items not yet in the user's foods: search results, or the chosen restaurant's menu.
  const menuItems = useMemo(() => {
    if (cat !== 'all' && cat !== 'restaurant') return [];
    const fromSearch = hits.filter((h): h is { kind: 'restaurant'; item: RestaurantItem } => h.kind === 'restaurant').map((h) => h.item);
    if (q.trim().length >= 2) return fromSearch.filter((i) => chain === 'all' || cat !== 'restaurant' || i.chain === chain).slice(0, cat === 'restaurant' ? 60 : 12);
    if (cat !== 'restaurant' || chain === 'all') return [];
    return RESTAURANT_ITEMS.filter((i) => i.chain === chain && !findAdoptedRestaurant(data.foods, i.id));
  }, [hits, q, cat, chain, data.foods]);
  const addFromMenu = (i: RestaurantItem) => { const f = adoptRestaurant(i.id); toast(`Added ${f.name} to your foods.`); };
  const toggleFavorite = (f: Food) => update((d) => ({ ...d, foods: d.foods.map((x) => (x.id === f.id ? { ...x, favorite: !x.favorite || undefined } : x)) }));
  const addFromCatalog = (c: CatalogFood) => { const f = adoptFood(c.fdcId); toast(`Added ${f.name} to your foods.`); };
  const [editing, setEditing] = useState<Food | 'new' | null>(null);
  const [reviewing, setReviewing] = useState(false);
  const pending = useMemo(() => pendingStarterFoods(data.foods), [data.foods]);
  const applyStarter = (ids: string[]) => {
    act((d) => ({ ...d, foods: d.foods.map((f) => (ids.includes(f.id) ? starterFoodUpdate(f) ?? f : f)) }), `Added USDA nutrition to ${ids.length} food${ids.length === 1 ? '' : 's'}.`);
    setReviewing(false);
  };

  // Restaurants that only the user's own foods name (imported, or saved from a formerly bundled menu) get their own chip.
  const importedChains = useMemo(() => [...new Set(data.foods.map((f) => f.restaurant?.chain).filter((c): c is string => !!c && !chainOf(c)))].sort(), [data.foods]);

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    return data.foods
      .filter((f) => (cat === 'all' || (cat === 'fav' ? f.favorite : f.category === cat)) && foodMatches(f, s))
      .filter((f) => cat !== 'restaurant' || chain === 'all' || f.restaurant?.chain === chain)
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [data.foods, q, cat, chain]);

  const saveFood = (f: Food) => {
    update((d) => ({
      ...d,
      foods: d.foods.some((x) => x.id === f.id) ? d.foods.map((x) => (x.id === f.id ? f : x)) : [...d.foods, f],
      // Keep names/categories on the grocery list in sync with the food.
      grocery: d.grocery.map((g) => (g.foodId === f.id ? { ...g, name: f.name, category: f.category } : g)),
    }));
    toast(editing === 'new' ? `Added ${f.name}.` : `Saved ${f.name}.`);
    setEditing(null);
  };

  const remove = async (f: Food) => {
    const usedIn = data.recipes.filter((r) => r.ingredients.some((i) => i.foodId === f.id));
    if (usedIn.length) {
      await confirm({
        title: `${f.name} is used in recipes`,
        message: `Remove it from ${usedIn.map((r) => r.name).join(', ')} first, then delete it.`,
        confirmLabel: 'OK',
      });
      return;
    }
    if (!(await confirm({ title: `Delete ${f.name}?`, message: 'It will also be removed from your pantry. Diary entries keep their recorded values.', confirmLabel: 'Delete', danger: true }))) return;
    act((d) => ({ ...d, foods: d.foods.filter((x) => x.id !== f.id), pantry: d.pantry.filter((p) => p.foodId !== f.id) }), `Deleted ${f.name}.`);
    setEditing(null);
  };

  const grouped = CATEGORIES.map((c) => ({ c, items: filtered.filter((f) => f.category === c) })).filter((g) => g.items.length);

  return (
    <section className="page">
      <header className="page-head">
        <div>
          <h1>Foods</h1>
          <p className="muted">{data.foods.length} ingredients your recipes and lists draw from.</p>
        </div>
        <Button variant="primary" icon={<Plus size={18} />} onClick={() => setEditing('new')}>Add food</Button>
      </header>

      {pending.length > 0 && (
        <div className="notice" role="note">
          <Database size={20} aria-hidden />
          <div>
            <strong>USDA nutrition is ready for {pending.length} starter food{pending.length === 1 ? '' : 's'}</strong>
            <p className="small">Verified matches from USDA FoodData Central. Review them before applying.</p>
          </div>
          <Button size="sm" variant="primary" onClick={() => setReviewing(true)}>Review</Button>
        </div>
      )}
      <div className="toolbar">
        <SearchInput value={q} onChange={setQ} placeholder="Search foods" />
        <Chips label="Filter by category" value={cat} onChange={setCat}
          options={[{ value: 'all', label: 'All' }, { value: 'fav', label: '★ Favorites' }, ...CATEGORIES.map((c) => ({ value: c, label: CATEGORY_LABELS[c].split(',')[0] }))]} />
        {cat === 'restaurant' && (
          <Chips label="Filter by restaurant" value={chain} onChange={setChain}
            options={[{ value: 'all', label: 'All restaurants' }, ...RESTAURANT_CHAINS.map((c) => ({ value: c.id, label: c.name })), ...importedChains.map((c) => ({ value: c, label: chainDisplayName(c) }))]} />
        )}
      </div>

      {grouped.length === 0 && (catalogHits.length || menuItems.length || (cat === 'restaurant' && !q.trim())) ? (
        cat === 'restaurant' && !q.trim() && chain === 'all' && <p className="muted">Choose a restaurant above, or search by restaurant or menu item. Items you log are added to your foods.</p>
      ) : grouped.length === 0 ? (
        q.trim() ? <NoResults query={q} what="foods" onClear={() => setQ('')}>Try another word, or add it as a new food.</NoResults>
          : <EmptyState title={cat === 'fav' ? 'No favorites yet' : 'No foods in this category'} action={<Button onClick={() => setCat('all')}>Show all foods</Button>}>
            {cat === 'fav' ? 'Tap the star on any food to keep it here.' : 'Add one with Add food.'}
          </EmptyState>
      ) : grouped.map(({ c, items }) => (
        <div key={c} className="group">
          <h2 className="group-title">{CATEGORY_LABELS[c]} <span className="count">{items.length}</span></h2>
          <ul className="food-list">
            {items.map((f) => (
              <li key={f.id} className="food-row">
                <div className="food-main">
                  <span className="food-name">{f.name}{f.source ? <span className="tag">USDA</span> : f.restaurant ? <span className="tag">{restaurantChainName(f) || 'Restaurant'}</span> : f.custom && <span className="tag">Yours</span>}</span>
                  <span className="muted small">Usually {formatQuantity(f.defaultQuantity, f.defaultUnit)}{f.notes ? `. ${f.notes}` : ''}</span>
                  <span className="muted small">{f.nutrition
                    ? `Per ${formatQuantity(f.nutrition.per, f.nutrition.unit)}: ${NUTRIENTS.map((k) => `${f.nutrition![k] ?? '?'}${k === 'kcal' ? ' kcal' : `g ${k}`}`).join(', ')}${DIARY_EXTRAS.filter((k) => f.nutrition!.extra?.[k] !== undefined).map((k) => `, ${f.nutrition!.extra![k]} ${EXTRA_UNITS[k]} ${EXTRA_LABELS[k].toLowerCase()}`).join('')}`
                    : 'No nutrition data'}</span>
                  <span className="muted small">{f.price ? `${formatMoney(f.price.amount, data.settings.currency)} per ${formatQuantity(f.price.per, f.price.unit)}` : 'No price'}</span>
                </div>
                <IconButton label={f.favorite ? `Remove ${f.name} from favorites` : `Add ${f.name} to favorites`} aria-pressed={!!f.favorite} onClick={() => toggleFavorite(f)} className="fav-btn">
                  <Star size={18} fill={f.favorite ? 'currentColor' : 'none'} />
                </IconButton>
                <IconButton label={`Edit ${f.name}`} onClick={() => setEditing(f)}><Pencil size={16} /></IconButton>
              </li>
            ))}
          </ul>
        </div>
      ))}

      {catalogHits.length > 0 && (
        <div className="group">
          <h2 className="group-title">From the USDA catalog <span className="count">{catalogHits.length}</span></h2>
          <ul className="food-list">
            {catalogHits.map(({ item: c }) => (
              <li key={c.fdcId} className="food-row">
                <div className="food-main">
                  <span className="food-name">{catalogName(c)}<span className="tag">USDA</span></span>
                  <span className="muted small">Per 100 g: {c.n.kcal} kcal, {c.n.protein}g protein, {c.n.carbs}g carbs, {c.n.fat}g fat</span>
                </div>
                <Button size="sm" icon={<Plus size={14} />} onClick={() => addFromCatalog(c)} aria-label={`Add ${catalogName(c)} to my foods`}>Add</Button>
              </li>
            ))}
          </ul>
          <p className="muted small">Source: USDA FoodData Central (Foundation Foods and SR Legacy). Values per 100 g; blank nutrients are not reported by USDA.</p>
        </div>
      )}

      {menuItems.length > 0 && (
        <div className="group">
          <h2 className="group-title">{cat === 'restaurant' && chain !== 'all' && !q.trim() ? `${chainOf(chain)?.name} menu` : 'From restaurants'} <span className="count">{menuItems.length}</span></h2>
          <ul className="food-list">
            {menuItems.map((i) => (
              <li key={i.id} className="food-row">
                <div className="food-main">
                  <span className="food-name">{restaurantName(i)}<span className="tag">{chainOf(i.chain)?.name}</span></span>
                  <span className="muted small">{i.group} · 1 serving = {i.serving}: {i.n.kcal} kcal, {i.n.protein ?? '?'}g protein, {i.n.carbs ?? '?'}g carbs, {i.n.fat ?? '?'}g fat</span>
                </div>
                <Button size="sm" icon={<Plus size={14} />} onClick={() => addFromMenu(i)} aria-label={`Add ${restaurantName(i)} to my foods`}>Add</Button>
              </li>
            ))}
          </ul>
          <p className="muted small">Per serving. {RESTAURANT_CHAINS.filter((c) => menuItems.some((i) => i.chain === c.id)).map((c) => (c.usda ? `${c.name}: USDA lab analysis (SR Legacy, 2018), not current published values.` : `${c.name}: published US nutrition, retrieved ${c.retrieved}.`)).join(' ')} Values shown as ? were not published as a number.</p>
        </div>
      )}

      {reviewing && <StarterReview foods={pending} onApply={applyStarter} onClose={() => setReviewing(false)} />}
      {editing && <FoodEditor food={editing === 'new' ? undefined : editing} onSave={saveFood} onClose={() => setEditing(null)}
        onDelete={editing === 'new' ? undefined : () => remove(editing)} />}
    </section>
  );
}
