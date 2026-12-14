import { BlobNotFoundError, BlobPreconditionFailedError, get, head, put } from '@vercel/blob';

const blobObject = 'liveorca-traffic/aggregates-v1.json';
const blobOptions = { access: 'private' };
const redisKey = 'liveorca:visitors:state:v1';
const compareAndSet = `
  local current = redis.call('GET', KEYS[1]) or ''
  if current ~= ARGV[1] then return 0 end
  redis.call('SET', KEYS[1], ARGV[2])
  return 1
`;

// Last saved public aggregate from the original visitor service.
const baselineAt = '2026-12-01T14:08:38.489Z';
const baselinePages = { '/': 47 };

async function readBlobMetadata() {
  try {
    return await head(blobObject, blobOptions);
  } catch (error) {
    if (error instanceof BlobNotFoundError) return null;
    throw error;
  }
}

const blobStore = {
  async read(forWrite) {
    const metadata = forWrite ? await readBlobMetadata() : null;
    const blob = await get(blobObject, {
      ...blobOptions, useCache: false, headers: { 'Accept-Encoding': 'identity' },
    });
    if (forWrite && Boolean(metadata) !== Boolean(blob)) return { conflict: true };
    const state = blob ? await new Response(blob.stream).json() : null;
    return { state, metadata, blobEtag: blob?.blob.etag };
  },
  async write({ metadata, blobEtag }, state) {
    if (metadata && blobEtag !== metadata.etag) {
      const current = await readBlobMetadata();
      if (!metadata.etag || current?.etag !== metadata.etag) return false;
    }
    try {
      await put(blobObject, JSON.stringify(state), {
        ...blobOptions, contentType: 'application/json', addRandomSuffix: false,
        ...(metadata ? { allowOverwrite: true, ifMatch: metadata.etag } : { allowOverwrite: false }),
      });
      return true;
    } catch (error) {
      if (error instanceof BlobPreconditionFailedError ||
          (!metadata && /already exists/i.test(error.message))) return false;
      throw error;
    }
  },
  initialState() {
    return { total: 0, pages: {}, active: {} };
  },
};

function redisStore(urlValue, token) {
  const url = new URL(urlValue);
  if (url.protocol !== 'https:' || !url.hostname.endsWith('.upstash.io') ||
      url.username || url.password || url.pathname !== '/' || url.search || url.hash) {
    throw new Error('Invalid visitor Redis URL');
  }
  async function command(args) {
    const response = await fetch(url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(args),
      signal: AbortSignal.timeout(2500),
    });
    if (!response.ok) throw new Error('Visitor Redis request failed');
    const reply = await response.json();
    if (!Object.hasOwn(reply, 'result')) throw new Error('Invalid visitor Redis response');
    return reply.result;
  }
  return {
    async read() {
      const value = await command(['GET', redisKey]);
      if (value !== null && typeof value !== 'string') throw new Error('Invalid visitor state');
      const state = value === null ? null : JSON.parse(value);
      if (value !== null && (!state?.coverage || !Number.isSafeInteger(state.total))) {
        throw new Error('Invalid visitor state');
      }
      return { state, value };
    },
    async write({ value }, state) {
      const changed = await command(['EVAL', compareAndSet, 1, redisKey, value ?? '', JSON.stringify(state)]);
      if (changed !== 0 && changed !== 1) throw new Error('Invalid visitor write response');
      return changed === 1;
    },
    initialState(now) {
      return {
        total: 160, pages: { ...baselinePages }, active: {},
        coverage: { resumedAt: new Date(now).toISOString(), baselineAt },
      };
    },
  };
}

export function visitorStorage(env) {
  // Marketplace Redis connections use the KV_* names.
  const url = env.UPSTASH_REDIS_REST_URL ?? env.KV_REST_API_URL;
  const token = env.UPSTASH_REDIS_REST_TOKEN ?? env.KV_REST_API_TOKEN;
  if (url && token) return redisStore(url, token);
  if (url || token) throw new Error('Incomplete visitor Redis configuration');
  return env.BLOB_READ_WRITE_TOKEN ? blobStore : null;
}

export function visitorCoverage(state, path) {
  if (!state?.coverage) return {};
  return {
    coverage: {
      resumedAt: state.coverage.resumedAt,
      baselineAt: state.coverage.baselineAt,
      pageHasBaseline: Object.hasOwn(baselinePages, path),
    },
  };
}
