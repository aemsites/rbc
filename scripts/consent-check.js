import { loadScript } from './aem.js';
import { createElement } from '../utils/dom.js';

const OT_DOMAIN_ID = '051ec25d-8edf-4043-a57e-af9e3a458709';
const OT_PRODUCTION_HOST = /(^|\.)rbcroyalbank\.com$/;
const HANDOFF_MAX_AGE_MS = 15000;

// The production domain script is bound to rbcroyalbank.com and writes its consent cookies with
// domain=.rbcroyalbank.com, which browsers reject on any other host (aem.page, aem.live,
// localhost). There consent never persists and the banner returns on every page. OneTrust's
// -test variant writes host-only cookies, so it is used everywhere except the production domain.
const OT_DOMAIN_SCRIPT = OT_PRODUCTION_HOST.test(window.location.hostname)
  ? OT_DOMAIN_ID
  : `${OT_DOMAIN_ID}-test`;

// OneTrust cookie category IDs
// 1 Essential, 2 Performance, 3 Personalization, 4 Advertising.
export const CONSENT_GROUPS = {
  analytics: '2',
  personalization: '3',
  marketing: '4',
};

let consentedLoaded = false;
let lastState;

function loadConsented() {
  if (consentedLoaded) return;
  consentedLoaded = true;
  import('./consented.js');
}

function onConsentUpdate(consented) {
  if (consented === lastState) return;
  lastState = consented;
  window.dispatchEvent(new CustomEvent('consent.update', { detail: { consented } }));
  if (consented) loadConsented();
}

// exact match per group, so group 3 is not satisfied by 13:1 or 23:1 (matches the whole token)
export function hasConsentGroup(groups, groupId = CONSENT_GROUPS.personalization) {
  return groups.split(',').some((group) => group.trim() === `${groupId}:1`);
}

// OneTrust persists its decision here, so returning visitors resolve without waiting for the SDK
export function groupsFromCookie() {
  const [, value] = document.cookie.match(/(?:^|;\s*)OptanonConsent=([^;]*)/) || [];
  if (!value) return null;
  try {
    return new URLSearchParams(decodeURIComponent(value)).get('groups');
  } catch (e) {
    return null;
  }
}

function validGroups(value) {
  if (!value) return null;
  const groups = value.split(',').map((group) => group.trim());
  if (!groups.every((group) => /^[1-4]:[01]$/.test(group))) return null;
  const categories = groups.map((group) => group.split(':')[0]);
  return new Set(categories).size === groups.length ? groups.join(',') : null;
}

function readHandoff(url) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch (error) {
    // eslint-disable-next-line no-console
    console.warn('Ignoring an invalid OneTrust consent handoff URL');
    return null;
  }
  const value = parsed.searchParams.get('_ot');
  // Raw groups remain a local QA override, never a persisted cross-domain handoff.
  if (!value || validGroups(value)) return null;
  const match = value.match(/^(\d+)-([^;]+)(?:;.*)?$/);
  const timestamp = match ? Number(match[1]) : NaN;
  const age = Date.now() - timestamp;
  const groups = match && validGroups(match[2]);
  if (!Number.isSafeInteger(timestamp) || age < 0 || age >= HANDOFF_MAX_AGE_MS || !groups) {
    // eslint-disable-next-line no-console
    console.warn('Ignoring an invalid or expired OneTrust consent handoff');
    return null;
  }
  return groups;
}

function referrerHandoff() {
  if (!document.referrer) return null;
  const referrer = new URL(document.referrer);
  if (!['http:', 'https:'].includes(referrer.protocol)) return null;
  const host = window.location.hostname;
  // EDS hosts share a public suffix, not a consent boundary.
  const trusted = OT_PRODUCTION_HOST.test(host)
    ? OT_PRODUCTION_HOST.test(referrer.hostname)
    : referrer.hostname === host;
  return trusted ? readHandoff(referrer.href) : null;
}

// ?consent=accept/decline lets QA/testing force a consent state without a real OneTrust
// cookie. Applies to every group (returns null when no override is present).
export function consentOverride() {
  const override = new URLSearchParams(window.location.search).get('consent');
  if (override === null) return null;
  return ['accept', 'true', '1', 'yes'].includes(override.toLowerCase());
}

let resolveOneTrustReady;
const oneTrustReady = new Promise((resolve) => { resolveOneTrustReady = resolve; });

const override = consentOverride();
const qaGroups = validGroups(new URLSearchParams(window.location.search).get('_ot'));
const carriedGroups = override === null && !qaGroups
  ? readHandoff(window.location.href) || referrerHandoff()
  : null;
