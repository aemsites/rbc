import {
  loadConfig, canonicalPath, parseArms, SETTINGS,
} from './config.js';
import {
  cookies, visitorId, visitorCookie, identityKey, readSession, sessionCookie,
} from './session.js';
import { createBudget } from './clients.js';
import decide from './decide.js';
import {
  pageHints, fragmentPath, unwrapFragment, resolveTab, compose,
} from './render.js';

const SHARED_TTL = 300;
const BOT = /bot|crawler|spider|gptbot|chatgpt-user|perplexity|claude-web|bingpreview/i;

// aem.live names its cache-tag header after the CDN in front of it; Cloudflare purges on Cache-Tag
const TAG_HEADER = {
  cloudflare: 'cache-tag',
  akamai: 'edge-cache-tag',
  fastly: 'surrogate-key',
};

// overrides and the trace header exist for testing; an unnamed deployment is production
const isTesting = (env) => Boolean(env.PZN_ENV) && env.PZN_ENV !== 'production';

// previews skip the shared cache so a sidekick preview shows through the worker straight away
const sharedCache = (env) => (isTesting(env)
  ? undefined
  : { cacheEverything: true, cacheTtl: SHARED_TTL });

// the sidekick palette reads the trace cross-origin
function withTrace(headers, trace) {
  headers.set('x-pzn-trace', JSON.stringify(trace));
  headers.set('access-control-allow-origin', '*');
  headers.set('access-control-expose-headers', 'x-pzn-trace');
}

const cdnType = (env) => (TAG_HEADER[env.BYO_CDN_TYPE] ? env.BYO_CDN_TYPE : 'cloudflare');

const originHeaders = (url, env) => ({
  'x-forwarded-host': url.host,
  'x-byo-cdn-type': cdnType(env),
  'x-push-invalidation': 'enabled',
});

const unionTags = (...values) => [...new Set(values.flatMap((v) => String(v || '').split(',')).map((t) => t.trim()).filter(Boolean))].join(',');

// a page nobody personalizes goes to EDS untouched, so its own caching and redirects apply
function passthrough(request, url, origin, env) {
  const headers = new Headers(request.headers);
  headers.delete('host');
  Object.entries(originHeaders(url, env)).forEach(([name, value]) => headers.set(name, value));
  return fetch(new URL(url.pathname + url.search, origin), {
    method: request.method,
    headers,
    body: request.body,
    redirect: 'manual',
  });
}

async function fetchPlain(origin, path, url, env) {
  const res = await fetch(`${origin}${path}.plain.html`, {
    headers: { 'accept-encoding': 'identity', ...originHeaders(url, env) },
    cf: sharedCache(env),
  });
  if (!res.ok) return null;
  return { html: await res.text(), tag: res.headers.get(TAG_HEADER[cdnType(env)]) || '' };
}

