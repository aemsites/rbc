const PRIVATE_IP = /^(?:10\.|127\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.|::1$|f[cd])/i;

/**
 * One deadline for the whole decision; every call gets what is left of it.
 * `stages` records each call's outcome and duration for the trace and the log.
 */
export function createBudget(ms, now = Date.now) {
  const deadline = now() + ms;
  const stages = [];
  return {
    stages,
    remaining: () => deadline - now(),
    async call(name, fn) {
      const left = deadline - now();
      if (left <= 0) {
        stages.push({ name, status: 'budget', ms: 0 });
        return { status: 'budget' };
      }
      const started = now();
      let result;
      try {
        result = await fn(AbortSignal.timeout(left));
      } catch (err) {
        result = { status: err.name === 'TimeoutError' || err.name === 'AbortError' ? 'timeout' : 'exception' };
      }
      const stage = { name, status: result.status, ms: now() - started };
      stages.push(result.detail ? { ...stage, detail: result.detail } : stage);
      return result;
    },
  };
}

/** Statuses that mean the decision is incomplete and must not be remembered. */
export const FAILED = (status) => ['budget', 'timeout', 'exception'].includes(status) || /^http_/.test(status);

/**
 * A refused call, with what refused it: the responding server and, from an Akamai block page,
 * its reference number (RBC looks it up in Akamai), else the start of the body.
 */
async function refused(res) {
  // Akamai's page writes the reference with entities: Reference&#32;&#35;18&#46;…
  const text = (await res.text().catch(() => '')).replace(/&#(\d+);/g, (_, n) => String.fromCharCode(n));
  const reference = /Reference\s*#?\s*([0-9a-f.]+)/i.exec(text)?.[1];
  const detail = [
    res.headers.get('server'),
    reference ? `ref ${reference}` : text.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120),
  ].filter(Boolean).join(' · ');
  return { status: `http_${res.status}`, ...(detail && { detail }) };
}

async function readJson(res) {
  const text = await res.text();
  if (text === 'null' || text === '') return null;
  return JSON.parse(text);
}

export function rulesEngine(env, budget, { gaClientId, decisionLogic, userAgent }) {
  return budget.call('rules', async (signal) => {
    const res = await fetch(env.RULES_URL, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...(env.RULES_KEY ? { authorization: env.RULES_KEY } : {}),
        'user-agent': userAgent,
      },
      body: JSON.stringify({ gaClientId, decisionLogic }),
      signal,
    });
    if (!res.ok) return refused(res);
    const data = await readJson(res);
    return data ? { status: 'ok', data } : { status: 'null' };
  });
}

export function prospectEngine(env, budget, { ip, signals }) {
  if (!env.PROSPECT_ENGINE_URL) return { status: 'no_url' };
  if (!ip) return { status: 'no_ip' };
  // the engine has nothing on private addresses, so don't spend the budget asking
  if (PRIVATE_IP.test(ip)) return { status: 'private_ip' };
  return budget.call('prospect-engine', async (signal) => {
    const res = await fetch(env.PROSPECT_ENGINE_URL, {
      method: 'POST',
      // no Origin: the engine refuses browser origins other than www, and this is no browser
      headers: {
        'content-type': 'application/json',
        ...(env.PE_KEY ? { 'x-pzn-key': env.PE_KEY } : {}),
      },
      body: JSON.stringify({ ipAddress: ip, ...signals }),
      signal,
    });
    if (!res.ok) return refused(res);
    let data;
    try {
      data = await readJson(res);
    } catch {
      return { status: 'bad_json' };
    }
    return data?.xieyqfbtfmAZ ? { status: 'ok', data } : { status: 'no_segment' };
  });
}

/**
 * Asks Conductrics for several agents at once. Agents only answer on the deploy target they
 * are attached to, so every agent the sheet names must be on RBC's server-side one.
 * @returns {Promise<{status: string, sels?: object, items?: object, raw?: object[]}>} `items`
 *   holds each agent's reporting names (`ext.cdl`), which experience_impression needs
 */
export function conductrics(env, budget, {
  vid, agents, traits, qa, loc,
}) {
  return budget.call('conductrics', async (signal) => {
    const params = new URLSearchParams({ session: vid, vid });
    if (qa) params.set('qa', 'true');
    if (loc) params.set('loc', loc);
    const res = await fetch(`${env.CONDUCTRICS_URL}&${params}`, {
      method: 'POST',
      headers: { 'content-type': 'text/plain' },
      body: JSON.stringify({
        commands: agents.map((a) => ({ a })),
        ...(traits.length ? { traits } : {}),
      }),
      signal,
    });
    if (!res.ok) return refused(res);
    const body = await readJson(res);
    const data = body?.data || body || {};
    const items = {};
    (data.ext?.cdl || []).forEach(({ item }) => {
      if (item?.a) {
        items[item.a] = {
          p: item.p, a_name: item.a_name, c_name: item.c_name,
        };
      }
    });
    // Conductrics' per-agent outcome (`p` policy, `s` status) explains a missing selection
    const raw = (data.items || []).map(({
      a, c, p, s,
    }) => ({
      a, c, p, s,
    }));
    // Conductrics explains a request-wide miss (e.g. agents not attached) only in its log
    const log = [data.log, body?.log].flat().filter(Boolean);
    if (log.length) raw.push({ log });
    return {
      status: 'ok', sels: data.sels || {}, items, raw,
    };
  });
}
