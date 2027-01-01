import { useMemo, useState } from 'react';
import { BookPlus, Clock, Copy, ListPlus, Pencil, Plus, Scale, Star, Trash2, Users, X } from 'lucide-react';
import { useStore } from '../store';
import type { Food, LoggedNutrition, Recipe, RecipeIngredient, RecipeTag } from '../types';
import { RECIPE_TAGS, RECIPE_TAG_LABELS } from '../types';
import { formatQuantity } from '../lib/units';
import { uid } from '../lib/id';
import { foodNutrition, recipeNutrition } from '../lib/nutrition';
import { addLibraryRecipes, recipesToOffer, recipeTags, withRemovedStarter } from '../lib/starter';
import { Button, Chips, EmptyState, Field, FoodSelect, IconButton, Modal, NoResults, NumberInput, SearchInput, Stepper, UnitSelect, useConfirm } from '../components/ui';
import { FoodEditor } from './Foods';

/** A recipe counts as high protein at 25 g or more per serving (known values only). */
export const HIGH_PROTEIN_G = 25;
type Filter = 'all' | 'fav' | 'protein' | RecipeTag;

const num = (v: number | null, inc: boolean, unit = '') => (v === null ? '—' : `${inc ? '≥ ' : ''}${Math.round(v)}${unit}`);
/** "420 kcal · 32 g protein", with ≥ when some ingredients have no data and — when nothing is known. */
export function perServingLine(n: LoggedNutrition) {
  if (n.kcal === null && n.protein === null) return 'Nutrition unknown';
  return `${num(n.kcal, n.incomplete)} kcal · ${num(n.protein, n.incomplete, ' g')} protein`;
}

/** Multiply every ingredient by `factor`, keeping units. */
export function scaleRecipe(r: Recipe, servings: number): Recipe {
  const f = servings / r.servings;
  return { ...r, servings, ingredients: r.ingredients.map((i) => ({ ...i, quantity: Math.round(i.quantity * f * 1000) / 1000 })) };
}

const EMOJIS = ['🍽️', '🍗', '🍝', '🐟', '🌯', '🍳', '🥣', '🥢', '🍲', '🥗', '🍕', '🍔', '🌮', '🥪', '🍛', '🍜', '🥘', '🍓', '🥕', '🧆'];

