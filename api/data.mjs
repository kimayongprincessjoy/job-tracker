// The shared list. Needs two things in the Vercel project's environment:
// a connected Upstash Redis database, and APP_PASSCODE (8 characters or more).
import { fail, redis, run, unlock } from '../lib/server.mjs';

const LIST = 'job-tracker:applications';
const FIELDS = ['title', 'office', 'email', 'closes', 'submitted', 'update', 'notes'];

const toList = raw => {
  const pairs = Array.isArray(raw) ? raw.flatMap((id, i) => (i % 2 ? [] : [[id, raw[i + 1]]])) : Object.entries(raw || {});
  return Object.fromEntries(pairs.map(([id, v]) => [id, typeof v === 'string' ? JSON.parse(v) : v]));
};

function check(id, data, whole) {
  if (!/^[\w-]{1,64}$/.test(id) || id === '__proto__') throw fail(400, 'Bad id');
  const out = {};
  for (const k of FIELDS) {
    if (typeof data?.[k] === 'string') {
      if (data[k].length > 5000) throw fail(400, 'Too long');
      out[k] = data[k];
    } else if (whole) out[k] = '';
  }
  if (whole && !out.title.trim()) throw fail(400, 'Title needed');
  return out;
}

export const GET = request => run(request, async () => {
  // Weekly visit from vercel.json: Upstash deletes free databases that nobody uses for a month.
  if (new URL(request.url).searchParams.has('keepalive')) { await redis(['HLEN', LIST]); return { ok: true }; }
  await unlock(request);
  const [raw] = await redis(['HGETALL', LIST]);
  return { items: toList(raw) };
});

export const POST = request => run(request, async () => {
  await unlock(request);
  const { op, id, data, items } = await request.json().catch(() => { throw fail(400, 'Bad request'); });
  const put = rows => ['HSET', LIST, ...Object.entries(rows).flatMap(([k, v]) => [k, JSON.stringify(v)])];
  let command;
  if (op === 'delete') { check(id, {}); command = ['HDEL', LIST, id]; }
  else if (op === 'set') command = put({ [id]: check(id, data, true) });
  else if (op === 'update') {
    const patch = check(id, data), [old] = await redis(['HGET', LIST, id]);
    if (!old) throw fail(404, 'missing');
    command = put({ [id]: check(id, { ...(typeof old === 'string' ? JSON.parse(old) : old), ...patch }, true) });
  } else if (op === 'replace' || op === 'merge') {
    const rows = Object.entries(items || {}).map(([k, v]) => [k, check(k, v, true)]);
    if (!rows.length || rows.length > 1000) throw fail(400, 'Bad items');
    if (op === 'merge') {
      // A device joining the shared list: add what is new, fill what is blank, overwrite nothing.
      const [raw] = await redis(['HGETALL', LIST]), old = toList(raw);
      for (const [k, v] of rows) for (const f of FIELDS) if (old[k]?.[f]) v[f] = old[k][f];
    }
    command = put(Object.fromEntries(rows));
  } else throw fail(400, 'Bad request');
  const [, raw] = await redis(command, ['HGETALL', LIST]);
  return { items: toList(raw) };
});
