import { decode } from './session.js';

// RBC's prospect segments and the Conductrics lob each one is tested under
export const PROSPECT_LOBS = {
  'international-student': 'prospect_international_student',
  student: 'prospect_student',
  newcomer: 'prospect_newcomer',
  senior: 'prospect_senior',
  mass: 'prospect_mass',
};

const match = (text, name, chars = 'a-z0-9\\-') => (
  new RegExp(`${name}(?::|%3a)([${chars}]+)`).exec(text) || []
)[1];

/**
 * Reads RBC's `c-traits-list` cookie, which its own scripts write from earlier decisions.
 * `<segment>-c` is a client; `<segment>` or `<segment>-p` a prospect (`-p`: from the engine).
 */
export function parseTraits(jar) {
  const raw = jar['c-traits-list'];
  if (!raw) return {};
  const text = `${raw} ${decode(raw)}`.toLowerCase();
  const traits = {
    pixo: match(text, 'pixokgssecqf'),
    source: match(text, 'segment-source'),
    att1: match(text, 'xvdyzsdaiclq', 'a-z0-9_\\-'),
    att2: match(text, 'wgnedcqtaozb', 'a-z0-9_\\-'),
  };
  const value = match(text, 'visitorsegment');
  if (value === 'help-me-choose') return { ...traits, helpMeChoose: true };
  if (!value) return traits;

  const client = /^(.+)-c$/.exec(value);
  if (client) return { ...traits, segment: client[1], type: 'client' };

  const segment = value.replace(/-p$/, '');
  if (!PROSPECT_LOBS[segment]) return traits;
  return {
    ...traits,
    segment,
    type: 'prospect',
    lob: PROSPECT_LOBS[segment],
    origin: value.endsWith('-p') ? 'pe' : undefined,
  };
}

/** Turns the URL into the Prospect Engine's indicator flags, per the `signals` tab. */
export function signalsFor(url, signals) {
  const path = url.pathname.toLowerCase();
  const campaign = (url.searchParams.get('utm_campaign') || '').toLowerCase();
  const flags = { campaignInd: 0, studentInd: 0, newcomerInd: 0 };
  signals.forEach(({
    source, keyword, kind, value,
  }) => {
    const haystack = source === 'path' ? path : campaign;
    if (!haystack.includes(keyword)) return;
    if (kind === 'trait') flags.campaignInd = 1;
    else flags[`${value}Ind`] = 1;
  });
  return flags;
}

/**
 * Every trait the visitor's cookies hold, as Conductrics names them: RBC's `c-traits-list`
 * (`cust/` prefixed) and our `pzn-traits`, the newer value winning and `:null` dropped.
 */
export function cookieTraits(jar) {
  const merged = new Map();
  const add = (trait) => {
    const [name, ...rest] = trait.split(':');
    if (rest.join(':') === 'null') merged.delete(name);
    else merged.set(name, trait);
  };
  const split = (raw) => (raw ? decode(raw).split(',').map((t) => t.trim()).filter(Boolean) : []);
  split(jar['c-traits-list']).forEach((t) => add(`cust/${t}`));
  split(jar['pzn-traits']).forEach(add);
  return [...merged.values()];
}
