// Shared by the functions in api/. The passcode check guards everything that reads or spends.
import { createHash, timingSafeEqual } from 'node:crypto';

const MAX_TRIES = 10, LOCK_SECONDS = 900;

const env = (...ends) => {
  const name = Object.keys(process.env).find(k => ends.some(e => k.endsWith(e)) && process.env[k]);
  return name && process.env[name];
};
export const reply = (status, body) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });
export const fail = (status, error) => Object.assign(new Error(error), { status });

export async function redis(...commands) {
  const r = await fetch(env('KV_REST_API_URL', 'REDIS_REST_URL').replace(/\/$/, '') + '/pipeline', {
    method: 'POST',
    headers: { authorization: 'Bearer ' + env('KV_REST_API_TOKEN', 'REDIS_REST_TOKEN') },
    body: JSON.stringify(commands),
    signal: AbortSignal.timeout(8000),
  });
  const out = await r.json();
  const bad = Array.isArray(out) ? out.find(x => x.error) : out;
  if (!r.ok || bad) throw Error('Redis: ' + (bad?.error || r.status));
  return out.map(x => x.result);
}

const hash = s => createHash('sha256').update(s).digest();
export async function unlock(request) {
  const ip = request.headers.get('x-real-ip') || 'unknown', key = 'job-tracker:tries:' + ip;
  const [tries] = await redis(['GET', key]);
  if (Number(tries) >= MAX_TRIES) throw fail(429, 'locked');
  let given = '';
  try { given = decodeURIComponent((request.headers.get('authorization') || '').replace(/^Bearer /, '')); } catch {}
  if (timingSafeEqual(hash(given), hash(process.env.APP_PASSCODE))) return;
  if (given) await redis(['INCR', key], ['EXPIRE', key, LOCK_SECONDS]);
  throw fail(401, 'passcode');
}

export async function run(request, work) {
  const missing = [];
  if (!env('KV_REST_API_URL', 'REDIS_REST_URL') || !env('KV_REST_API_TOKEN', 'REDIS_REST_TOKEN')) missing.push('database');
  if ((process.env.APP_PASSCODE || '').length < 8) missing.push('passcode');
  if (missing.length) return reply(503, { error: 'setup', missing });
  try {
    return reply(200, await work());
  } catch (e) {
    if (!e.status) console.error(e.message);
    return reply(e.status || 502, { error: e.status ? e.message : 'database' });
  }
}
