// Short-lived browser cache for repeated GET requests.
//
// The cadre app re-fetches the same reference data constantly — the GP /
// village / SHG / bank dropdowns reload on every visit to the survey form's
// General and Loans steps, and the SHG member roster is re-read each time the
// picker mounts. Those responses barely change, so serving them from the
// browser for a few minutes removes most of the round-trips on a field device
// with a weak connection.
//
// Storage choice: sessionStorage, not localStorage. These responses contain
// member PII (names, phone numbers, member codes). localStorage would leave
// that on the device indefinitely after the cadre closes the app — on a shared
// or personal field phone that's a real exposure. sessionStorage is dropped
// when the tab closes, and clearApiCache() below also runs on logout and on any
// 401. Switching to localStorage is a one-line change here if cross-tab
// persistence is ever wanted more than that.

export const CACHE_TTL_MS = 3 * 60 * 1000; // 3 minutes

const PREFIX = 'flood_cache:';

function store() {
  try {
    return window.sessionStorage;
  } catch {
    // Private-mode / storage-disabled browsers: caching just becomes a no-op
    // rather than breaking every request.
    return null;
  }
}

// Who the cached response belongs to. This MUST be part of the key: several
// endpoints return different data for the same URL depending on the caller's
// role — /records/browse with no params gives a State Admin the district list,
// a District Admin their blocks, and a Block Admin their GPs. Keyed on URL
// alone, whoever loaded first would serve their scope to everyone else who used
// the browser afterwards. Caught in testing when a District Admin was shown the
// State Admin's districts.
function identity() {
  try {
    const raw = window.localStorage.getItem('flood_user');
    if (!raw) return 'anon';
    const u = JSON.parse(raw);
    return `${u.role || '?'}:${u.id ?? '?'}`;
  } catch {
    return 'anon';
  }
}

// Params are serialised with their keys sorted so that {a,b} and {b,a} produce
// the same key — otherwise the same logical request caches twice and hits the
// network more often than it should, not less.
export function cacheKey(config) {
  const url = config.url || '';
  const params = config.params || {};
  const sorted = Object.keys(params)
    .filter((k) => params[k] !== undefined && params[k] !== null)
    .sort()
    .map((k) => `${k}=${params[k]}`)
    .join('&');
  return `${PREFIX}${identity()}|${url}${sorted ? `?${sorted}` : ''}`;
}

export function cacheGet(key) {
  const s = store();
  if (!s) return null;
  const raw = s.getItem(key);
  if (!raw) return null;
  try {
    const entry = JSON.parse(raw);
    if (!entry || typeof entry.expiresAt !== 'number') return null;
    if (Date.now() > entry.expiresAt) {
      s.removeItem(key);
      return null;
    }
    return entry;
  } catch {
    s.removeItem(key);
    return null;
  }
}

export function cacheSet(key, data) {
  const s = store();
  if (!s) return;
  try {
    s.setItem(key, JSON.stringify({ data, expiresAt: Date.now() + CACHE_TTL_MS }));
  } catch {
    // Over quota (a large SHG roster can be sizeable) — drop everything we own
    // and retry once. If it still fails, run uncached rather than throwing
    // inside a response interceptor and turning a good response into an error.
    clearApiCache();
    try {
      s.setItem(key, JSON.stringify({ data, expiresAt: Date.now() + CACHE_TTL_MS }));
    } catch {
      /* give up quietly */
    }
  }
}

// Called after every write. A mutation can invalidate far more than the URL it
// was sent to — tagging one member changes that SHG's roster and the pending
// list and the record aggregates — so rather than guess at those relationships,
// drop everything we cached. The next read repopulates with fresh data on a new
// 3-minute window, which is exactly the "cadre updated something, cache the new
// data" behaviour.
export function clearApiCache() {
  const s = store();
  if (!s) return;
  const doomed = [];
  for (let i = 0; i < s.length; i++) {
    const k = s.key(i);
    if (k && k.startsWith(PREFIX)) doomed.push(k);
  }
  for (const k of doomed) s.removeItem(k);
}
