export type PublicPageRoute = 'PRIVACY_POLICY' | 'USER_MANUAL' | 'TERMS';

export type AppPathRoute = 'LANDING' | 'LOGIN' | 'POS' | 'BACKOFFICE';

export interface PublicRouteState {
  route: PublicPageRoute | null;
  section?: string;
}

const ROUTE_EVENT = 'muso-public-route-change';

function cleanPathname(raw?: string): string {
  return (raw || '/').toLowerCase().replace(/\/+$/, '') || '/';
}

export function parsePublicRouteFromLocation(pathname?: string, search?: string): PublicRouteState {
  const rawPath =
    pathname ?? (typeof window !== 'undefined' ? window.location.pathname : '/');
  const rawSearch =
    search ?? (typeof window !== 'undefined' ? window.location.search : '');
  const path = cleanPathname(rawPath);
  const params = new URLSearchParams(rawSearch || '');
  const section = params.get('section') || undefined;

  if (path === '/privacy-policy') {
    return { route: 'PRIVACY_POLICY' };
  }
  if (path === '/user-manual') {
    return { route: 'USER_MANUAL', section };
  }
  if (path === '/terms' || path === '/terms-of-use') {
    return { route: 'TERMS' };
  }
  return { route: null };
}

export function parseAppRouteFromLocation(pathname?: string): AppPathRoute {
  const rawPath =
    pathname ?? (typeof window !== 'undefined' ? window.location.pathname : '/');
  const path = cleanPathname(rawPath);

  if (path === '/pos' || path.startsWith('/pos/')) {
    return 'POS';
  }
  if (path === '/backoffice' || path.startsWith('/backoffice/')) {
    return 'BACKOFFICE';
  }
  if (path === '/login' || path.startsWith('/login/')) {
    return 'LOGIN';
  }
  return 'LANDING';
}

export function navigateToPublicPage(
  route: PublicPageRoute | null,
  section?: string
): void {
  if (typeof window === 'undefined') return;

  let nextUrl = '/';
  if (route === 'PRIVACY_POLICY') {
    nextUrl = '/privacy-policy';
  } else if (route === 'USER_MANUAL') {
    nextUrl = section ? `/user-manual?section=${encodeURIComponent(section)}` : '/user-manual';
  } else if (route === 'TERMS') {
    nextUrl = '/terms-of-use';
  }

  try {
    window.history.pushState({ publicRoute: route, section }, '', nextUrl);
  } catch {
    // Ignore history restrictions in sandboxed environments
  }

  window.dispatchEvent(
    new CustomEvent(ROUTE_EVENT, { detail: { route, section } })
  );
  window.scrollTo({ top: 0, behavior: 'auto' });
}

export function navigateToAppRoute(route: AppPathRoute, replace = false): void {
  if (typeof window === 'undefined') return;

  const nextUrl =
    route === 'POS'
      ? '/pos'
      : route === 'BACKOFFICE'
      ? '/backoffice'
      : route === 'LOGIN'
      ? '/login'
      : '/';

  try {
    const current = cleanPathname(window.location.pathname);
    if (current !== nextUrl) {
      if (replace) {
        window.history.replaceState({ appRoute: route }, '', nextUrl);
      } else {
        window.history.pushState({ appRoute: route }, '', nextUrl);
      }
    }
  } catch {
    // Ignore history restrictions in sandboxed environments
  }

  window.dispatchEvent(new CustomEvent(ROUTE_EVENT, { detail: { route: null } }));
}

export function subscribePublicRouteChanges(
  callback: (next: PublicRouteState) => void
): () => void {
  if (typeof window === 'undefined') return () => {};

  const onPopState = () => {
    callback(parsePublicRouteFromLocation());
  };

  const onCustom = (e: Event) => {
    const custom = e as CustomEvent<PublicRouteState>;
    if (custom.detail && custom.detail.route !== undefined) {
      callback(custom.detail);
    } else {
      callback(parsePublicRouteFromLocation());
    }
  };

  window.addEventListener('popstate', onPopState);
  window.addEventListener(ROUTE_EVENT, onCustom);

  return () => {
    window.removeEventListener('popstate', onPopState);
    window.removeEventListener(ROUTE_EVENT, onCustom);
  };
}

export function subscribeAppRouteChanges(
  callback: (next: AppPathRoute) => void
): () => void {
  if (typeof window === 'undefined') return () => {};

  const onNotify = () => {
    callback(parseAppRouteFromLocation());
  };

  window.addEventListener('popstate', onNotify);
  window.addEventListener(ROUTE_EVENT, onNotify);

  return () => {
    window.removeEventListener('popstate', onNotify);
    window.removeEventListener(ROUTE_EVENT, onNotify);
  };
}
