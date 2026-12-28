// Opens a job posting's web page for the app and returns its text. Only for someone with the passcode.
import { lookup } from 'node:dns/promises';
import { BlockList, isIP } from 'node:net';
import { fail, run, unlock } from '../lib/server.mjs';

const MAX_BYTES = 3_000_000;
// Two lists: in one, the rule for ::ffff:0:0 would also match every ordinary IPv4 address.
const inside4 = new BlockList(), inside6 = new BlockList();
for (const [net, bits] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['224.0.0.0', 3]]) inside4.addSubnet(net, bits, 'ipv4');
for (const [net, bits] of [['::', 96], ['::ffff:0:0', 96], ['64:ff9b::', 96], ['fc00::', 7], ['fe80::', 10], ['ff00::', 8]]) inside6.addSubnet(net, bits, 'ipv6');

async function publicUrl(value) {
  let url;
  try { url = new URL(value); } catch { throw fail(400, 'link'); }
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (!/^https?:$/.test(url.protocol) || url.username || url.port) throw fail(400, 'link');
  const found = isIP(host) ? [{ address: host, family: isIP(host) }] : await lookup(host, { all: true }).catch(() => { throw fail(422, 'unreachable'); });
  if (found.some(a => a.family === 6 ? inside6.check(a.address, 'ipv6') : inside4.check(a.address, 'ipv4'))) throw fail(400, 'link');
  return url;
}

async function open(value) {
  let url = await publicUrl(value);
  for (let hop = 0; hop < 5; hop++) {
    const r = await fetch(url, {
      redirect: 'manual', signal: AbortSignal.timeout(8000),
      headers: { 'user-agent': 'Mozilla/5.0 (compatible; JobTracker/1.0)', accept: 'text/html,text/plain', 'accept-language': 'en' },
    }).catch(() => { throw fail(422, 'unreachable'); });
    const next = r.status >= 300 && r.status < 400 && r.headers.get('location');
    if (next) { await r.body?.cancel(); url = await publicUrl(new URL(next, url).href); continue; }
    const type = r.headers.get('content-type') || '';
    if (!r.ok || !/text\/|html/.test(type)) { await r.body?.cancel(); throw fail(422, type.includes('pdf') ? 'pdf' : 'unreachable'); }
    const parts = []; let size = 0;
    for await (const chunk of r.body) { parts.push(chunk); if ((size += chunk.length) > MAX_BYTES) break; }
    return Buffer.concat(parts).toString('utf8');
  }
  throw fail(422, 'unreachable');
}

const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', bull: '•', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”' };
const decode = s => s.replace(/&(?:#x([\da-f]{1,6})|#(\d{1,7})|(\w+));/gi, (all, hex, dec, name) => {
  const code = hex ? parseInt(hex, 16) : dec ? Number(dec) : 0;
  return code ? (code <= 0x10ffff ? String.fromCodePoint(code) : all) : NAMED[name?.toLowerCase()] ?? all;
});
const strip = html => decode(html
  .replace(/<!--[\s\S]*?-->/g, ' ')
  .replace(/<(script|style|noscript|svg|nav|footer|head)\b[\s\S]*?<\/\1\s*>/gi, ' ')
  .replace(/\s+/g, ' ')
  .replace(/<\/?(?:p|div|br|li|ul|ol|tr|table|h[1-6]|section|article|header|dt|dd|td|th)\b[^>]*>/gi, '\n')
  .replace(/<[^>]*>/g, ' ')).replace(/[ \t]+/g, ' ').replace(/ ?\n[\s]*/g, '\n').trim();

// Many job sites describe the job in a JSON-LD block, which is more exact than the page text.
function postings(html) {
  const jobs = [];
  const walk = x => {
    if (!x || typeof x !== 'object' || jobs.length >= 40) return;
    if (Array.isArray(x)) return x.forEach(walk);
    if ([x['@type']].flat().includes('JobPosting') && typeof x.title === 'string') {
      const org = x.hiringOrganization, text = v => (typeof v === 'string' ? decode(v).replace(/\s+/g, ' ').trim().slice(0, 300) : '');
      jobs.push({ title: text(x.title), office: text(typeof org === 'string' ? org : org?.name), closes: /^\d{4}-\d{2}-\d{2}/.exec(x.validThrough)?.[0] || '' });
    } else if (x['@graph']) walk(x['@graph']);
  };
  for (const m of html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) try { walk(JSON.parse(m[1])); } catch {}
  return jobs;
}

export const POST = request => run(request, async () => {
  await unlock(request);
  const { url } = await request.json().catch(() => ({}));
  if (typeof url !== 'string' || url.length > 2000) throw fail(400, 'link');
  const html = await open(url), text = strip(html).slice(0, 60000), jobs = postings(html);
  if (!jobs.length && text.length < 80) throw fail(422, 'unreachable');
  return { text, postings: jobs };
});
