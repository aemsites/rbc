// RBC's GA4 events for server-side personalization, from the worker's `window.pzn` decision.

const CLIENT_SEGMENTS = ['student', 'mass', 'newcomer', 'senior'];
const FAILED = (status) => ['timeout', 'budget', 'exception'].includes(status);

/** Queued until GTM has pushed the page context, the same way the account selector does. */
function push(event) {
  window.dataLayer = window.dataLayer || [];
  if (window.rbcDataLayerReady) window.dataLayer.push(event);
  else (window.rbcDataLayerQueue = window.rbcDataLayerQueue || []).push(event);
}

const track = (details) => push({ event: 'track', details: `track - ${details}` });
const error = (details) => push({ event: 'error_generic', details: `error_generic - ${details}` });

const modelResult = (details, output, status) => push({
  event: 'model_result',
  details: `model_result - ${details}`,
  model_output: output,
  model_status: status,
});

const statusOf = (arm) => (!arm || arm === 'A' ? 'control' : 'treatment');

function impression({ agent, arm, item = [] }) {
  const [policy, agentName, armName] = item;
  push({
    event: 'experience_impression',
    exp_variant_string: `conductrics-${agent}-${arm}`,
    conductrics_agent_code: agent,
    conductrics_variation_code: arm,
    conductrics_selection_policy: policy || 'f',
    conductrics_agent_name: agentName || agent,
    conductrics_variation_name: armName || arm,
  });
}

function bankAccounts(pzn) {
  const {
    consent = {}, ga, rules, pe, profile = {}, strategy = [], experiments = [],
  } = pzn;
  const { has } = consent;

  if (consent.code === 'G02') error('server-side - cdn geo region indeterminate - personalization suppressed');
  else if (['C01', 'C02', 'G01'].includes(consent.code)) error('server-side - error consent preferences not found');
  else if (consent.code === '0') track(`server-side - personalization ${has ? 'granted' : 'prohibited'}`);

  if (has && ga === 'GA01') error('server-side - error extracting ga client id');
  else if (has && ga === '0') track('server-side - retrieved ga client id');

  if (FAILED(rules)) error('server-side - rules engine fetch call timed out');
  else if (/^http_/.test(rules || '')) error('server-side - rules engine error fetching data');
  else if (rules === 'null') track('server-side - rules engine returned null');

  if (pe === 'timeout' || pe === 'budget') error('server-side - prospect engine fetch call timed out');
  else if (pe === 'no_segment') track('server-side - prospect engine returned no segment');
  else if (pe === 'private_ip') track('server-side - prospect engine skipped - private ip');
  else if (pe && pe !== 'ok') error(`server-side - prospect engine no response - ${pe}`);

  if ([...strategy, ...experiments].some((e) => FAILED(e.status))) {
    error('server-side - conductrics fetch call timed out');
  }

  const main = experiments.find((e) => e.slot !== 'tiles');
  const tiles = experiments.find((e) => e.slot === 'tiles');

  if (has && profile.kind === 'client' && CLIENT_SEGMENTS.includes(profile.segment)) {
    const status = statusOf(main?.arm);
    push({ event: 'cltSeg', cltSeg: 1 });
    push({ event: 'segmentSource', segmentSource: 'direct' });
    push({ event: 'visitorSegment', visitorSegment: `${profile.segment}-c` });
    push({ event: 'pIXOKGSsEcqf', pIXOKGSsEcqf: profile.pixo });
    modelResult('client - pba - ucp - segment - AGrQuIjdEunH', profile.segment, status);
    modelResult('client - pba - ucp - category - pIXOKGSsEcqf', profile.pixo, status);
  }

  if (has && profile.kind === 'prospect' && profile.segment) {
    const status = statusOf((tiles || main)?.arm);
    const fromEngine = profile.source === 'pe';
    push({ event: 'segmentSource', segmentSource: fromEngine ? 'prospect' : (profile.cookieSource || 'prospect') });
    push({ event: 'visitorSegment', visitorSegment: `${profile.segment}${fromEngine ? '-p' : ''}` });
    modelResult('prospect - pba - pe - segment - xieyqfbtfmAZ', profile.segment, status);
    if (profile.att1) {
      push({ event: 'xVDyzSDAiclQ', xVDyzSDAiclQ: profile.att1 });
      modelResult('prospect - pba - pe - attribute - xVDyzSDAiclQ', profile.att1, status);
    }
    if (profile.att2) {
      push({ event: 'WgneDCQtAOzb', WgneDCQtAOzb: profile.att2 });
      modelResult('prospect - pba - pe - attribute - xVDyzSDAiclQ', profile.att2, status);
    }
    if (!tiles && CLIENT_SEGMENTS.includes(profile.segment)) {
      track(`server-side - prospect tile experiment unavailable - ${profile.segment}`);
    }
  }

  strategy.forEach(impression);
  if (!has) return;
  experiments.forEach((e) => {
    if (e.status === 'no_selection') track(`server-side - conductrics returned no selection - ${e.agent}`);
    else if (!FAILED(e.status)) impression(e);
  });
}