function RecipeEditor({ recipe, onSave, onClose }: { recipe?: Recipe; onSave: (r: Recipe) => void; onClose: () => void }) {
  const { data, update } = useStore();
  const [name, setName] = useState(recipe?.name ?? '');
  const [emoji, setEmoji] = useState(recipe?.emoji ?? '🍽️');
  const [description, setDescription] = useState(recipe?.description ?? '');
  const [servings, setServings] = useState(recipe?.servings ?? 2);
  const [prep, setPrep] = useState<number>(recipe?.prepMinutes ?? NaN);
  const [instructions, setInstructions] = useState(recipe?.instructions ?? '');
  const [tags, setTags] = useState<RecipeTag[]>(recipe ? recipeTags(recipe) : []);
  const [ings, setIngs] = useState<RecipeIngredient[]>(recipe?.ingredients.map((i) => ({ ...i })) ?? []);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [newFoodFor, setNewFoodFor] = useState<number | null>(null);

  const setIng = (idx: number, patch: Partial<RecipeIngredient>) => setIngs((l) => l.map((x, i) => (i === idx ? { ...x, ...patch } : x)));
  const pickFood = (idx: number, foodId: string, f: Food | undefined) => {
    setIng(idx, f ? { foodId, quantity: f.defaultQuantity, unit: f.defaultUnit } : { foodId });
  };

  const save = () => {
    const e: Record<string, string> = {};
    if (!name.trim()) e.name = 'Give the recipe a name.';
    if (!(servings >= 1)) e.servings = 'Servings must be at least 1.';
    if (!Number.isNaN(prep) && prep < 0) e.prep = 'Prep time can’t be negative.';
    if (!ings.length) e.ings = 'Add at least one ingredient.';
    ings.forEach((i, idx) => {
      if (!i.foodId) e[`ing${idx}`] = 'Choose a food.';
      else if (!(i.quantity > 0)) e[`ing${idx}`] = 'Enter an amount above 0.';
    });
    setErrors(e);
    if (Object.keys(e).length) return;
    onSave({
      id: recipe?.id ?? `r-${uid()}`, name: name.trim(), emoji, description: description.trim(),
      servings: Math.round(servings), ingredients: ings, instructions: instructions.trim() || undefined,
      prepMinutes: Number.isNaN(prep) ? undefined : Math.round(prep), custom: recipe ? recipe.custom : true,
      ...(recipe?.favorite ? { favorite: true } : {}),
      ...(tags.length ? { tags: RECIPE_TAGS.filter((t) => tags.includes(t)) } : {}),
    });
  };

  const addFood = (f: Food) => {
    update((d) => ({ ...d, foods: [...d.foods, f] }));
    if (newFoodFor !== null) setIng(newFoodFor, { foodId: f.id, quantity: f.defaultQuantity, unit: f.defaultUnit });
    setNewFoodFor(null);
  };

  return (
    <Modal wide title={recipe ? `Edit ${recipe.name}` : 'New recipe'} onClose={onClose}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" onClick={save}>{recipe ? 'Save recipe' : 'Create recipe'}</Button></>}>
      <div className="form-grid">
        <div className="row-name">
          <Field label="Icon">
            <select value={emoji} onChange={(e) => setEmoji(e.target.value)} className="emoji-select">
              {EMOJIS.map((x) => <option key={x} value={x}>{x}</option>)}
            </select>
          </Field>
          <Field label="Name" error={errors.name}><input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Shakshuka" /></Field>
        </div>
        <Field label="Description"><input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="One line about the dish" /></Field>
        <div className="row-2">
          <Field label="Serves" error={errors.servings}><NumberInput value={servings} min={1} step={1} onChange={setServings} /></Field>
          <Field label="Prep time (minutes)" error={errors.prep} hint="Optional"><NumberInput value={prep} min={0} step={1} onChange={setPrep} /></Field>
        </div>

        <fieldset className="ing-editor">
          <legend>Ingredients for {servings >= 1 ? Math.round(servings) : '…'} serving{servings === 1 ? '' : 's'}</legend>
          {ings.map((i, idx) => (
            <div key={idx} className="ing-row-wrap">
              <div className="ing-row">
                <FoodSelect foods={data.foods} value={i.foodId} onChange={(id, f) => pickFood(idx, id, f)} aria-label={`Ingredient ${idx + 1}`} className="ing-food" />
                <NumberInput value={i.quantity} onChange={(n) => setIng(idx, { quantity: n })} aria-label={`Amount for ingredient ${idx + 1}`} className="ing-qty" />
                <UnitSelect value={i.unit} onChange={(u) => u && setIng(idx, { unit: u })} aria-label={`Unit for ingredient ${idx + 1}`} className="ing-unit" />
                <IconButton label={`Remove ingredient ${idx + 1}`} onClick={() => setIngs((l) => l.filter((_, j) => j !== idx))}><X size={16} /></IconButton>
              </div>
              {errors[`ing${idx}`] && <span className="field-error" role="alert">{errors[`ing${idx}`]}</span>}
            </div>
          ))}
          {errors.ings && <span className="field-error" role="alert">{errors.ings}</span>}
          <div className="ing-actions">
            <Button size="sm" icon={<Plus size={16} />} onClick={() => setIngs((l) => [...l, { foodId: '', quantity: 1, unit: 'piece' }])}>Add ingredient</Button>
            <Button size="sm" variant="ghost" onClick={() => { setIngs((l) => [...l, { foodId: '', quantity: 1, unit: 'piece' }]); setNewFoodFor(ings.length); }}>Food not listed? Create it</Button>
          </div>
        </fieldset>

        <fieldset className="tag-editor">
          <legend>Categories</legend>
          {RECIPE_TAGS.map((t) => (
            <label key={t} className="check">
              <input type="checkbox" checked={tags.includes(t)} onChange={(e) => setTags((l) => (e.target.checked ? [...l, t] : l.filter((x) => x !== t)))} />
              {RECIPE_TAG_LABELS[t]}
            </label>
          ))}
        </fieldset>

        <Field label="Instructions" hint="Optional. One step per line."><textarea rows={5} value={instructions} onChange={(e) => setInstructions(e.target.value)} /></Field>
      </div>
      {newFoodFor !== null && <FoodEditor onSave={addFood} onClose={() => setNewFoodFor(null)} />}
    </Modal>
  );
}

