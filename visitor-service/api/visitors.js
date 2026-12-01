import { BlobNotFoundError, BlobPreconditionFailedError, get, head, put } from '@vercel/blob';
import { deviceClasses, deviceReport, recordDeviceVisit } from '../lib/device-visits.mjs';

const origins = new Set([
  'https://liveorca.com', 'https://www.liveorca.com', 'https://live-orca.vercel.app',
  'https://eliguli.vercel.app', 'https://eliguli712.github.io',
  'https://vrontiki-cynth.vercel.app', 'https://moling-atlas-mobile.vercel.app'
]);
const lease = 150_000;
const object = 'liveorca-traffic/aggregates-v1.json';
const id = /^[0-9a-f]{32}$/;
const storageOptions = { access: 'private' };
const pathPattern = /^\/(?:[a-z0-9_-]+\/)*[a-z0-9_-]*$/i;

async function readMetadata(options) {
  try {
    return await head(object, options);
  } catch (error) {
    if (error instanceof BlobNotFoundError) return null;
    throw error;
  }
}

function readState() {
  return get(object, {
    ...storageOptions, useCache: false, headers: { 'Accept-Encoding': 'identity' },
  });
}

async function aggregate(res) {
  if (!process.env.BLOB_READ_WRITE_TOKEN) return res.status(503).json({ error: 'Visitor storage unavailable' });
  try {
    const record = await readState();
    const state = record ? await new Response(record.stream).json() : null;
    return res.status(200).json(deviceReport(state, Date.now()));
  } catch (error) {
    console.error('Visitor report read failed', error.constructor?.name || error.name);
    return res.status(503).json({ error: 'Visitor counts temporarily unavailable' });
  }
}

function counts(state, path, registered) {
  const active = Object.values(state.active);
  return {
    siteOnline: active.length,
    pageOnline: active.filter(entry => entry.path === path).length,
    siteVisits: state.total,
    pageVisits: state.pages[path] || 0,
    registered
  };
}

function waitToRetry(attempt) {
  const spread = 20 * 2 ** attempt;
  return new Promise(resolve => setTimeout(resolve, spread + Math.random() * spread));
}

export default async function handler(req, res) {
  const origin = req.headers.origin;
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Vary', 'Origin');
  if (origins.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  }
  if (req.method === 'OPTIONS') return res.status(origins.has(origin) ? 204 : 403).end();
  if (req.method === 'GET') return aggregate(res);
  if (req.method !== 'POST') return res.status(405).json({error:'Method not allowed'});
  if (!origins.has(origin)) return res.status(403).json({error:'Origin unavailable'});
  if (Number(req.headers['content-length']) > 1024) return res.status(413).end();
  const { path, session, view, count, visit, device } = req.body || {};
  if (typeof path !== 'string' || path.length > 170 || !pathPattern.test(path) ||
      typeof session !== 'string' || !id.test(session) || typeof view !== 'string' || !id.test(view) ||
      typeof count !== 'boolean') return res.status(400).json({error:'Invalid visitor update'});
  if (visit !== undefined && (typeof visit !== 'string' || !id.test(visit) || !deviceClasses.includes(device))) {
    return res.status(400).json({error:'Invalid device visit update'});
  }
  if (!process.env.BLOB_READ_WRITE_TOKEN) return res.status(503).json({error:'Visitor storage unavailable'});
  const options = storageOptions;
  const now = Date.now();
  let snapshot;
  try {
    for (let attempt = 0; attempt < 4; attempt++) {
      // Read the storage API's ETag before the uncached body. CDN responses may
      // use weak or encoding-specific ETags that the write API will reject.
      const metadata = await readMetadata(options);
      const record = await readState();
      if (Boolean(metadata) !== Boolean(record)) {
        await waitToRetry(attempt);
        continue;
      }
      const state = record ? await new Response(record.stream).json() : { total:0, pages:{}, active:{} };
      const previous = state.active[session];
      for (const [key, entry] of Object.entries(state.active)) {
        if (entry.at < now - lease) delete state.active[key];
      }
      const deviceChanged = recordDeviceVisit(state, {visit, device, origin, path, now});
      const register = count && (previous?.view !== view);
      if (record) snapshot = counts(state, path, !register);
      const write = register || deviceChanged || !previous || previous.path !== path || now - previous.at >= 45_000;
      if (!write) return res.status(200).json(snapshot);

      if (metadata && record.blob.etag !== metadata.etag) {
        const current = await readMetadata(options);
        if (!metadata.etag || current?.etag !== metadata.etag) {
          await waitToRetry(attempt);
          continue;
        }
      }
      if (register) {
        if (!Object.hasOwn(state.pages,path) && Object.keys(state.pages).length >= 4000)
          return res.status(429).json({error:'Page count capacity reached'});
        state.total++;
        state.pages[path] = (state.pages[path] || 0) + 1;
      }
      if (!Object.hasOwn(state.active,session) && Object.keys(state.active).length >= 1400)
        return res.status(429).json({error:'Presence capacity reached'});
      state.active[session] = { at:now, path, view };
      try {
        await put(object, JSON.stringify(state), {
          ...options, contentType:'application/json', addRandomSuffix:false,
          ...(metadata ? { allowOverwrite:true, ifMatch:metadata.etag } : { allowOverwrite:false })
        });
      } catch (error) {
        if (error instanceof BlobPreconditionFailedError || (!metadata && /already exists/i.test(error.message))) {
          await waitToRetry(attempt);
          continue;
        }
        throw error;
      }
      return res.status(200).json(counts(state, path, true));
    }
    console.warn('Visitor storage contention');
  } catch (error) {
    console.error('Visitor storage request failed', error.constructor?.name || error.name);
  }
  if (snapshot) return res.status(200).json(snapshot);
  return res.status(503).json({error:'Visitor counts temporarily unavailable'});
}
