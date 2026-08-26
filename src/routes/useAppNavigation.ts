import { useCallback, useEffect, useMemo } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  LEGACY_ADMIN_ROUTE_REDIRECTS,
  buildAdminRoute,
  parseAdminTab,
  parseBoardNavSection,
  resolveAdminNavigationPath,
  type AdminTab,
  type BoardNavSection,
} from '../config/adminModule';
import { isTabAllowedByMatrix } from '../lib/governance/roleMatrix';
import type { User } from '../types';

const LEGACY_ROUTE_ADMIN_TAB: Partial<Record<string, AdminTab>> = {
  'admin-structure': 'structure',
  'admin-board': 'board',
  'admin-apparatus': 'structure',
  'admin-resources': 'structure',
};

export function useAppNavigation(user: User | null) {
  const navigate = useNavigate();
  const location = useLocation();

  const activeTab = useMemo(() => {
    const tab = location.pathname.substring(1);
    return tab && tab !== '' ? tab : 'dashboard';
  }, [location.pathname]);

  const adminTab = useMemo(() => {
    if (activeTab !== 'admin') return null;
    return parseAdminTab(new URLSearchParams(location.search).get('tab'));
  }, [activeTab, location.search]);

  const boardSection = useMemo((): BoardNavSection | null => {
    if (activeTab !== 'admin' || adminTab !== 'board') return null;
    return parseBoardNavSection(new URLSearchParams(location.search).get('section'));
  }, [activeTab, adminTab, location.search]);

  const isNavItemActive = useCallback(
    (itemId: string) => {
      if (itemId === 'admin-board') {
        return activeTab === 'admin' && adminTab === 'board';
      }
      if (itemId === 'admin-board-members') {
        return activeTab === 'admin' && adminTab === 'board' && boardSection === 'members';
      }
      if (itemId === 'admin-board-meetings-decisions') {
        return activeTab === 'admin' && adminTab === 'board' && boardSection === 'meetings-decisions';
      }
      if (itemId === 'admin-structure') return activeTab === 'admin' && adminTab === 'structure';
      if (itemId === 'correspondence') return activeTab === 'correspondence';
      return activeTab === itemId;
    },
    [activeTab, adminTab, boardSection]
  );

  useEffect(() => {
    if (activeTab === 'admin-messages') {
      navigate('/correspondence', { replace: true });
      return;
    }

    if (activeTab === 'admin') {
      const params = new URLSearchParams(location.search);
      const rawTab = params.get('tab')?.trim();
      if (rawTab === 'messages') {
        navigate('/correspondence', { replace: true });
        return;
      }
      if (!rawTab) {
        navigate(buildAdminRoute('structure'), { replace: true });
        return;
      }
    }

    // Canonical `/admin` already carries `tab`/`panel` query params — only redirect legacy pathnames.
    const redirectTab =
      activeTab !== 'admin' ? LEGACY_ADMIN_ROUTE_REDIRECTS[activeTab] : undefined;
    if (redirectTab) {
      navigate(buildAdminRoute(redirectTab), { replace: true });
      return;
    }
    const legacyAdminTab = LEGACY_ROUTE_ADMIN_TAB[activeTab];
    if (legacyAdminTab) {
      navigate(buildAdminRoute(legacyAdminTab), { replace: true });
    }
  }, [activeTab, location.search, navigate]);

  const isTabAuthorized = useMemo(() => {
    if (!user) return false;
    if (activeTab.startsWith('policy-')) return true;
    return isTabAllowedByMatrix(user, activeTab);
  }, [user, activeTab]);

  const setActiveTab = useCallback(
    (tab: string, adminSubTab?: string) => {
      if (tab === 'admin-messages' || tab === 'correspondence') {
        navigate('/correspondence', { replace: true });
        return;
      }
      const adminPath = resolveAdminNavigationPath(tab, adminSubTab);
      if (adminPath) {
        navigate(adminPath, { replace: true });
        return;
      }
      navigate(`/${tab}`, { replace: true });
    },
    [navigate]
  );

  return {
    activeTab,
    adminTab,
    boardSection,
    isNavItemActive,
    isTabAuthorized,
    setActiveTab,
    location,
    navigate,
  };
}

export type AppNavigation = ReturnType<typeof useAppNavigation>;