function homepage(pzn) {
  const {
    consent = {}, ga, rules, rulesInvalid, profile = {}, strategy = [], experiments = [],
  } = pzn;
  track(`homepage - personalization ${consent.has ? 'granted' : 'prohibited'}`);
  strategy.forEach(impression);
  if (!consent.has) return;

  if (FAILED(rules)) {
    error('homepage - rules engine fetch call timed out');
    return;
  }
  const main = experiments[0];
  if (main && FAILED(main.status)) {
    error('homepage - conductrics api call timed out after 2 seconds');
    return;
  }
  if (ga !== '0') {
    error('error reading ga client id from cookies');
    return;
  }
  track('homepage - retrieved ga client id from cookies');
  if (rules === 'null') track('rules engine returned null');
  if (rulesInvalid || profile.invalid) error('homepage - rules engine returned unexpected model output');
  if (main && !FAILED(main.status) && main.status !== 'no_selection') impression(main);

  if (profile.kind === 'generic') {
    track('no personalization use-case');
    if (profile.model?.AGrQuIjdEunH !== 'youth') track('homepage - generic experience');
    return;
  }
  if (profile.kind !== 'client' || profile.invalid) return;

  const status = statusOf(main?.arm);
  const model = profile.model || {};
  push({ event: 'cltSeg', cltSeg: 1 });
  push({ event: 'segmentSource', segmentSource: 'direct' });
  if (profile.lob === 'nba_cards') {
    modelResult('client - cards - ucp - nba_cards - HqHFUELLCdXm', String(model.nba_cards || '').slice(0, 3), status);
  } else if (profile.lob === 'nba_investments') {
    const product = model.nba_investments?.platform_product || model.nba_investments?.platformProduct || '';
    const [, recommended = ''] = /([A-Z]{2}_[A-Z]{4,6})/.exec(product) || [];
    modelResult('client - psi - ucp - nba_psi - platform_product - HqHFUELLCdXm', recommended, status);
    if (recommended.startsWith('DI_')) modelResult('client - psi - ucp - di - BeIHCgQcdhxs', model.BeIHCgQcdhxs, status);
  } else if (profile.lob === 'mortgageCategory') {
    modelResult('client - hef - ucp - mortgage_renewal - HqHFUELLCdXm', model.mortgageCategory, status);
  } else {
    const segment = profile.lob === 'accounts' ? profile.segment : 'mass';
    if (main?.arm === 'B') {
      push({ event: 'pIXOKGSsEcqf', pIXOKGSsEcqf: 'pba' });
      push({ event: 'visitorSegment', visitorSegment: `${segment}-c` });
    }
    modelResult('client - pba - ucp - hp_exp - HqHFUELLCdXm', 'default', status);
    modelResult('client - pba - ucp - segment - AGrQuIjdEunH', segment, status);
  }
}

/** Fires once per page, from the decision the edge worker made for it. */
export default function reportDecision(pzn = window.pzn) {
  if (!pzn) return;
  if (pzn.mapper === 'homepage') homepage(pzn);
  else if (pzn.mapper === 'pba') bankAccounts(pzn);
  // lets Conductrics Express re-evaluate its view-state agents now the edge decision is known
  window.dispatchEvent(new CustomEvent('ConductricsStateChange', { detail: 'vs-B0tPAW0Jq6' }));
}
