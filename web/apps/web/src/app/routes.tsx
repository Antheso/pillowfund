import type { ComponentType } from 'react';
import { Navigate, type RouteObject } from 'react-router';
import { ScreenDownloadFailed } from '@/components/DownloadFailed';
import { AppLayout } from '@/components/layout/AppLayout';
import { HomeScreen } from '@/screens/home/HomeScreen';
import { PlaceholderScreen } from '@/screens/PlaceholderScreen';
import { loadAccountsScreen, loadSettingsScreen, loadTransactionsScreen } from './lazyModules';

/**
 * A screen in its own bundle, downloaded when the app is idle or when it's first opened,
 * whichever comes first. Home stays in the main bundle: it's where the app opens.
 *
 * If the download fails, the screen's place says so, with the sidebar still working. That
 * message is the route's component rather than an `errorElement`: when `lazy` rejects, React
 * Router keeps the route marked lazy and renders nothing below the layout. `load` rejects only
 * for the download, so a screen that breaks while rendering still reaches the router's error
 * page.
 */
function lazyScreen(load: () => Promise<ComponentType>): Pick<RouteObject, 'lazy'> {
  return {
    lazy: () =>
      load().then(
        (Component) => ({ Component }),
        () => ({ Component: ScreenDownloadFailed }),
      ),
  };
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
        ...lazyScreen(loadTransactionsScreen),
      },
      { path: 'budgets', element: <PlaceholderScreen label="budgets" /> },
      { path: 'categories', element: <PlaceholderScreen label="categories" /> },
      {
        path: 'accounts',
        ...lazyScreen(loadAccountsScreen),
      },
      { path: 'insights', element: <PlaceholderScreen label="insights" /> },
      {
        path: 'settings',
        ...lazyScreen(loadSettingsScreen),
      },
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
];
