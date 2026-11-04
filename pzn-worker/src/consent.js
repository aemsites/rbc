import { decode } from './session.js';

/**
 * OneTrust's personalization group decides; without its cookie, the visitor's region does.
 * Result codes follow RBC's Consent.pm so analytics read the same values.
 * @param {object} jar parsed cookies
 * @param {{country?: string, region?: string}} geo from request.cf
 * @param {Array<{country: string, region: string, allow: boolean}>} rules first match wins
 */
export default function consentFor(jar, geo, rules) {
  if (jar.OptanonConsent !== undefined) {
    const [, groups = ''] = /(?:^|&)groups=([^&;]*)/.exec(decode(jar.OptanonConsent)) || [];
    if (!groups) return { has: false, code: 'C02', source: 'onetrust' };
    const has = groups.split(',').some((entry) => entry.trim() === '3:1');
    return { has, code: '0', source: 'onetrust' };
  }

  const country = (geo.country || '').toUpperCase();
  const region = (geo.region || '').toUpperCase();
  if (!country) return { has: false, code: 'G01', source: 'none' };
  if (!region) {
    return {
      has: false, code: 'G02', source: 'geo', country,
    };
  }

  const rule = rules.find((r) => (r.country === '*' || r.country === country)
    && (r.region === '*' || r.region === region));
  return {
    has: Boolean(rule?.allow),
    code: '0',
    source: 'geo',
    country,
    region,
  };
}
