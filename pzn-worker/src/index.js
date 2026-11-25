import {
  loadConfig, canonicalPath, parseArms, SETTINGS, budgetMs,
} from './config.js';
import {
  cookies, visitorId, visitorCookie, identityKey, readSession, sessionCookie,
} from './session.js';
import { createBudget } from './clients.js';
import decide, { testParam } from './decide.js';
import {
  edgeRule, originPath, originHeaders, finish,
} from './origin.js';
import {
  pageHints, fragmentPaths, unwrapFragment, extendFragment, resolveTab, compose,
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

// the sidekick's preview panel on .page (or a local dev server) reads the trace cross-origin
const PANEL_ORIGIN = /^(https:\/\/[a-z0-9-]+--[a-z0-9-]+--[a-z0-9-]+\.aem\.page|http:\/\/localhost(:\d+)?)$/;

function withTrace(headers, trace, request) {
  headers.set('x-pzn-trace', JSON.stringify(trace));
  const from = request.headers.get('origin');
  if (from && PANEL_ORIGIN.test(from)) {
    headers.set('access-control-allow-origin', from);
    headers.set('access-control-expose-headers', 'x-pzn-trace');
  }
  headers.append('vary', 'origin');
}

const cdnType = (env) => (TAG_HEADER[env.BYO_CDN_TYPE] ? env.BYO_CDN_TYPE : 'cloudflare');

const unionTags = (...values) => [...new Set(values.flatMap((v) => String(v || '').split(',')).map((t) => t.trim()).filter(Boolean))].join(',');

// a page nobody personalizes goes to EDS untouched, so its own caching and redirects apply
function passthrough(request, url, origin, env) {
  const headers = new Headers(request.headers);
  headers.delete('host');
  Object.entries(originHeaders(url, env, cdnType(env)))
    .forEach(([name, value]) => headers.set(name, value));
  return fetch(new URL(originPath(url), origin), {
    method: request.method,
    headers,
    body: request.body,
    redirect: 'manual',
    // Cloudflare doesn't cache HTML by default; EDS's own cache-control then applies
    cf: isTesting(env) ? undefined : { cacheEverything: true },
  });
}

async function fetchPlain(origin, path, url, env) {
  const res = await fetch(`${origin}${path}.plain.html`, {
    headers: { 'accept-encoding': 'identity', ...originHeaders(url, env, cdnType(env)) },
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
      cltSeg: profile.cltSeg,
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
    const blocked = edgeRule(request, url);
    if (blocked) return blocked;

    const path = canonicalPath(url.pathname);
    // scripts, styles, media and sheets are never personalized, so only pages read the sheet
    const isPage = request.method === 'GET' && !/\.[a-z0-9]+$/i.test(url.pathname);
    // when each origin fetch finished, from the request's start, so the trace shows what EDS cost
    const at = {};
    const mark = (name) => (value) => { at[name] = Date.now() - started; return value; };
    const config = isPage ? await loadConfig(origin, env, {
      fresh: testing, headers: originHeaders(url, env, cdnType(env)),
    }).then(mark('sheet')) : null;
    const page = config?.pages.get(path);
    if (!page) {
      const res = finish(await passthrough(request, url, origin, env), url, {
        production: !testing,
      });
      const skipped = (!isPage && 'not-a-page') || (config ? 'path-not-personalized' : 'no-config');
      if (testing) withTrace(res.headers, { skipped }, request);
      return res;
    }

    // the query never changes a page, so it stays out of the cache key
    const shell = fetch(new URL(path, origin), {
      headers: originHeaders(url, env, cdnType(env)),
      redirect: 'manual',
      cf: sharedCache(env),
    });
    const plain = fetchPlain(origin, path, url, env).catch(() => null).then(mark('plain'));
    const noHints = { slots: new Map(), rows: [], values: [] };
    const hints = pageHints(async () => (await plain)?.html ?? null).catch(() => noHints);
    const slots = hints.then((h) => new Set([...h.slots.keys(), ...(h.rows.length ? ['tab'] : [])]));

    const jar = cookies(request.headers.get('cookie'));
    const vid = visitorId(jar, testing ? testParam(url, 'vid', 'vid') : null);
    const key = await identityKey(jar);
    // a test visitor named in the URL (the preview panel's) neither reads nor keeps a session, so
    // one preview never leaks into the next in the same browser
    const scripted = testing && Boolean(testParam(url, 'vid', 'vid'));
    const session = scripted ? null : await readSession(jar, env.PZN_SECRET, key);
    const userAgent = request.headers.get('user-agent') || 'Mozilla/5.0';
    const cf = request.cf || {};
    const budget = createBudget(budgetMs(env));

    let decision;
    try {
      decision = await decide({
        page,
        env,
        testing,
        budget,
        signals: config.signals,
        jar,
        url,
        geo: { country: cf.country, region: cf.regionCode },
        ip: (testing && testParam(url, 'ip', 'ip')) || request.headers.get('cf-connecting-ip'),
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
      consented: decision.consent?.has,
      region: decision.consent?.region,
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
      const paths = fragmentPaths(slot, name, decision.slots);
      const hit = await paths.reduce(async (found, fragment) => {
        if (await found) return found;
        const res = await fetchPlain(origin, fragment, url, env).catch(() => null);
        const part = res && unwrapFragment(res.html);
        const basePath = part?.meta.extends;
        const base = basePath?.startsWith('/') ? await fetchPlain(origin, basePath, url, env).catch(() => null) : null;
        if (!res || (basePath && !base)) {
          trace.missing = [...(trace.missing || []), res ? basePath : fragment];
          return null;
        }
        const built = base ? extendFragment(unwrapFragment(base.html), part) : part;
        return { fragment, ...built, tags: [res.tag, base?.tag] };
      }, null);
      if (!hit) return;
      inlined.set(name, { path: hit.fragment, html: hit.html, meta: hit.meta });
      tags.push(...hit.tags.filter(Boolean));
    }));
    const tab = resolveTab(pageInfo.rows, decision.slots.tab);
    if (tab) trace.tab = tab;

    mark('fragments')();
    const upstream = await shell.then(mark('page'));
    if (!(upstream.headers.get('content-type') || '').includes('text/html')) {
      return finish(upstream, url, { production: !testing });
    }

    // EDS sends a per-request CSP nonce as a header; inline scripts without it are refused
    const [, nonce] = /'nonce-([^']+)'/.exec(upstream.headers.get('content-security-policy') || '') || [];
    const decided = !decision.skipped && !decision.error;
    const out = compose(upstream, {
      inlined,
      decided,
      owned: page.owned,
      payload: decided ? payloadOf(decision, page) : null,
      tab,
      hints: pageInfo,
      nonce,
    });

    trace.totalMs = Date.now() - started;
    trace.at = at;
    const headers = new Headers(out.headers);
    if (testing) withTrace(headers, trace, request);
    // eslint-disable-next-line no-console
    console.log(JSON.stringify({ path, ...trace }));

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
      if (decision.persist && !scripted && decision.consent?.has && env.PZN_SECRET) {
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

    const res = new Response(out.body, { status: out.status, headers });
    return finish(res, url, { production: !testing });
  },
};
