const SESSION_COOKIE = 'pzn';
const VID_COOKIE = 'design_test_vid';
const VID_TTL = 2592000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[45][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export const decode = (raw) => {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
};

export const cookies = (header) => Object.fromEntries(
  (header || '').split(';').filter((pair) => pair.trim()).map((pair) => {
    const eq = pair.indexOf('=');
    return eq < 0 ? [pair.trim(), ''] : [pair.slice(0, eq).trim(), pair.slice(eq + 1)];
  }),
);

export function gaClientId(jar) {
  if (jar.gaClientID) return jar.gaClientID;
  const parts = (jar._ga || '').split('.');
  return parts.length >= 4 ? `${parts[2]}.${parts[3]}` : null;
}

export function visitorId(jar, override) {
  if (override && UUID.test(override)) return { uuid: override.toLowerCase(), isNew: false };
  const existing = jar[VID_COOKIE];
  if (existing && UUID.test(existing)) return { uuid: existing.toLowerCase(), isNew: false };
  return { uuid: crypto.randomUUID(), isNew: true };
}

const flags = (maxAge, secure) => `Path=/; Max-Age=${maxAge}; SameSite=Lax; HttpOnly${secure ? '; Secure' : ''}`;

export const visitorCookie = (uuid, secure) => `${VID_COOKIE}=${uuid}; ${flags(VID_TTL, secure)}`;

const b64url = (bytes) => btoa(String.fromCharCode(...bytes))
  .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

const fromB64url = (text) => Uint8Array.from(
  atob(text.replace(/-/g, '+').replace(/_/g, '/')),
  (c) => c.charCodeAt(0),
);

const encoder = new TextEncoder();

async function hmacKey(secret) {
  return crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}

/** A short digest of what the decision depends on, so new traits or a new GA id retire it. */
export async function identityKey(jar) {
  const basis = `${gaClientId(jar) || ''}|${decode(jar['c-traits-list'] || '')}`;
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(basis)));
  return b64url(digest.slice(0, 9));
}

/**
 * Reads the signed session; anything unsigned, expired or for another identity is ignored.
 * @returns {Promise<{profiles: object, arms: object}|null>}
 */
export async function readSession(jar, secret, key) {
  const raw = jar[SESSION_COOKIE];
  if (!secret || !raw) return null;
  const [body, sig] = raw.split('.');
  if (!body || !sig) return null;
  try {
    const ok = await crypto.subtle.verify('HMAC', await hmacKey(secret), fromB64url(sig), encoder.encode(body));
    if (!ok) return null;
    const data = JSON.parse(new TextDecoder().decode(fromB64url(body)));
    if (data.k !== key || !(data.e * 1000 > Date.now())) return null;
    return { profiles: data.p || {}, arms: data.a || {} };
  } catch {
    return null;
  }
}

export async function sessionCookie({
  secret, key, profiles, arms, ttl, secure,
}) {
  const body = b64url(encoder.encode(JSON.stringify({
    k: key, p: profiles, a: arms, e: Math.floor(Date.now() / 1000) + ttl,
  })));
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', await hmacKey(secret), encoder.encode(body)));
  return `${SESSION_COOKIE}=${body}.${b64url(sig)}; ${flags(ttl, secure)}`;
}
