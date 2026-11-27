import type { RouterStateSnapshot } from '@angular/router';
import type { UserRole } from '../api/api-contracts';

// Only known internal workspace paths may be restored after authentication.
// Extend these lists when adding real feature routes. Query strings and fragments
// are intentionally not restored in the MVP (no protected filters exist yet).
const workspacePaths: Readonly<Record<UserRole, readonly string[]>> = {
  CUSTOMER: ['/customer', '/customer/booking'],
  ADMIN: ['/admin', '/admin/services', '/admin/business-hours', '/admin/blocked-periods'],
};

export function workspaceHome(role: UserRole): string {
  return workspacePaths[role][0];
}

export function safeReturnPath(value: string | null | undefined): string | undefined {
  if (!value) return undefined;
  return Object.values(workspacePaths).some(paths => paths.includes(value)) ? value : undefined;
}

export function authenticatedDestination(role: UserRole, returnUrl?: string | null): string {
  return returnUrl && workspacePaths[role].includes(returnUrl) ? returnUrl : workspaceHome(role);
}

// Derive the canonical destination from the recognized primary route tree,
// not from the raw address or the parent guard's partial route snapshot.
// Query strings, fragments and matrix parameters are not restored in the MVP.
export function matchedWorkspacePath(target: RouterStateSnapshot): string | undefined {
  const segments: string[] = [];
  let route = target.root;
  while (true) {
    segments.push(...route.url.map(segment => segment.path));
    const child = route.children.find(candidate => candidate.outlet === 'primary');
    if (!child) break;
    route = child;
  }
  return safeReturnPath('/' + segments.join('/'));
}
