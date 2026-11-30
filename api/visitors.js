import { BlobPreconditionFailedError, get, put } from '@vercel/blob';

const origins = new Set([
  'https://liveorca.com', 'https://www.liveorca.com', 'https://live-orca.vercel.app',
  'https://eliguli.vercel.app', 'https://eliguli712.github.io',
  'https://vrontiki-cynth.vercel.app', 'https://moling-atlas-mobile.vercel.app'
]);
const lease = 150_000;
const object = 'liveorca-traffic/aggregates-v1.json';
const id = /^[0-9a-f]{32}$/;
const pathPattern = /^\/(?:[a-z0-9_-]+\/)*[a-z0-9_-]*$/i;

export default async function handler(req, res) {
  const origin = req.headers.origin;
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Vary', 'Origin');
  if (origins.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  }
  if (req.method === 'OPTIONS') return res.status(origins.has(origin) ? 204 : 403).end();
  if (req.method !== 'POST') return res.status(405).json({error:'Method not allowed'});
  if (!origins.has(origin)) return res.status(403).json({error:'Origin unavailable'});
  if (Number(req.headers['content-length']) > 1024) return res.status(413).end();
  const { path, session, view, count } = req.body || {};
  if (typeof path !== 'string' || path.length > 170 || !pathPattern.test(path) ||
      typeof session !== 'string' || !id.test(session) || typeof view !== 'string' || !id.test(view) ||
      typeof count !== 'boolean') return res.status(400).json({error:'Invalid visitor update'});
  const storeId = process.env.LIVEORCA_PRESENCE_STORE_ID;
  if (!storeId) return res.status(503).json({error:'Visitor storage unavailable'});
  const options = { access:'private', storeId };
  const now = Date.now();
  try {
    for (let attempt = 0; attempt < 4; attempt++) {
      const record = await get(object, {...options, useCache:false});
      const state = record ? await new Response(record.stream).json() : { total:0, pages:{}, active:{} };
      const previous = state.active[session];
      for (const [key, entry] of Object.entries(state.active)) {
        if (entry.at < now - lease) delete state.active[key];
      }
      const register = count && (previous?.view !== view);
      if (register) {
        if (!Object.hasOwn(state.pages,path) && Object.keys(state.pages).length >= 4000)
          return res.status(429).json({error:'Page count capacity reached'});
        state.total++;
        state.pages[path] = (state.pages[path] || 0) + 1;
      }
      if (!Object.hasOwn(state.active,session) && Object.keys(state.active).length >= 1400)
        return res.status(429).json({error:'Presence capacity reached'});
      const write = register || !previous || previous.path !== path || now - previous.at >= 45_000;
      if (write) {
        state.active[session] = { at:now, path, view };
        try {
          await put(object, JSON.stringify(state), {
            ...options, contentType:'application/json', addRandomSuffix:false,
            ...(record ? { allowOverwrite:true, ifMatch:record.blob.etag } : { allowOverwrite:false })
          });
        } catch (error) {
          // A simultaneous session may have changed or created the same object.
          if (error instanceof BlobPreconditionFailedError || (!record && /already exists/i.test(error.message))) continue;
          throw error;
        }
      }
      const active = Object.values(state.active);
      return res.status(200).json({
        siteOnline:active.length, pageOnline:active.filter(entry => entry.path === path).length,
        siteVisits:state.total, pageVisits:state.pages[path] || 0
      });
    }
  } catch (error) {
    console.error('Visitor storage request failed', error.name);
  }
  return res.status(503).json({error:'Visitor counts temporarily unavailable'});
}
