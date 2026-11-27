import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import type { UserRole } from '../api/api-contracts';
import { SessionStore } from '../session/session-store';
import { authenticatedDestination, matchedWorkspacePath, workspaceHome } from './access-navigation';

// App starts restoration on bootstrap. The store shares the same pending request
// with guards, so direct URL access never assumes that an unknown session is a guest.
async function resolveSession(session: SessionStore) {
  return session.state().status === 'unknown' ? session.restore() : session.state();
}

// One guard checks authentication AND role, including child-to-child navigation.
// Unavailability is not a guest session: the auth page exposes the existing retry UI.
export function workspaceGuard(role: UserRole): CanActivateFn {
  return async (_route, target) => {
    const session = inject(SessionStore);
    const router = inject(Router);
    const state = await resolveSession(session);
    if (state.status !== 'authenticated') {
      return router.createUrlTree(['/login'], { queryParams: { returnUrl: matchedWorkspacePath(target) ?? workspaceHome(role) } });
    }
    return state.user.role === role ? true : router.parseUrl(workspaceHome(state.user.role));
  };
}

export const guestGuard: CanActivateFn = async (route) => {
  const session = inject(SessionStore);
  const router = inject(Router);
  const state = await resolveSession(session);
  return state.status === 'authenticated'
    ? router.parseUrl(authenticatedDestination(state.user.role, route.queryParamMap.get('returnUrl')))
    : true;
};
