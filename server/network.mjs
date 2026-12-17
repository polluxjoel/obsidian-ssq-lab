import { randomUUID } from 'node:crypto';

// The destination and coordinates are constants, never user input or geolocation.
export const WEATHER_URL = 'https://api.open-meteo.com/v1/forecast?latitude=39.90&longitude=116.40&elevation=40&current=relative_humidity_2m,surface_pressure&timezone=Asia%2FShanghai';
const fresh = (time, now) => {
  const age = now - Date.parse(time + ':00+08:00');
  return Number.isFinite(age) && age >= -300_000 && age <= 3 * 3600_000;
};

function parseReference(data, now) {
  const {time, relative_humidity_2m: rh, surface_pressure: pressure} = data?.current ?? {};
  if (typeof time !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(time) || !fresh(time, now)
      || !Number.isFinite(rh) || rh < 0 || rh > 100
      || !Number.isFinite(pressure) || pressure < 550 || pressure > 1150)
    throw Error('Invalid or stale weather reference');
  return Object.freeze({time, rh, pressure});
}

// A single loopback process shares one opt-in across its tabs. No persisted
// preference, legacy environment override, ambient geolocation or remote timer.
export function createNetwork({request=globalThis.fetch, now=Date.now, changed=()=>{}}={}) {
  const boot = randomUUID();
  let generation = 0, owner = null, reference = null, weather = 'defaults';
  const revision = () => boot + '.' + generation;
  function status() {
    if (reference && !fresh(reference.time, now())) {
      reference = null;
      weather = 'unavailable';
    }
    return {online:!!owner, revision:revision(), weather, reference};
  }
  async function load(scope) {
    const signal = AbortSignal.any([scope.signal, AbortSignal.timeout(5500)]);
    try {
      const response = await request(WEATHER_URL, {
        signal, redirect:'error', credentials:'omit', cache:'no-store'
      });
      if (!response.ok || !response.headers.get('content-type')?.includes('application/json'))
        throw Error('Weather unavailable');
      const bytes = [];
      let size = 0;
      for await (const part of response.body) {
        signal.throwIfAborted();
        size += part.length;
        if (size > 65_536) throw Error('Weather response too large');
        bytes.push(part);
      }
      const next = parseReference(JSON.parse(Buffer.concat(bytes).toString('utf8')), now());
      signal.throwIfAborted();
      if (scope !== owner) return;
      reference = next;
      weather = 'outdoor-reference';
    } catch {
      if (scope !== owner) return;
      reference = null;
      weather = 'unavailable';
    }
    changed();
  }
  function select(mode, expected) {
    if (revision() !== expected || !['online','local'].includes(mode)) return null;
    if ((mode === 'online') === !!owner) return status();
    const previous = owner;
    generation++;
    owner = mode === 'online' ? new AbortController() : null;
    reference = null;
    weather = owner ? 'loading' : 'defaults';
    previous?.abort();
    changed();
    if (owner) void load(owner);
    return status();
  }
  const current = snapshot => snapshot.revision === revision() && snapshot.reference === status().reference;
  const permission = token => token === revision() ? owner?.signal : undefined;
  return {status, select, current, permission};
}

export function handleNetwork(network, req, res) {
  const reply = (code, body) => {
    res.writeHead(code, {'Content-Type':'application/json; charset=utf-8',
      'Cache-Control':'no-store', 'Cross-Origin-Resource-Policy':'same-origin'});
    res.end(req.method === 'HEAD' ? undefined : JSON.stringify(body));
  };
  const h = req.headers;
  if (req.url !== '/api/network' || h['transfer-encoding'] || Number(h['content-length'] ?? 0) !== 0)
    return reply(400, {error:'不接收外部参数。'});
  if ((h['sec-fetch-site'] && !['same-origin','none'].includes(h['sec-fetch-site'])) ||
      (h.origin && h.origin !== 'http://' + h.host))
    return reply(403, {error:'请从本机实验页操作。'});
  if (['GET','HEAD'].includes(req.method)) return reply(200, network.status());
  if (req.method !== 'POST') return reply(405, {error:'不支持此操作。'});
  if (h.origin !== 'http://' + h.host || (h['sec-fetch-site'] && h['sec-fetch-site'] !== 'same-origin'))
    return reply(403, {error:'仅允许从本机实验页切换。'});
  if (!['online','local'].includes(h['x-obsidian-mode'])) return reply(400, {error:'模式无效。'});
  const next = network.select(h['x-obsidian-mode'], h['x-obsidian-revision']);
  return next ? reply(200, next) : reply(409, {error:'服务或模式已变更，请先同步。'});
}
