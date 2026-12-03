import type { ComponentType } from 'react';
import { Navigate, type RouteObject } from 'react-router';
import { AppLayout } from '@/components/layout/AppLayout';
import { HomeScreen } from '@/screens/home/HomeScreen';
import { PlaceholderScreen } from '@/screens/PlaceholderScreen';

/**
 * A screen in its own bundle, downloaded the first time it's opened (Vite splits at each
 * dynamic `import()`). Home stays in the main bundle: it's where the app opens.
 */
function lazyScreen(load: () => Promise<ComponentType>): Pick<RouteObject, 'lazy'> {
  return { lazy: async () => ({ Component: await load() }) };
}

/** The seven sidebar screens. Exported on their own so tests can mount them in a memory router. */
export const routes: RouteObject[] = [
  {
    element: <AppLayout />,
    // Shown while a lazy screen opened by URL loads its bundle: a moment, so a blank frame.
    hydrateFallbackElement: <></>,
    children: [
      { index: true, element: <HomeScreen /> },
      {
        path: 'transactions',
        ...lazyScreen(() =>
          import('@/screens/transactions/TransactionsScreen').then((m) => m.TransactionsScreen),
        ),
      },
      { path: 'budgets', element: <PlaceholderScreen label="budgets" /> },
      { path: 'categories', element: <PlaceholderScreen label="categories" /> },
      {
        path: 'accounts',
        ...lazyScreen(() => import('@/screens/AccountsScreen').then((m) => m.AccountsScreen)),
      },
      { path: 'insights', element: <PlaceholderScreen label="insights" /> },
      {
        path: 'settings',
        ...lazyScreen(() => import('@/screens/SettingsScreen').then((m) => m.SettingsScreen)),
      },
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
];
