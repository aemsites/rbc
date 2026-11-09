import { PROSPECT_LOBS } from './traits.js';

// how each page family reads the Rules Engine: `pba` for bank accounts, `homepage` for /personal

const clientLob = (segment) => {
  if (segment === 'student' || segment === 'international-student') return 'student';
  if (segment === 'newcomer' || segment === 'senior') return segment;
  if (segment === 'youth') return 'generic';
  return 'mass';
};

const client = (segment, extra = {}) => {
  const lob = clientLob(segment);
  if (lob === 'generic') return { kind: 'generic', lob, segment };
  return {
    kind: 'client', lob, audience: lob, segment, vars: { segment }, ...extra,
  };
};

/** Prospect profile from a segment, wherever it came from (cookie or engine). */
export function prospect(segment, extra = {}, lobs = PROSPECT_LOBS) {
  const lob = lobs[segment];
  if (!lob) return null;
  // the Prospect Engine's guess is a potential prospect; RBC's cookie names a confirmed one
  const audience = extra.source === 'pe' ? lob.replace(/^prospect_/, 'potential_') : lob;
  return {
    kind: 'prospect', lob: 'prospect', audience, segment, vars: { segment }, ...extra,
  };
}

const HOMEPAGE_PROSPECT_LOBS = { ...PROSPECT_LOBS, 'international-student': 'prospect_student' };

export const MAPPERS = {
  pba: {
    prospectLobs: PROSPECT_LOBS,
    /** The cookie RBC's own scripts write answers most repeat visitors without a Rules call. */
    fromTraits(traits) {
      if (traits.pixo === 'cards' || traits.pixo === 'savings') {
        return {
          kind: 'generic', lob: 'generic', source: 'traits', pixo: traits.pixo,
        };
      }
      const meta = {
        pixo: traits.pixo, att1: traits.att1, att2: traits.att2, cookieSource: traits.source,
      };
      if (traits.type === 'client' && traits.pixo === 'pba') {
        // the cookie holds the Rules Engine's earlier answer, so report it as one
        const model = { AGrQuIjdEunH: traits.segment, pIXOKGSsEcqf: traits.pixo };
        return client(traits.segment, { source: 'traits', model, ...meta });
      }
      if (traits.type === 'prospect') {
        return prospect(traits.segment, { source: traits.origin === 'pe' ? 'pe' : 'traits', ...meta });
      }
      return null;
    },
    /** null = no usable answer, so the prospect chain runs. */
    fromRules(data) {
      if (!data?.AGrQuIjdEunH || data.pIXOKGSsEcqf !== 'pba') return null;
      return client(data.AGrQuIjdEunH, { source: 'rules', pixo: 'pba', model: data });
    },
  },

  homepage: {
    prospectLobs: HOMEPAGE_PROSPECT_LOBS,
    fromTraits(traits) {
      return traits.type === 'prospect'
        ? prospect(traits.segment, { source: traits.origin === 'pe' ? 'pe' : 'traits' }, HOMEPAGE_PROSPECT_LOBS)
        : null;
    },
    fromRules(data) {
      if (!data) return null;
      const primary = data.HqHFUELLCdXm;
      const secondary = data.AGrQuIjdEunH || 'mass';
      const base = { source: 'rules', model: data };
      // an answer without the primary decision is RBC's "unexpected model output": default, no test
      if (!primary) {
        return {
          kind: 'client', lob: 'mass', invalid: true, ...base,
        };
      }
      if (primary === 'default') {
        if (secondary === 'youth') return { kind: 'generic', lob: 'generic', ...base };
        if (secondary !== 'mass') {
          return {
            kind: 'client', lob: 'accounts', audience: clientLob(secondary), segment: secondary, vars: { segment: secondary }, ...base,
          };
        }
        return {
          kind: 'client', lob: 'mass', audience: 'mass', segment: 'mass', vars: { segment: 'mass' }, ...base,
        };
      }
      if (primary === 'nba_investments') {
        return data.BeIHCgQcdhxs === 'fs'
          ? {
            kind: 'client', lob: primary, audience: primary, vars: {}, ...base,
          }
          : { kind: 'generic', lob: 'generic', ...base };
      }
      if (primary === 'nba_cards' && data.nba_cards) {
        const pid = String(data.nba_cards).slice(0, 3).toLowerCase();
        return {
          kind: 'client', lob: primary, audience: primary, vars: { pid }, ...base,
        };
      }
      if (primary === 'mortgageCategory' && data.mortgageCategory) {
        // the model says MMC_1; fragment names can't carry underscores
        const mmc = String(data.mortgageCategory).toLowerCase().replace(/_/g, '-');
        return {
          kind: 'client', lob: primary, audience: primary, vars: { mmc }, ...base,
        };
      }
      return {
        kind: 'client', lob: 'mass', invalid: true, ...base,
      };
    },
  },
};

/** The traits RBC sends Conductrics, so its reports and targeting keep working. */
export function conductricsTraits(profile) {
  if (!profile?.segment) return [];
  const suffix = profile.kind === 'client' ? '-c' : (profile.source === 'pe' && '-p') || '';
  const source = profile.source === 'pe' ? 'prospect' : profile.cookieSource;
  return [
    `visitorsegment:${profile.segment}${suffix}`,
    source && `segment-source:${source}`,
    profile.pixo && `pixokgssecqf:${profile.pixo}`,
    // the engine's attributes as RBC's cookie keeps them; a fresh answer goes out in modelTraits
    profile.att1 && `xvdyzsdaiclq:${profile.att1}`,
    profile.att2 && `wgnedcqtaozb:${profile.att2}`,
  ].filter(Boolean);
}

/**
 * The Rules Engine's and Prospect Engine's answers as traits, every field by its lowercased name,
 * so an agent can target `hqhfuellcdxm:nba_cards` or `xieyqfbtfmaz:mass` without a worker change.
 */
export function modelTraits(profile) {
  return Object.entries({ ...profile?.model, ...profile?.pe })
    .filter(([, value]) => ['string', 'number'].includes(typeof value) && value !== '')
    .map(([key, value]) => `${key.toLowerCase()}:${String(value).toLowerCase()}`);
}
