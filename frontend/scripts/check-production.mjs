// Non-mutating production shell and transport verification.
const target = new URL(process.env.SMOKE_ORIGIN || '');
if (target.protocol !== 'https:' || target.username || target.password) throw new Error('Set SMOKE_ORIGIN to the deployed HTTPS origin.');
const origin = target.origin;
const request = path => fetch(new URL(path, origin), { redirect: 'error', signal: AbortSignal.timeout(20000) });
let passed = 0;
function check(condition, label) {
  if (!condition) throw new Error(label);
  passed++;
  console.log(`PASS: ${label}`);
}
async function main() {
  const home = await request('/');
  const html = await home.text();
  check(home.ok && home.headers.get('content-type')?.includes('text/html') && html.includes('<app-root'), 'HTTPS serves Angular application');
  check(/\bno-store\b/i.test(home.headers.get('cache-control') || '') && !!home.headers.get('content-security-policy'), 'HTML cache and CSP headers present');
  const deep = await request('/admin/services');
  check(deep.ok && (await deep.text()).includes('<app-root'), 'Angular deep link survives direct navigation');
  const asset = html.match(/<script[^>]+src="([^"]+\.js)"/i)?.[1];
  if (!asset || new URL(asset, origin).origin !== origin) throw new Error('Same-origin JavaScript bundle not found');
  const js = await request(asset);
  check(js.ok && /javascript/i.test(js.headers.get('content-type') || ''), 'Angular JavaScript bundle served');
  const missing = await request('/__m10_missing__.js');
  check(missing.status === 404, 'Missing assets are not rewritten to Angular');
  console.log(`Production shell checks: ${passed} passed.`);
  await import('./check-integration.mjs');
}
main().catch(error => { console.error(`FAIL: ${error.message}`); process.exitCode = 1; });