function RecipeDetail({ recipe, onClose, onEdit, onQuickAdd, onScale }: {
  recipe: Recipe; onClose: () => void; onEdit: () => void; onQuickAdd: (servings: number) => void; onScale: (servings: number) => void;
}) {
  const { foodById } = useStore();
  const [servings, setServings] = useState(recipe.servings);
  const factor = servings / recipe.servings;
  const per = recipeNutrition(recipe, 1, foodById);
  const unknown = recipe.ingredients.filter((i) => foodNutrition(foodById.get(i.foodId), i.quantity, i.unit).kcal === null);
  const steps = recipe.instructions?.split('\n').map((s) => s.trim()).filter(Boolean) ?? [];
  return (
    <Modal wide title={recipe.name} onClose={onClose}
      footer={<>
        <Button icon={<Pencil size={16} />} onClick={onEdit}>Edit</Button>
        {servings !== recipe.servings && <Button icon={<Scale size={16} />} onClick={() => onScale(servings)}>Save as {servings} servings</Button>}
        <Button variant="primary" icon={<ListPlus size={16} />} onClick={() => onQuickAdd(servings)}>Add {servings} to quick selection</Button>
      </>}>
      <div className="detail">
        <div className="detail-hero" aria-hidden>{recipe.emoji}</div>
        {recipe.description && <p className="lede">{recipe.description}</p>}
        <p className="meta"><Users size={16} aria-hidden /> Serves {recipe.servings}{recipe.prepMinutes ? <><Clock size={16} aria-hidden /> {recipe.prepMinutes} min</> : null}</p>
        <p className="meta" data-testid="recipe-nutrition">Per serving: {perServingLine(per)}{per.carbs !== null ? ` · ${num(per.carbs, per.incomplete, ' g')} carbs · ${num(per.fat, per.incomplete, ' g')} fat` : ''}</p>
        {unknown.length > 0 && (
          <p className="muted small">Not counted (no nutrition data or no verified weight for the unit): {unknown.map((i) => foodById.get(i.foodId)?.name ?? 'Unknown food').join(', ')}.</p>
        )}
        <div className="scale-row">
          <h3>Ingredients</h3>
          <div className="picker-servings"><span className="muted">Servings</span><Stepper value={servings} onChange={setServings} label="Recipe servings" /></div>
        </div>
        <ul className="detail-ings">
          {recipe.ingredients.map((i, idx) => (
            <li key={idx}><span>{foodById.get(i.foodId)?.name ?? 'Unknown food'}</span><span className="qty">{formatQuantity(Math.round(i.quantity * factor * 100) / 100, i.unit)}</span></li>
          ))}
        </ul>
        {steps.length > 0 && <><h3>Method</h3><ol className="steps">{steps.map((s, i) => <li key={i}>{s}</li>)}</ol></>}
      </div>
    </Modal>
  );
}

