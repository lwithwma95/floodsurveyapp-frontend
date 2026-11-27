import axios from 'axios';
import { cacheGet, cacheKey, cacheSet, clearApiCache } from './cache';

const client = axios.create({ baseURL: '/api' });

// Endpoints deliberately left uncached. Auth responses are one-shot and must
// never be replayed, and /surveys/existing gates whether a duplicate survey row
// gets created — that one is worth a round-trip every time even though writes
// already flush the cache.
const NO_CACHE = ['/auth/', '/surveys/existing'];

function isCacheable(config) {
  const method = (config.method || 'get').toLowerCase();
  if (method !== 'get') return false;
  const url = config.url || '';
  if (NO_CACHE.some((p) => url.startsWith(p) || url.includes(p))) return false;
  return config.cache !== false; // per-request opt-out: client.get(url, { cache: false })
}

client.interceptors.request.use((config) => {
  const token = localStorage.getItem('flood_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;

  if (isCacheable(config)) {
    const key = cacheKey(config);
    const hit = cacheGet(key);
    if (hit) {
      // Swapping the adapter is how a request is short-circuited in axios
      // without faking an error: the response interceptor and every caller
      // still see a perfectly normal response object.
      config.adapter = () =>
        Promise.resolve({
          data: hit.data,
          status: 200,
          statusText: 'OK (cached)',
          headers: {},
          config,
          fromCache: true,
        });
    } else {
      config.__cacheKey = key;
    }
  }
  return config;
});

client.interceptors.response.use(
  (res) => {
    const method = (res.config.method || 'get').toLowerCase();
    if (method === 'get') {
      if (res.config.__cacheKey && !res.fromCache) cacheSet(res.config.__cacheKey, res.data);
    } else {
      // Any write — tagging a member, saving a survey, approving a cadre —
      // invalidates what we hold so the next read reflects it immediately.
      clearApiCache();
    }
    return res;
  },
  (err) => {
    if (err.response && err.response.status === 401) {
      localStorage.removeItem('flood_token');
      localStorage.removeItem('flood_user');
      clearApiCache();
      const publicPaths = ['/login', '/register', '/report'];
      if (!publicPaths.some((p) => window.location.pathname.startsWith(p))) {
        window.location.href = '/login';
      }
    }
    return Promise.reject(err);
  }
);

export default client;
