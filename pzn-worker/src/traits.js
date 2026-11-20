import { decode } from './session.js';

const match = (text, name, chars = 'a-z0-9\\-') => (
  new RegExp(`${name}(?::|%3a)([${chars}]+)`).exec(text) || []
)[1];

/**
 * Reads RBC's `c-traits-list` cookie, which Conductrics Express writes from the
 * `conductrics_traits` dataLayer event. Only its EDS `ct-` traits count, not legacy pages' ones.
 * `<segment>-c` is a client; `<segment>` or `<segment>-p` a prospect (`-p`: from the engine).
 */
export function parseTraits(jar) {
  const raw = jar['c-traits-list'];
  if (!raw) return {};
  const text = `${raw} ${decode(raw)}`.toLowerCase();
  const traits = {
    pixo: match(text, 'ct-pixokgssecqf'),
    source: match(text, 'ct-segmentsource'),
    att1: match(text, 'ct-xvdyzsdaiclq', 'a-z0-9_\\-'),
    att2: match(text, 'ct-wgnedcqtaozb', 'a-z0-9_\\-'),
    cltSeg: match(text, 'ct-cltseg') === '1',
  };
  const value = match(text, 'ct-visitorsegment');
  if (value === 'help-me-choose') return { ...traits, helpMeChoose: true };
  // RBC writes `:null` when it clears a trait
  if (!value || value === 'null') return traits;

  const client = /^(.+)-c$/.exec(value);
  if (client) return { ...traits, segment: client[1], type: 'client' };

  return {
    ...traits,
    segment: value.replace(/-p$/, ''),
    type: 'prospect',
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
 * Every trait RBC's `c-traits-list` cookie holds, as Conductrics names them (`cust/` prefixed),
 * the later value winning and `:null` dropped.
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
  return [...merged.values()];
}