export function RecipesPage() {
  const { data, update, act, toast, foodById } = useStore();
  const confirm = useConfirm();
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [editing, setEditing] = useState<Recipe | 'new' | null>(null);
  const [viewingId, setViewingId] = useState<string | null>(null);
  const viewing = viewingId ? data.recipes.find((r) => r.id === viewingId) ?? null : null;

  const nutrition = useMemo(() => new Map(data.recipes.map((r) => [r.id, recipeNutrition(r, 1, foodById)])), [data.recipes, foodById]);
  const offer = useMemo(() => recipesToOffer(data), [data]);
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return data.recipes.filter((r) => {
      if (filter === 'fav' && !r.favorite) return false;
      if (filter === 'protein' && !((nutrition.get(r.id)?.protein ?? 0) >= HIGH_PROTEIN_G)) return false;
      if (filter !== 'all' && filter !== 'fav' && filter !== 'protein' && !recipeTags(r).includes(filter)) return false;
      return !s || r.name.toLowerCase().includes(s) || r.description.toLowerCase().includes(s);
    }).sort((a, b) => Number(!!b.favorite) - Number(!!a.favorite) || a.name.localeCompare(b.name));
  }, [data.recipes, q, filter, nutrition]);

  const toggleFavorite = (r: Recipe) => update((d) => ({ ...d, recipes: d.recipes.map((x) => (x.id === r.id ? { ...x, favorite: !x.favorite || undefined } : x)) }));
  const addOffered = () => act((d) => addLibraryRecipes(d, recipesToOffer(d)), `Added ${offer.length} recipe${offer.length === 1 ? '' : 's'}.`);
  const scale = (r: Recipe, servings: number) => act((d) => ({ ...d, recipes: d.recipes.map((x) => (x.id === r.id ? scaleRecipe(x, servings) : x)) }), `${r.name} now serves ${servings}.`);

  const save = (r: Recipe) => {
    update((d) => ({ ...d, recipes: d.recipes.some((x) => x.id === r.id) ? d.recipes.map((x) => (x.id === r.id ? r : x)) : [...d.recipes, r] }));
    toast(editing === 'new' ? `Created ${r.name}.` : `Saved ${r.name}.`);
    setEditing(null);

  };

  const duplicate = (r: Recipe) => {
    const copy: Recipe = { ...r, id: `r-${uid()}`, name: `${r.name} (copy)`, custom: true, favorite: undefined, tags: recipeTags(r).length ? [...recipeTags(r)] : undefined, ingredients: r.ingredients.map((i) => ({ ...i })) };
    update((d) => ({ ...d, recipes: [...d.recipes, copy] }));
    toast(`Duplicated as “${copy.name}”.`);
  };

  const remove = async (r: Recipe) => {
    if (!(await confirm({ title: `Delete ${r.name}?`, message: 'It will also be removed from your meal plan and quick selection.', confirmLabel: 'Delete', danger: true }))) return;
    act((d) => {
      const week = structuredClone(d.week);
      for (const day of Object.values(week)) for (const k of Object.keys(day) as (keyof typeof day)[]) day[k] = day[k].filter((m) => m.recipeId !== r.id);
      return withRemovedStarter({ ...d, recipes: d.recipes.filter((x) => x.id !== r.id), quick: d.quick.filter((m) => m.recipeId !== r.id), week }, r.id);
    }, `Deleted ${r.name}.`);
    setViewingId(null);
  };

  const quickAdd = (r: Recipe, servings = r.servings) => {
    update((d) => {
      const existing = d.quick.find((m) => m.recipeId === r.id);
      return {
        ...d,
        quick: existing ? d.quick.map((m) => (m === existing ? { ...m, servings: m.servings + servings } : m)) : [...d.quick, { id: uid(), recipeId: r.id, servings }],
      };
    });
    toast(`Added ${r.name} to your quick selection.`);
  };

  return (
    <section className="page">
      <header className="page-head">
        <div>
          <h1>Recipes</h1>
          <p className="muted">Meals you can plan. Each one knows exactly what it needs.</p>
        </div>
        <Button variant="primary" icon={<Plus size={18} />} onClick={() => setEditing('new')}>New recipe</Button>
      </header>
      {offer.length > 0 && (
        <div className="notice" role="note">
          <BookPlus size={20} aria-hidden />
          <div className="notice-body">
            <strong>{offer.length} new recipe{offer.length === 1 ? '' : 's'} in the built-in library</strong>
            <p className="small">Breakfasts, meal-prep dinners, sides and snacks with nutrition calculated from USDA ingredients. Your own recipes stay as they are, and recipes you deleted are not brought back.</p>
          </div>
          <Button size="sm" variant="primary" onClick={addOffered}>Add recipes</Button>
        </div>
      )}
      <div className="toolbar"><SearchInput value={q} onChange={setQ} placeholder="Search recipes" /></div>
      <Chips label="Filter recipes" value={filter} onChange={setFilter}
        options={[{ value: 'all', label: 'All' }, { value: 'fav', label: '★ Favorites' }, ...RECIPE_TAGS.map((t) => ({ value: t, label: RECIPE_TAG_LABELS[t] })), { value: 'protein', label: 'High protein' }]} />

      {list.length === 0 ? (
        q.trim() ? <NoResults query={q} what="recipes" onClear={() => setQ('')}>Try another word, or create it as a new recipe.</NoResults>
          : filter !== 'all' ? (
            <EmptyState title={filter === 'fav' ? 'No favorite recipes yet' : 'No recipes in this category'} action={<Button onClick={() => setFilter('all')}>Show all recipes</Button>}>
              {filter === 'fav' ? 'Tap the star on any recipe to keep it here.' : 'Edit a recipe to add it to this category.'}
            </EmptyState>
          ) : (
            <EmptyState title="No recipes yet" action={<Button variant="primary" onClick={() => setEditing('new')}>Create a recipe</Button>}>Create your first recipe to start planning.</EmptyState>
          )
      ) : (
        <ul className="recipe-grid">
          {list.map((r) => (
            <li key={r.id} className="recipe-card">
              <button type="button" className="recipe-open" onClick={() => setViewingId(r.id)} aria-label={`View ${r.name}`}>
                <span className="recipe-emoji" aria-hidden>{r.emoji}</span>
                <span className="recipe-name">{r.name}</span>
                <span className="recipe-desc">{r.description}</span>
                <span className="recipe-meta">
                  <span><Users size={14} aria-hidden /> {r.servings}</span>
                  {r.prepMinutes ? <span><Clock size={14} aria-hidden /> {r.prepMinutes} min</span> : null}
                  <span>{r.ingredients.length} ingredients</span>
                </span>
                <span className="recipe-kcal">{perServingLine(nutrition.get(r.id)!)}{nutrition.get(r.id)!.kcal === null && nutrition.get(r.id)!.protein === null ? '' : ' per serving'}</span>
              </button>
              <div className="recipe-actions">
                <Button size="sm" variant="ghost" icon={<ListPlus size={16} />} onClick={() => quickAdd(r)}>Quick add</Button>
                <span className="spacer" />
                <IconButton label={r.favorite ? `Remove ${r.name} from favorites` : `Add ${r.name} to favorites`} aria-pressed={!!r.favorite} onClick={() => toggleFavorite(r)} className="fav-btn">
                  <Star size={18} fill={r.favorite ? 'currentColor' : 'none'} />
                </IconButton>
                <IconButton label={`Edit ${r.name}`} onClick={() => setEditing(r)}><Pencil size={16} /></IconButton>
                <IconButton label={`Duplicate ${r.name}`} onClick={() => duplicate(r)}><Copy size={16} /></IconButton>
                <IconButton label={`Delete ${r.name}`} onClick={() => remove(r)}><Trash2 size={16} /></IconButton>
              </div>
            </li>
          ))}
        </ul>
      )}

      {viewing && !editing && <RecipeDetail key={`${viewing.id}:${viewing.servings}`} recipe={viewing} onClose={() => setViewingId(null)} onEdit={() => setEditing(viewing)}
        onQuickAdd={(n) => quickAdd(viewing, n)} onScale={(n) => scale(viewing, n)} />}
      {editing && <RecipeEditor recipe={editing === 'new' ? undefined : editing} onSave={save} onClose={() => setEditing(null)} />}
    </section>
  );
}
