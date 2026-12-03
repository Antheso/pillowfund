import {
  ArrowLeftRight,
  ChartColumn,
  House,
  PiggyBank,
  Settings,
  Tags,
  Wallet,
  type LucideIcon,
} from 'lucide-react';

export interface NavItem {
  path: string;
  /** Key under `nav` in the messages. */
  label: 'home' | 'transactions' | 'budgets' | 'categories' | 'accounts' | 'insights' | 'settings';
  icon: LucideIcon;
  /** A bottom tab on phones; the rest live behind "More". */
  tab: boolean;
}

/** The seven screens, in sidebar order. */
export const navItems: readonly NavItem[] = [
  { path: '/', label: 'home', icon: House, tab: true },
  { path: '/transactions', label: 'transactions', icon: ArrowLeftRight, tab: true },
  { path: '/budgets', label: 'budgets', icon: PiggyBank, tab: true },
  { path: '/categories', label: 'categories', icon: Tags, tab: false },
  { path: '/accounts', label: 'accounts', icon: Wallet, tab: true },
  { path: '/insights', label: 'insights', icon: ChartColumn, tab: false },
  { path: '/settings', label: 'settings', icon: Settings, tab: false },
];
