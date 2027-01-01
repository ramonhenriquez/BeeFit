import { ChevronRight, Settings, ShoppingBasket, Warehouse } from 'lucide-react';
import type { Page } from '../App';

const ITEMS: { page: Page; label: string; desc: string; icon: typeof Settings }[] = [
  { page: 'shopping', label: 'Shopping list', desc: 'Groceries from your meal plan, with costs and budget', icon: ShoppingBasket },
  { page: 'pantry', label: 'Pantry', desc: 'What you already have at home', icon: Warehouse },
  { page: 'settings', label: 'Settings & backup', desc: 'Appearance, export and import', icon: Settings },
];

export function MorePage({ go, toBuy }: { go: (p: Page) => void; toBuy: number }) {
  return (
    <section className="page narrow">
      <header className="page-head"><div><p className="eyebrow">BeeFit</p><h1>More</h1></div></header>
      <ul className="menu-list">
        {ITEMS.map(({ page, label, desc, icon: Icon }) => (
          <li key={page}>
            <button type="button" className="menu-item" onClick={() => go(page)}>
              <span className="menu-icon" aria-hidden><Icon size={20} strokeWidth={1.75} /></span>
              <span className="menu-text"><strong>{label}</strong><span className="muted small">{desc}</span></span>
              {page === 'shopping' && toBuy > 0 && <span className="badge" aria-label={`${toBuy} to buy`}>{toBuy}</span>}
              <ChevronRight size={18} aria-hidden className="menu-chevron" />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
