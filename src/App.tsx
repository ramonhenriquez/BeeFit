import { useEffect, useState } from 'react';
import { Apple, Dumbbell, LayoutGrid, LineChart as ChartIcon, Sun } from 'lucide-react';
import { useStore } from './store';
import { DashboardPage } from './pages/Dashboard';
import { FoodsPage } from './pages/Foods';
import { RecipesPage } from './pages/Recipes';
import { PlannerPage, type PlannerTab } from './pages/Planner';
import { ShoppingPage } from './pages/Shopping';
import { PantryPage } from './pages/Pantry';
import { SettingsPage } from './pages/Settings';
import { DiaryPage } from './pages/Diary';
import { TrainingPage } from './pages/Training';
import { ProgressPage } from './pages/Progress';
import { MorePage } from './pages/More';
import { Button } from './components/ui';
import { BeeMark } from './components/BeeMark';
import { applyBeeFitTheme, readBeeFitTheme } from './lib/appearance';

export type Page = 'dashboard' | 'diary' | 'training' | 'progress' | 'foods' | 'recipes' | 'planner' | 'shopping' | 'pantry' | 'settings' | 'more';

type Tab = { id: string; label: string; icon: typeof Sun; home: Page; pages: Page[]; sub?: { page: Page; label: string }[] };

/** Five fixed tabs; every page keeps its own hash route and belongs to exactly one tab. */
export const TABS: Tab[] = [
  { id: 'today', label: 'Today', icon: Sun, home: 'dashboard', pages: ['dashboard'] },
  { id: 'nutrition', label: 'Nutrition', icon: Apple, home: 'diary', pages: ['diary', 'planner', 'recipes', 'foods'],
    sub: [{ page: 'diary', label: 'Diary' }, { page: 'planner', label: 'Meal plan' }, { page: 'recipes', label: 'Recipes' }, { page: 'foods', label: 'Foods' }] },
  { id: 'train', label: 'Train', icon: Dumbbell, home: 'training', pages: ['training'] },
  { id: 'progress', label: 'Progress', icon: ChartIcon, home: 'progress', pages: ['progress'] },
  { id: 'more', label: 'More', icon: LayoutGrid, home: 'more', pages: ['more', 'shopping', 'pantry', 'settings'],
    sub: [{ page: 'shopping', label: 'Shopping list' }, { page: 'pantry', label: 'Pantry' }, { page: 'settings', label: 'Settings' }] },
];
const PAGES = TABS.flatMap((t) => t.pages);
export const tabOf = (p: Page) => TABS.find((t) => t.pages.includes(p))!;

const pageFromHash = (): Page => {
  const h = window.location.hash.replace('#/', '') as Page;
  return PAGES.includes(h) ? h : 'dashboard';
};

export function App() {
  const { data, toastMsg, toastUndo, persistence, retrySave } = useStore();
  const [page, setPage] = useState<Page>(pageFromHash);
  const [plannerTab, setPlannerTab] = useState<PlannerTab>('week');

  useEffect(() => {
    const onHash = () => setPage(pageFromHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => { applyBeeFitTheme(readBeeFitTheme()); }, []);

  useEffect(() => {
    const t = data.settings.theme;
    if (t === 'system') document.documentElement.removeAttribute('data-theme');
    else document.documentElement.setAttribute('data-theme', t);
  }, [data.settings.theme]);

  const go = (p: Page, tab?: PlannerTab) => {
    if (tab) setPlannerTab(tab);
    setPage(p);
    try { history.replaceState(null, '', `#/${p}`); } catch { /* sandboxed */ }
    window.scrollTo({ top: 0 });
  };

  const left = data.grocery.filter((g) => !g.checked).length;
  const tab = tabOf(page);

  // A failed load must be resolved explicitly before any ordinary editing.
  if (persistence.kind === 'recovery') {
    return <main className="main"><SettingsPage /></main>;
  }

  return (
    <div className="shell">
      <a href="#main" className="skip">Skip to content</a>
      <nav className="sidebar" aria-label="Main">
        <div className="brand"><span className="bee-brand-icon"><BeeMark size={34} /></span><span className="brand-name">BeeFit</span></div>
        <ul>
          {TABS.map(({ id, label, icon: Icon, home }) => (
            <li key={id}>
              <button type="button" className={`nav-item ${tab.id === id ? 'is-active' : ''}`} aria-current={tab.id === id ? 'page' : undefined} onClick={() => go(home)}>
                <Icon size={22} strokeWidth={1.75} aria-hidden />
                <span className="nav-label">{label}</span>
                {id === 'more' && left > 0 && <span className="badge" aria-label={`${left} to buy`}>{left}</span>}
              </button>
            </li>
          ))}
        </ul>
      </nav>
      <main id="main" className="main">
        {persistence.kind === 'error' && (
          <aside className="persistence-warning" role="alert">
            <strong>Changes are not saved</strong>
            <p>{persistence.message}</p>
            <div className="btn-row">
              <Button onClick={() => retrySave()}>Retry saving</Button>
              <Button onClick={() => go('settings')}>Open backup options</Button>
            </div>
          </aside>
        )}
        {tab.sub && page !== 'more' && (
          <nav className="subnav" aria-label={tab.label}>
            {tab.sub.map(({ page: p, label }) => (
              <button key={p} type="button" className={`subnav-item ${page === p ? 'is-active' : ''}`} aria-current={page === p ? 'page' : undefined} onClick={() => go(p)}>{label}</button>
            ))}
          </nav>
        )}
        {page === 'dashboard' && <DashboardPage go={go} />}
        {page === 'more' && <MorePage go={go} toBuy={left} />}
        {page === 'diary' && <DiaryPage />}
        {page === 'training' && <TrainingPage />}
        {page === 'progress' && <ProgressPage />}
        {page === 'foods' && <FoodsPage />}
        {page === 'recipes' && <RecipesPage />}
        {page === 'planner' && <PlannerPage tab={plannerTab} setTab={setPlannerTab} goShopping={() => go('shopping')} />}
        {page === 'shopping' && <ShoppingPage goPlanner={() => go('planner')} />}
        {page === 'pantry' && <PantryPage />}
        {page === 'settings' && <SettingsPage />}
      </main>
      <div className="toast" role="status" aria-live="polite">
        {toastMsg && <span key={toastMsg}>{toastMsg}{toastUndo && <button type="button" className="toast-undo" onClick={toastUndo}>Undo</button>}</span>}
      </div>
    </div>
  );
}
