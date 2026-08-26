import { lazy, Suspense, useEffect } from 'react';
import { AppProviders, LegacyApplicationProviders } from './providers/AppProviders';
import { useEnterpriseStore } from './modules/store/useEnterpriseStore';

const LegacyMainApp=lazy(()=>import('./app/MainApp').then(module=>({default:module.MainApp})));

export * from './app/publicExports';

function ApplicationEntry({user,setUser}:{user:ReturnType<typeof useEnterpriseStore.getState>['user'];setUser:ReturnType<typeof useEnterpriseStore.getState>['setUser']}) {
  return <LegacyApplicationProviders user={user}><Suspense fallback={<main role="status" aria-live="polite">جارٍ تحميل التطبيق…</main>}><LegacyMainApp user={user} setUser={setUser}/></Suspense></LegacyApplicationProviders>;
}

export default function App() {
  const user = useEnterpriseStore(state => state.user);
  const setUser = useEnterpriseStore(state => state.setUser);

  useEffect(() => {
    if (user) {
      const isSuperAdmin = user.isSuperAdmin === true;
      const migrationExplicitlyEnabled = (import.meta as any).env?.VITE_ENABLE_LEGACY_MIGRATION === 'true';
      if (isSuperAdmin && migrationExplicitlyEnabled) {
        void import('./lib/migration').then(({checkAndMigrateData})=>checkAndMigrateData());
      }
    }
  }, [user]);

  return (
    <AppProviders>
      <ApplicationEntry user={user} setUser={setUser} />
    </AppProviders>
  );
}
