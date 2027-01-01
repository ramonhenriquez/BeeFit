import { useMemo, useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useStore } from '../store';
import type { Category, Food, MaybeMacros, Nutrition, Unit } from '../types';
import { CATEGORIES, CATEGORY_LABELS, NUTRIENTS, NUTRIENT_LABELS, NUTRIENT_UNITS } from '../types';
import { dimensionOf } from '../lib/units';
import { formatMoney } from '../lib/budget';
import { formatQuantity } from '../lib/units';
import { uid } from '../lib/id';
import { Button, CategorySelect, Chips, EmptyState, Field, IconButton, Modal, NumberInput, SearchInput, UnitSelect, useConfirm } from '../components/ui';

export function FoodEditor({ food, onSave, onClose }: { food?: Food; onSave: (f: Food) => void; onClose: () => void }) {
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
    }
    const next: Food = { ...food, id: food?.id ?? `f-${uid()}`, name: n, category, defaultQuantity: qty, defaultUnit: unit, notes: notes.trim() || undefined, custom: food ? food.custom : true };
    if (nutrition) next.nutrition = nutrition; else delete next.nutrition;
    if (priced) next.price = { amount: pAmount, per: pPer, unit: pUnit }; else delete next.price;
    onSave(next);
  };

  return (
    <Modal title={food ? `Edit ${food.name}` : 'Add a food'} onClose={onClose}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" onClick={save}>{food ? 'Save changes' : 'Add food'}</Button></>}>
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
          </div>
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

export function FoodsPage() {
  const { data, update, toast } = useStore();
  const confirm = useConfirm();
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<Category | 'all'>('all');
  const [editing, setEditing] = useState<Food | 'new' | null>(null);

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    return data.foods
      .filter((f) => (cat === 'all' || f.category === cat) && (!s || f.name.toLowerCase().includes(s) || f.notes?.toLowerCase().includes(s)))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [data.foods, q, cat]);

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
    if (!(await confirm({ title: `Delete ${f.name}?`, message: 'It will also be removed from your pantry.', confirmLabel: 'Delete', danger: true }))) return;
    update((d) => ({ ...d, foods: d.foods.filter((x) => x.id !== f.id), pantry: d.pantry.filter((p) => p.foodId !== f.id) }));
    toast(`Deleted ${f.name}.`);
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

      <div className="toolbar">
        <SearchInput value={q} onChange={setQ} placeholder="Search foods" />
        <Chips label="Filter by category" value={cat} onChange={setCat}
          options={[{ value: 'all', label: 'All' }, ...CATEGORIES.map((c) => ({ value: c, label: CATEGORY_LABELS[c].split(',')[0] }))]} />
      </div>

      {grouped.length === 0 ? (
        <EmptyState title="No foods match" action={<Button onClick={() => { setQ(''); setCat('all'); }}>Clear filters</Button>}>
          Try a different search, or add it as a new food.
        </EmptyState>
      ) : grouped.map(({ c, items }) => (
        <div key={c} className="group">
          <h2 className="group-title">{CATEGORY_LABELS[c]} <span className="count">{items.length}</span></h2>
          <ul className="food-list">
            {items.map((f) => (
              <li key={f.id} className="food-row">
                <div className="food-main">
                  <span className="food-name">{f.name}{f.custom && <span className="tag">Yours</span>}</span>
                  <span className="muted small">Usually {formatQuantity(f.defaultQuantity, f.defaultUnit)}{f.notes ? `. ${f.notes}` : ''}</span>
                  <span className="muted small">{f.nutrition
                    ? `Per ${formatQuantity(f.nutrition.per, f.nutrition.unit)}: ${NUTRIENTS.map((k) => `${f.nutrition![k] ?? '?'}${k === 'kcal' ? ' kcal' : `g ${k}`}`).join(', ')}`
                    : 'No nutrition data'}</span>
                  <span className="muted small">{f.price ? `${formatMoney(f.price.amount, data.settings.currency)} per ${formatQuantity(f.price.per, f.price.unit)}` : 'No price'}</span>
                </div>
                <IconButton label={`Edit ${f.name}`} onClick={() => setEditing(f)}><Pencil size={16} /></IconButton>
                <IconButton label={`Delete ${f.name}`} onClick={() => remove(f)}><Trash2 size={16} /></IconButton>
              </li>
            ))}
          </ul>
        </div>
      ))}

      {editing && <FoodEditor food={editing === 'new' ? undefined : editing} onSave={saveFood} onClose={() => setEditing(null)} />}
    </section>
  );
}
