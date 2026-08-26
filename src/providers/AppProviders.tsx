import type { ReactNode } from 'react';
import { HashRouter } from 'react-router-dom';
import { OrganizationProvider } from '../components/dashboard/OrganizationContext';
import { SyncProvider } from '../context/SyncContext';
import { ErrorBoundary } from '../components/errors/ErrorBoundary';
import type { User } from '../types';

export function AppProviders({ children }: Readonly<{ children: ReactNode }>) {
  return <ErrorBoundary><HashRouter>{children}</HashRouter></ErrorBoundary>;
}

/** Providers scoped to the application shell rather than the router root. */
export function LegacyApplicationProviders({ user, children }: Readonly<{ user: User | null; children: ReactNode }>) {
  return <OrganizationProvider user={user}><SyncProvider>{children}</SyncProvider></OrganizationProvider>;
}
