import { CalendarDays, Dumbbell, NotebookPen, Play, Scale } from 'lucide-react';
import { useStore } from '../store';
import { NUTRIENT_LABELS, NUTRIENT_UNITS, SLOTS, SLOT_LABELS } from '../types';
import { Button } from '../components/ui';
import { todayKey, type PlannerTab } from './Planner';
import type { Page } from '../App';
import { dayTotals, isoDate } from '../lib/nutrition';
import { completedSets, formatWeight, volumeKg } from '../lib/workouts';
import { bodySummary } from '../lib/progress';

const MACROS = ['protein', 'carbs', 'fat'] as const;

/** Daily overview built only from stored data: nothing here writes. */
export function DashboardPage({ go }: { go: (p: Page, tab?: PlannerTab) => void }) {
  const { data, recipeById } = useStore();
  const date = isoDate();
  const unit = data.settings.weightUnit;

  const entries = data.log.filter((e) => e.date === date);
  const totals = dayTotals(entries);
  const kcal = totals.kcal; const kcalGoal = data.goals.kcal;
  const kcalPct = kcalGoal > 0 ? Math.min(100, (kcal.total / kcalGoal) * 100) : 0;
  const kcalLeft = Math.round(kcalGoal - kcal.total);

  const planned = SLOTS.flatMap((s) => data.week[todayKey()][s].map((m) => ({ slot: s, m, r: recipeById.get(m.recipeId) }))).filter((x) => x.r);
  const loggedSlots = new Set(entries.map((e) => e.slot));

  const active = data.activeWorkout;
  const activeDone = active ? active.exercises.reduce((n, x) => n + x.sets.filter((s) => s.done).length, 0) : 0;
  const activeTotal = active ? active.exercises.reduce((n, x) => n + x.sets.length, 0) : 0;
  const todaysWorkouts = data.workouts.filter((w) => w.date === date);
  const lastWorkout = [...data.workouts].sort((a, b) => b.date.localeCompare(a.date))[0];

  const body = bodySummary(data.body);
  const weighedToday = data.body.some((b) => b.date === date);
  const toBuy = data.grocery.filter((g) => !g.checked).length;

  const checklist = [
    { label: 'Log a meal', done: entries.length > 0 },
    { label: 'Train', done: todaysWorkouts.length > 0 },
    { label: 'Weigh in', done: weighedToday },
  ];
  const doneCount = checklist.filter((c) => c.done).length;

  return (
    <section className="page today">
      <header className="today-head">
        <p className="eyebrow">{new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</p>
        <h1>Today</h1>
      </header>

      <article className="panel today-card" aria-label="Today's nutrition">
        <header className="panel-head"><h2>Nutrition</h2><button type="button" className="link" onClick={() => go('diary')}>Food diary</button></header>
        <div className="kcal-row">
          <div className="kcal-figure">
            <span className="kcal-value" data-testid="today-kcal">{kcal.partial && kcal.total > 0 ? '≥ ' : ''}{Math.round(kcal.total)}</span>
            <span className="muted">/ {kcalGoal} kcal</span>
          </div>
          <span className="muted small">{kcalLeft >= 0 ? `${kcalLeft} kcal left` : `${-kcalLeft} kcal over`}</span>
        </div>
        <div className="progress progress-lg" aria-hidden><span style={{ width: `${kcalPct}%` }} /></div>
        <ul className="macro-row">
          {MACROS.map((k) => {
            const t = totals[k]; const goal = data.goals[k];
            return (
              <li key={k} data-nutrient={k}>
                <span className="muted small">{NUTRIENT_LABELS[k]}</span>
                <strong>{t.partial && t.total > 0 ? '≥ ' : ''}{Math.round(t.total)}<span className="muted small"> / {goal} {NUTRIENT_UNITS[k]}</span></strong>
                <div className="progress" aria-hidden><span style={{ width: `${goal > 0 ? Math.min(100, (t.total / goal) * 100) : 0}%` }} /></div>
              </li>
            );
          })}
        </ul>
        {entries.length === 0 && <p className="muted small">Nothing logged yet today.</p>}
        {entries.some((e) => Object.values(e.nutrition).includes(null)) && <p className="muted small">Some entries have no nutrition data, so totals are a minimum.</p>}
        <div className="btn-row"><Button variant="primary" icon={<NotebookPen size={18} />} onClick={() => go('diary')}>Log food</Button></div>
      </article>

      <div className="today-grid">
        <article className="panel today-card" aria-label="Today's training">
          <header className="panel-head"><h2>Training</h2><button type="button" className="link" onClick={() => go('training')}>Train</button></header>
          {active ? (
            <>
              <p className="big-line">{active.name}</p>
              <p className="muted">In progress · {activeDone} of {activeTotal} sets done</p>
              <div className="btn-row"><Button variant="primary" icon={<Play size={18} />} onClick={() => go('training')}>Resume workout</Button></div>
            </>
          ) : todaysWorkouts.length ? (
            <>
              <p className="big-line">{todaysWorkouts.map((w) => w.name).join(', ')}</p>
              <p className="muted">
                Done today · {todaysWorkouts.reduce((n, w) => n + completedSets(w), 0)} sets
                {(() => { const v = todaysWorkouts.reduce((n, w) => n + volumeKg(w), 0); return v > 0 ? ` · ${formatWeight(v, unit)} volume` : ''; })()}
              </p>
            </>
          ) : (
            <>
              <p className="big-line">No workout yet</p>
              <p className="muted">{lastWorkout ? `Last: ${lastWorkout.name} on ${new Date(`${lastWorkout.date}T00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}` : `${data.routines.length} routine${data.routines.length === 1 ? '' : 's'} saved`}</p>
              <div className="btn-row"><Button icon={<Dumbbell size={18} />} onClick={() => go('training')}>Start workout</Button></div>
            </>
          )}
        </article>

        <article className="panel today-card" aria-label="Daily progress">
          <header className="panel-head"><h2>Progress</h2><button type="button" className="link" onClick={() => go('progress')}>Details</button></header>
          <p className="big-line">{doneCount} of {checklist.length} done</p>
          <ul className="today-checklist">
            {checklist.map((c) => <li key={c.label} className={c.done ? 'is-done' : ''}><span className="check-dot" aria-hidden />{c.label}<span className="sr-only">{c.done ? ' (done)' : ' (not yet)'}</span></li>)}
          </ul>
          <p className="muted small"><Scale size={14} aria-hidden /> {body ? `Body weight ${formatWeight(body.latest.weight, unit)}` : 'No body weight recorded'}</p>
        </article>
      </div>

      <article className="panel today-card" aria-label="Today's meals">
        <header className="panel-head"><h2>Meals today</h2><button type="button" className="link" onClick={() => go('planner', 'week')}>Meal plan</button></header>
        {planned.length ? (
          <ul className="today-meals">
            {planned.map(({ slot, m, r }, i) => (
              <li key={i}>
                <span className="today-meal-emoji" aria-hidden>{r!.emoji}</span>
                <span className="food-main"><strong>{r!.name}</strong><span className="muted small">{SLOT_LABELS[slot]} · {m.servings} serving{m.servings === 1 ? '' : 's'}</span></span>
                {loggedSlots.has(slot) && <span className="tag">Logged</span>}
              </li>
            ))}
          </ul>
        ) : (
          <>
            <p className="muted">No meals planned for today.</p>
            <div className="btn-row"><Button icon={<CalendarDays size={18} />} onClick={() => go('planner', 'week')}>Plan the week</Button></div>
          </>
        )}
        {toBuy > 0 && <p className="muted small"><button type="button" className="link" onClick={() => go('shopping')}>{toBuy} item{toBuy === 1 ? '' : 's'} on the shopping list</button></p>}
      </article>
    </section>
  );
}
