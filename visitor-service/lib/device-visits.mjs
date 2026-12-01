import { createHash } from 'node:crypto';

export const deviceClasses = ['phone', 'desktop', 'tablet', 'unknown'];
export const canonicalOrigin = 'https://liveorca.com';
export const visitTimeout = 30 * 60 * 1000;
export const reportZone = 'America/New_York';
const dayFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: reportZone, year: 'numeric', month: '2-digit', day: '2-digit',
});
const retainedDays = 90;
const refreshInterval = 45_000;
const seenCapacity = 10_000;
const bodyPath = /^\/cynthiacetus-body(?:-de|-el|-zh)?$/;

function reportDay(time) {
  const parts = Object.fromEntries(dayFormatter.formatToParts(time).map(part => [part.type, part.value]));
  return parts.year + '-' + parts.month + '-' + parts.day;
}

function firstRetainedDay(now) {
  const currentDay = Date.parse(reportDay(now) + 'T00:00:00.000Z');
  return new Date(currentDay - (retainedDays - 1) * 86400000).toISOString().slice(0, 10);
}

function newTally() {
  return Object.fromEntries(deviceClasses.map(device => [device, 0]));
}

function newScope() {
  return { startedAt: null, total: newTally(), days: {} };
}

function newDeviceState() {
  return { seen: {}, scopes: { site: newScope(), cynthiacetus: newScope() } };
}

function addVisit(scope, device, now) {
  const day = reportDay(now);
  scope.startedAt ??= new Date(now).toISOString();
  scope.total[device]++;
  scope.days[day] ??= newTally();
  scope.days[day][device]++;
  const cutoff = firstRetainedDay(now);
  for (const date of Object.keys(scope.days)) {
    if (date < cutoff) delete scope.days[date];
  }
}

export function recordDeviceVisit(state, { visit, device, origin, path, now }) {
  if (origin !== canonicalOrigin || !visit || !deviceClasses.includes(device)) return false;
  state.deviceVisits ??= newDeviceState();
  const { seen, scopes } = state.deviceVisits;
  const key = createHash('sha256').update('liveorca-browser-visit-v1:').update(visit).digest('hex');
  for (const [digest, entry] of Object.entries(seen)) {
    if (now - entry.at >= visitTimeout + refreshInterval) delete seen[digest];
  }
  const current = seen[key];
  const exhibit = bodyPath.test(path);

  if (!current) {
    if (Object.keys(seen).length >= seenCapacity) return false;
    addVisit(scopes.site, device, now);
    if (exhibit) addVisit(scopes.cynthiacetus, device, now);
    seen[key] = { at: now, device, exhibit };
    return true;
  }
  if (exhibit && !current.exhibit) {
    addVisit(scopes.cynthiacetus, current.device, now);
    current.exhibit = true;
    current.at = now;
    return true;
  }
  if (now - current.at < refreshInterval) return false;
  current.at = now;
  return true;
}

function aggregateScope(scope, now) {
  const days = scope?.days ?? {};
  const cutoff = firstRetainedDay(now);
  return {
    firstObservedAt: scope?.startedAt ?? null,
    sinceFirstObservation: Object.fromEntries(deviceClasses.map(device => [device, scope?.total?.[device] ?? 0])),
    daily: Object.keys(days).filter(day => day >= cutoff).sort().map(day => ({
      date: day,
      ...Object.fromEntries(deviceClasses.map(device => [device, days[day][device] ?? 0])),
    })),
  };
}

export function deviceReport(state, now) {
  const scopes = state?.deviceVisits?.scopes;
  return {
    version: 1,
    asOf: new Date(now).toISOString(),
    firstPartyOrigin: canonicalOrigin,
    timeZone: reportZone,
    periodDay: reportDay(now),
    retainedCalendarDays: retainedDays,
    inactivityMinutes: visitTimeout / 60000,
    deviceClasses,
    scopeDefinitions: {
      site: 'Top-level pages served from the canonical LiveOrca origin that load the measurement script.',
      cynthiacetus: 'The four Cynthiacetus full-body language routes. This subset is included in site totals.',
    },
    metric: 'Browser-session starts per scope, using 30 minutes without an observed visible-page heartbeat to start a new session. A visit spanning midnight is counted once for each scope it first reaches.',
    legacy: {
      measure: 'Cumulative page views across previously participating hosts. These counts cannot be split by device or used as distinct visits.',
      allHostsPageViews: state?.total ?? 0,
      allHostsRootRouteViews: state?.pages?.['/'] ?? 0,
    },
    site: aggregateScope(scopes?.site, now),
    cynthiacetus: aggregateScope(scopes?.cynthiacetus, now),
  };
}
