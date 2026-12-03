import { Navigate, type RouteObject } from 'react-router';
import { AppLayout } from '@/components/layout/AppLayout';
import { AccountsScreen } from '@/screens/AccountsScreen';
import { HomeScreen } from '@/screens/home/HomeScreen';
import { PlaceholderScreen } from '@/screens/PlaceholderScreen';
import { SettingsScreen } from '@/screens/SettingsScreen';

/** The seven sidebar screens. Exported on their own so tests can mount them in a memory router. */
export const routes: RouteObject[] = [
  {
    element: <AppLayout />,
    children: [
      { index: true, element: <HomeScreen /> },
      { path: 'transactions', element: <PlaceholderScreen label="transactions" /> },
      { path: 'budgets', element: <PlaceholderScreen label="budgets" /> },
      { path: 'categories', element: <PlaceholderScreen label="categories" /> },
      { path: 'accounts', element: <AccountsScreen /> },
      { path: 'insights', element: <PlaceholderScreen label="insights" /> },
      { path: 'settings', element: <SettingsScreen /> },
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
];
