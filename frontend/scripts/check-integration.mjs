// Exercise the real same-origin API (development proxy or production) without changing clinic records.
// Uses existing demonstration accounts; credentials are never logged or persisted.
const target = new URL(process.env.SMOKE_ORIGIN || 'http://localhost:4200');
if (target.username || target.password || (target.protocol !== 'https:' && !(target.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(target.hostname)))) {
  throw new Error('SMOKE_ORIGIN must use HTTPS or local loopback HTTP, without embedded credentials.');
}
const origin = target.origin;
const roles = ['CUSTOMER', 'ADMIN'];
const accounts = roles.map(role => ({ role,
  email: process.env[`SMOKE_${role}_EMAIL`], password: process.env[`SMOKE_${role}_PASSWORD`],
}));
let passed = 0;
let skipped = 0;
function check(condition, label) {
  if (!condition) throw new Error(label);
  passed++;
  console.log(`PASS: ${label}`);
}
function skip(label) { skipped++; console.log(`SKIP: ${label}`); }
function client() {
  let cookie = '';
  return async (path, { method = 'GET', token, body, status = 200 } = {}) => {
    const headers = { Accept: 'application/json' };
    if (cookie) headers.Cookie = cookie;
    if (token) headers['X-CSRF-Token'] = token;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const response = await fetch(`${origin}/api${path}`, {
      method, headers, body: body === undefined ? undefined : JSON.stringify(body),
      redirect: 'error', signal: AbortSignal.timeout(10000),
    }).catch(() => { throw new Error(`${method} ${path.split('?')[0]}: request failed; check both servers`); });
    for (const value of response.headers.getSetCookie()) {
      const pair = value.split(';', 1)[0];
      if (pair.startsWith('clinic.sid=')) {
        if (target.protocol === 'https:' && pair !== 'clinic.sid=' && (!/;\s*Secure(?:;|$)/i.test(value) || !/;\s*HttpOnly(?:;|$)/i.test(value) || !/;\s*SameSite=Lax(?:;|$)/i.test(value))) {
          throw new Error('Production session cookie is missing Secure, HttpOnly or SameSite=Lax.');
        }
        cookie = pair === 'clinic.sid=' ? '' : pair;
      }
    }
    const label = `${method} ${path.split('?')[0]}`;
    if (response.status !== status) throw new Error(`${label}: expected HTTP ${status}, received ${response.status}`);
    if (!/\bno-store\b/i.test(response.headers.get('cache-control') ?? '')) throw new Error(`${label}: missing no-store`);
    if (status === 204) return undefined;
    if (!response.headers.get('content-type')?.includes('application/json')) throw new Error(`${label}: expected JSON (check proxy)`);
    return response.json().catch(() => { throw new Error(`${label}: invalid JSON`); });
  };
}
function list(body, key, label) { check(Array.isArray(body?.[key]), label); }
function appointments(body, label, owner) {
  check(Array.isArray(body?.appointments) && Number.isInteger(body?.pagination?.total)
    && Number.isInteger(body?.pagination?.totalPages) && body.pagination.page === 1
    && body.appointments.every(a => ['PENDING', 'CONFIRMED', 'CANCELLED', 'COMPLETED'].includes(a.status)
      && typeof a.startsAt === 'string' && (!owner || a.customerId === owner)), label);
}
function clinicDate() {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts();
  const part = type => parts.find(p => p.type === type).value;
  return `${part('year')}-${part('month')}-${part('day')}`;
}
const validToken = token => typeof token === 'string' && /^[a-f0-9]{64}$/.test(token);
async function verifyAccount(account, services) {
  const request = client();
  let token;
  let loggedIn = false;
  try {
    const bootstrap = await request('/security/csrf-token');
    token = bootstrap.csrfToken;
    const initialToken = token;
    check(validToken(token), `${account.role}: CSRF bootstrap`);
    const login = await request('/auth/login', { method: 'POST', token, body: { email: account.email, password: account.password } });
    loggedIn = true;
    token = login.csrfToken;
    check(validToken(token) && token !== initialToken && login.user?.role === account.role, `${account.role}: login and regenerated session token`);
    const me = await request('/auth/me');
    check(me.user?.id === login.user.id && me.user?.role === account.role, `${account.role}: session persisted`);
    const denied = await request('/auth/logout', { method: 'POST', body: {}, status: 403 });
    check(denied.error?.code === 'INVALID_CSRF_TOKEN', `${account.role}: write without CSRF rejected`);
    const date = clinicDate();
    if (account.role === 'CUSTOMER') {
      appointments(await request('/appointments?page=1&limit=10'), 'CUSTOMER: appointment ownership and mobile list contract', me.user.id);
      appointments(await request('/appointments?page=1&groupedColumns=3'), 'CUSTOMER: grouped list contract', me.user.id);
      const forbidden = await request('/admin/appointments', { status: 403 });
      check(forbidden.error?.code === 'FORBIDDEN', 'CUSTOMER: admin API denied');
      if (services.length) {
        const id = encodeURIComponent(services[0].id);
        const days = await request(`/availability/dates?serviceId=${id}&from=${date}&to=${date}`);
        list(days, 'availableDates', 'CUSTOMER: date availability contract');
        const slots = await request(`/availability?serviceId=${id}&date=${date}`);
        list(slots, 'slots', 'CUSTOMER: slot availability contract');
      } else skip('CUSTOMER: availability (no active services)');
    } else {
      appointments(await request('/admin/appointments?page=1&sort=priority&groupedColumns=4'), 'ADMIN: grouped appointment list contract');
      list(await request(`/admin/appointments/calendar?from=${date}&to=${date}`), 'days', 'ADMIN: calendar contract');
      list(await request('/admin/services'), 'services', 'ADMIN: services contract');
      list(await request('/admin/business-hours'), 'businessHours', 'ADMIN: business hours contract');
      list(await request('/admin/blocked-periods'), 'blockedPeriods', 'ADMIN: blocked periods contract');
      const forbidden = await request('/appointments', { status: 403 });
      check(forbidden.error?.code === 'FORBIDDEN', 'ADMIN: customer-only API denied');
    }
  } finally {
    if (loggedIn && validToken(token)) {
      await request('/auth/logout', { method: 'POST', token, body: {}, status: 204 });
      const after = await request('/auth/me', { status: 401 });
      check(after.error?.code === 'UNAUTHORIZED', `${account.role}: logout invalidates session`);
    }
  }
}
async function main() {
  const request = client();
  check((await request('/health')).status === 'ok', 'Proxy reaches backend');
  const ready = await request('/ready');
  check(ready.status === 'ready' && ready.database === 'connected', 'Database and session store readiness');
  const catalogue = await request('/services');
  check(Array.isArray(catalogue.services) && catalogue.services.every(s => s.isActive === true && typeof s.id === 'string'), 'Public catalogue contains only active services');
  check((await request('/appointments', { status: 401 })).error?.code === 'UNAUTHORIZED', 'Anonymous customer API denied');
  check((await request('/admin/appointments', { status: 401 })).error?.code === 'UNAUTHORIZED', 'Anonymous admin API denied');
  check((await request('/__integration_missing__', { status: 404 })).error?.code === 'ROUTE_NOT_FOUND', 'Unknown API path returns JSON error');
  for (const account of accounts) {
    if (!account.email || !account.password) { skip(`${account.role}: credentials not supplied`); continue; }
    await verifyAccount(account, catalogue.services);
  }
  console.log(`Integration checks: ${passed} passed, ${skipped} skipped.`);
  if (skipped) console.log('Partial verification only; complete missing scenarios manually or rerun with demo accounts.');
}
main().catch(error => { console.error(`FAIL: ${error.message}`); process.exitCode = 1; });
