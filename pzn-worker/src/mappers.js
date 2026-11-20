// how each page family reads the Rules Engine: `pba` for bank accounts, `homepage` for /personal

// a segment is its own audience, with underscores as in RBC's lob names: international_student
const audienceOf = (segment) => segment.replace(/-/g, '_');

const client = (segment, extra = {}) => {
  // RBC doesn't personalize for youth; analytics reports it as a no-personalization use case
  if (segment === 'youth') return { kind: 'generic', lob: 'generic', segment };
  const audience = audienceOf(segment);
  return {
    kind: 'client', lob: audience, audience, segment, vars: { segment }, ...extra,
  };
};

/** Prospect profile from a segment, wherever it came from (cookie or engine). */
export function prospect(segment, extra = {}) {
  if (!segment) return null;
  // the Prospect Engine's guess is a potential prospect; RBC's cookie names a confirmed one
  const group = extra.source === 'pe' ? 'potential' : 'prospect';
  return {
    kind: 'prospect', lob: 'prospect', audience: `${group}_${audienceOf(segment)}`, segment, vars: { segment }, ...extra,
  };
}

export const MAPPERS = {
  pba: {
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
    fromTraits(traits) {
      return traits.type === 'prospect'
        ? prospect(traits.segment, { source: traits.origin === 'pe' ? 'pe' : 'traits' })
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
            kind: 'client', lob: 'accounts', audience: audienceOf(secondary), segment: secondary, vars: { segment: secondary }, ...base,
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
    `ct-visitorsegment:${profile.segment}${suffix}`,
    (profile.kind === 'client' || profile.cltSeg) && 'ct-cltseg:1',
    source && `ct-segmentsource:${source}`,
    profile.pixo && `ct-pixokgssecqf:${profile.pixo}`,
    // the engine's attributes as RBC's cookie keeps them; a fresh answer goes out in modelTraits
    profile.att1 && `ct-xvdyzsdaiclq:${profile.att1}`,
    profile.att2 && `ct-wgnedcqtaozb:${profile.att2}`,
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
