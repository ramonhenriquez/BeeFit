import { useMemo, useState } from 'react';
import { Check } from 'lucide-react';
import { useStore } from '../store';
import { Button, Modal, NoResults, SearchInput, Stepper } from './ui';

export interface PickedMeal { recipeId: string; servings: number }

/**
 * Pick recipes with a serving count each. Replacing a meal picks exactly one;
 * adding (with `multiple`) lets several meals be chosen in one go, each keeping its own servings.
 */
export function RecipePicker({ title, confirmLabel, initialRecipeId, initialServings, multiple, onPick, onClose }: {
  title: string;
  confirmLabel: string;
  initialRecipeId?: string;
  initialServings?: number;
  multiple?: boolean;
  onPick: (meals: PickedMeal[]) => void;
  onClose: () => void;
}) {
  const { data, recipeById } = useStore();
  const [q, setQ] = useState('');
  // Selection order is kept, so meals are added in the order they were picked.
  const [picked, setPicked] = useState<PickedMeal[]>(() => (initialRecipeId
    ? [{ recipeId: initialRecipeId, servings: initialServings ?? recipeById.get(initialRecipeId)?.servings ?? 1 }] : []));

  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return data.recipes
      .filter((r) => !s || r.name.toLowerCase().includes(s) || r.description.toLowerCase().includes(s))
      .sort((a, b) => Number(!!b.favorite) - Number(!!a.favorite) || a.name.localeCompare(b.name));
  }, [data.recipes, q]);

  const toggle = (id: string) => setPicked((p) => {
    if (p.some((x) => x.recipeId === id)) return multiple ? p.filter((x) => x.recipeId !== id) : p;
    const meal = { recipeId: id, servings: (!multiple && p[0] && initialServings) || recipeById.get(id)?.servings || 1 };
    return multiple ? [...p, meal] : [meal];
  });
  const setServings = (id: string, servings: number) => setPicked((p) => p.map((x) => (x.recipeId === id ? { ...x, servings } : x)));
  // One meal: servings in the footer. Several: each selected row gets its own servings control.
  const single = picked.length === 1 ? picked[0] : undefined;
  const perRow = !!multiple && picked.length > 1;
  const label = multiple && picked.length > 1 ? `${confirmLabel.replace(/meal$/, 'meals')} (${picked.length})` : confirmLabel;

  return (
    <Modal title={title} onClose={onClose}
      footer={<>
        {single && (
          <div className="picker-servings">
            <span className="muted">Servings</span>
            <Stepper value={single.servings} onChange={(n) => setServings(single.recipeId, n)} label="Servings" />
          </div>
        )}
        {multiple && !single && <span className="muted small picker-count">{picked.length ? `${picked.length} selected` : 'Select one or more'}</span>}
        <Button variant="primary" disabled={!picked.length} onClick={() => onPick(picked)}>{label}</Button>
      </>}>
      <SearchInput value={q} onChange={setQ} placeholder="Search recipes" />
      <ul className="picker-list" role="listbox" aria-label="Recipes" aria-multiselectable={multiple || undefined}>
        {list.map((r) => {
          const p = picked.find((x) => x.recipeId === r.id);
          return (
            <li key={r.id} className={perRow && p ? 'picker-row has-servings' : 'picker-row'}>
              <button type="button" role="option" aria-selected={!!p}
                className={`picker-item ${p ? 'is-selected' : ''}`} onClick={() => toggle(r.id)}>
                <span className="picker-emoji" aria-hidden>{r.emoji}</span>
                <span className="picker-text">
                  <strong>{r.favorite && <span className="fav-mark" aria-label="Favorite">★ </span>}{r.name}</strong>
                  <span className="muted small">Serves {r.servings}{r.prepMinutes ? `, ${r.prepMinutes} min` : ''}</span>
                </span>
                {p && <Check size={18} aria-hidden />}
              </button>
              {perRow && p && <Stepper value={p.servings} onChange={(n) => setServings(r.id, n)} label={`Servings of ${r.name}`} />}
            </li>
          );
        })}
        {!list.length && <li>{q.trim() ? <NoResults query={q} what="recipes" onClear={() => setQ('')} /> : <p className="muted pad">No recipes yet.</p>}</li>}
      </ul>
    </Modal>
  );
}