/** The compact decision the page's analytics read; never the raw Rules Engine response. */
function payloadOf(decision, page) {
  const { profile } = decision;
  return {
    mapper: page.family.mapper,
    consent: decision.consent,
    ga: decision.ga,
    rules: decision.rules,
    rulesInvalid: decision.rulesInvalid || undefined,
    pe: decision.pe,
    profile: profile && {
      kind: profile.kind,
      lob: profile.lob,
      segment: profile.segment,
      source: profile.source,
      cookieSource: profile.cookieSource,
      pixo: profile.pixo,
      att1: profile.att1,
      att2: profile.att2,
      model: profile.model,
      invalid: profile.invalid || undefined,
    },
    strategy: decision.strategy,
    experiments: decision.experiments,
    variants: decision.slots,
  };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = env.ORIGIN || 'http://localhost:3000';
    const started = Date.now();
    const testing = isTesting(env);
    const trace = {};

    const path = canonicalPath(url.pathname);
    const config = request.method === 'GET' ? await loadConfig(origin, env, testing) : null;
    const page = config?.pages.get(path);
    if (!page) {
      const res = await passthrough(request, url, origin, env);
      if (!testing) return res;
      const headers = new Headers(res.headers);
      withTrace(headers, { skipped: config ? 'path-not-personalized' : 'no-config' });
      return new Response(res.body, { status: res.status, headers });
    }

    const shell = fetch(new URL(path + url.search, origin), {
      headers: originHeaders(url, env),
      cf: sharedCache(env),
    });
    const plain = fetchPlain(origin, path, url, env).catch(() => null);
    const noHints = { slots: new Map(), rows: [], values: [] };
    const hints = pageHints(async () => (await plain)?.html ?? null).catch(() => noHints);
    const slots = hints.then((h) => new Set([...h.slots.keys(), ...(h.rows.length ? ['tab'] : [])]));

    const jar = cookies(request.headers.get('cookie'));
    const vid = visitorId(jar, testing ? url.searchParams.get('vid') : null);
    const key = await identityKey(jar);
    const session = await readSession(jar, env.PZN_SECRET, key);
    const userAgent = request.headers.get('user-agent') || 'Mozilla/5.0';
    const cf = request.cf || {};
    const budget = createBudget(SETTINGS.budgetMs);

    let decision;
    try {
      decision = await decide({
        page,
        env,
        testing,
        budget,
        jar,
        url,
        geo: { country: cf.country, region: cf.regionCode },
        ip: (testing && url.searchParams.get('ip')) || request.headers.get('cf-connecting-ip'),
        userAgent,
        isBot: Boolean(cf.botManagement?.verifiedBot) || BOT.test(userAgent),
        session,
        vid: vid.uuid,
        slots,
      });
    } catch (err) {
      decision = { error: `${err.name}: ${err.message}`, stages: budget.stages, slots: {} };
    }
    // the palette's "show variant": `?pzn-variant=hero:student` puts that fragment in that slot
    const forced = testing ? parseArms(url.searchParams.getAll('pzn-variant').join(',')) : new Map();
    if (forced.size) {
      decision.slots = { ...decision.slots, ...Object.fromEntries(forced) };
      decision.persist = false;
    }
    Object.assign(trace, {
      family: page.family.mapper,
      consent: decision.consent?.code,
      profile: decision.profile && `${decision.profile.kind}:${decision.profile.audience || decision.profile.segment || '-'}`,
      profileSource: decision.profileSource,
      stages: decision.stages,
      strategy: decision.strategy?.map((s) => `${s.agent}:${s.arm}:${s.action}`),
      experiments: decision.experiments?.map((e) => `${e.slot}:${e.agent}:${e.arm}:${e.status}`),
      variants: decision.slots,
      conductrics: decision.conductrics,
      skipped: decision.skipped,
      error: decision.error,
      decisionMs: Date.now() - started,
    });

    const pageInfo = await hints;
    const inlined = new Map();
    const tags = [];
    await Promise.all([...pageInfo.slots].map(async ([name, slot]) => {
      const variant = decision.slots[name] || decision.slots['*'];
      const fragment = fragmentPath(slot, variant);
      if (!fragment) return;
      const res = await fetchPlain(origin, fragment, url, env).catch(() => null);
      if (!res) {
        trace.missing = [...(trace.missing || []), fragment];
        return;
      }
      inlined.set(name, { path: fragment, ...unwrapFragment(res.html) });
      tags.push(res.tag);
    }));
    const tab = resolveTab(pageInfo.rows, decision.slots.tab);
    if (tab) trace.tab = tab;

    const upstream = await shell;
    if (!(upstream.headers.get('content-type') || '').includes('text/html')) return upstream;

    // EDS sends a per-request CSP nonce as a header; inline scripts without it are refused
    const [, nonce] = /'nonce-([^']+)'/.exec(upstream.headers.get('content-security-policy') || '') || [];
    const decided = !decision.skipped && !decision.error;
    const out = compose(upstream, {
      inlined,
      decided,
      payload: decided ? payloadOf(decision, page) : null,
      tab,
      hints: pageInfo,
      nonce,
    });

    trace.totalMs = Date.now() - started;
    const headers = new Headers(out.headers);
    if (testing) withTrace(headers, trace);
    // eslint-disable-next-line no-console
    else console.log(JSON.stringify({ path, ...trace }));

    // union so republishing an inlined fragment purges every page that inlined it
    const tagHeader = TAG_HEADER[cdnType(env)];
    const allTags = unionTags(upstream.headers.get(tagHeader), ...tags);
    if (allTags) headers.set(tagHeader, allTags);

    if (decided) {
      // varies by visitor, so no shared cache in front of this worker may keep it
      headers.set('cache-control', 'private, no-store');
      headers.delete('cdn-cache-control');
      headers.delete('surrogate-control');
      const secure = url.protocol === 'https:';
      if (vid.isNew) headers.append('set-cookie', visitorCookie(vid.uuid, secure));
      if (decision.persist && decision.consent?.has && env.PZN_SECRET) {
        headers.append('set-cookie', await sessionCookie({
          secret: env.PZN_SECRET,
          key,
          profiles: decision.profiles,
          arms: decision.arms,
          ttl: SETTINGS.sessionTtl,
          secure,
        }));
      }
    }

    return new Response(out.body, { status: out.status, headers });
  },
};
