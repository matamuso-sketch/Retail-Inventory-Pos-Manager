export type PublicPageRoute = 'PRIVACY_POLICY' | 'USER_MANUAL' | 'TERMS';

export interface PublicRouteState {
  route: PublicPageRoute | null;
  section?: string;
}

const ROUTE_EVENT = 'muso-public-route-change';

export function parsePublicRouteFromLocation(): PublicRouteState {
  if (typeof window === 'undefined') return { route: null };
  const path = (window.location.pathname || '/').toLowerCase().replace(/\/+$/, '') || '/';
  const params = new URLSearchParams(window.location.search || '');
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
    nextUrl = '/terms';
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

export function subscribePublicRouteChanges(
  callback: (next: PublicRouteState) => void
): () => void {
  if (typeof window === 'undefined') return () => {};

  const onPopState = () => {
    callback(parsePublicRouteFromLocation());
  };

  const onCustom = (e: Event) => {
    const custom = e as CustomEvent<PublicRouteState>;
    if (custom.detail) {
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