let handoffAttempted = false;
let pendingOpen;
const hadAlertBoxClosed = /(?:^|;\s*)OptanonAlertBoxClosed=/.test(document.cookie);

// Keep legacy QA groups separate from validated, timestamped v6 transport values.
export function resolveGroups() {
  return qaGroups || (!handoffAttempted && carriedGroups) || groupsFromCookie();
}

if (carriedGroups && !hadAlertBoxClosed) {
  const now = Date.now();
  const expires = new Date(now + 365 * 24 * 60 * 60 * 1000).toUTCString();
  document.cookie = `OptanonAlertBoxClosed=${new Date(now).toISOString()}; expires=${expires}; path=/`;
}

function openPreferences() {
  if (typeof window.OneTrust?.ToggleInfoDisplay === 'function') {
    try {
      window.OneTrust.ToggleInfoDisplay();
    } catch (error) {
      // eslint-disable-next-line no-console
      console.error('OneTrust consent preferences could not be opened', error);
    }
  } else {
    // eslint-disable-next-line no-console
    console.warn('OneTrust.ToggleInfoDisplay is unavailable for cookie preferences');
  }
}

function recoverHandoff() {
  if (!hadAlertBoxClosed) {
    document.cookie = 'OptanonAlertBoxClosed=; max-age=0; path=/';
  }
  if (!groupsFromCookie() && !pendingOpen) openPreferences();
}

function decorateConsentBanner() {
  const banner = document.getElementById('onetrust-banner-sdk');
  if (!banner) return;
  banner.querySelectorAll('#onetrust-policy-text, .ot-b-addl-desc').forEach((text) => {
    text.setAttribute('tabindex', '0');
  });
  if (!banner.hasAttribute('role')) banner.setAttribute('role', 'region');
  if (banner.getAttribute('role') === 'region' && !banner.hasAttribute('aria-labelledby')) {
    const label = banner.getAttribute('aria-label');
    if (label) {
      // The SDK removes its aria-label on the first Tab; keep the landmark's name available.
      banner.append(createElement('span', { id: 'onetrust-banner-label', hidden: '' }, label));
      banner.setAttribute('aria-labelledby', 'onetrust-banner-label');
    }
  }
}

const existingWrapper = window.OptanonWrapper;
let handlingConsent = false;
window.OptanonWrapper = function optanonWrapper(...args) {
  if (handlingConsent) return;
  handlingConsent = true;
  try {
    if (carriedGroups && !handoffAttempted) {
      // A failed transfer must not overwrite a later choice made in the preference center.
      handoffAttempted = true;
      if (typeof window.OneTrust?.UpdateConsent === 'function') {
        try {
          window.OneTrust.UpdateConsent('Category', carriedGroups);
        } catch (error) {
          // eslint-disable-next-line no-console
          console.error('OneTrust consent handoff failed', error);
          recoverHandoff();
        }
      } else {
        // eslint-disable-next-line no-console
        console.warn('OneTrust.UpdateConsent is unavailable for the consent handoff');
        recoverHandoff();
      }
    }
    resolveOneTrustReady();
    const active = window.OnetrustActiveGroups || '';
    const consented = override ?? (qaGroups
      ? hasConsentGroup(qaGroups)
      : active.split(',').includes(CONSENT_GROUPS.personalization));
    onConsentUpdate(consented);
    if (typeof existingWrapper === 'function') existingWrapper.apply(this, args);
    decorateConsentBanner();
  } finally {
    handlingConsent = false;
  }
};

// Authors can't add OneTrust's .ot-sdk-show-settings class in DA, so a link to
// #cookie-settings opens the preference center instead.
document.addEventListener('click', (event) => {
  if (!event.target.closest?.('a[href$="#cookie-settings"]')) return;
  event.preventDefault();
  // repeat clicks before the SDK is ready would toggle the preference center open and shut
  if (pendingOpen) return;
  pendingOpen = oneTrustReady.then(() => {
    pendingOpen = undefined;
    openPreferences();
  });
});

if (override !== null) {
  onConsentUpdate(override);
} else {
  const groups = resolveGroups();
  if (groups) onConsentUpdate(hasConsentGroup(groups));
}

// Load OneTrust independently of delayed GTM so consent and handoffs resolve early.
// Returning visitors resolve from their cookie first; the SDK still serves the preference center.
loadScript('https://cdn.cookielaw.org/scripttemplates/otSDKStub.js', {
  async: '',
  'data-document-language': 'true',
  'data-domain-script': OT_DOMAIN_SCRIPT,
});
