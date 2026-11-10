import { loadScript } from './aem.js';
import { initEcommerce } from './ecommerce-analytics.js';

const GTM_ID = 'GTM-M9MNZZ9D';
// V6's exact domain list is for analytics classification, not navigation or security.
const RBC_MANAGED_HOSTS = new Set([
  'www.rbcroyalbank.com',
  'www1.royalbank.com',
  'secure.royalbank.com',
  'omni.royalbank.com',
  'www.rbc.com',
  'decouverte.rbcbanqueroyale.com',
  'www.avionrewards.com',
  'www.rbcdirectinvesting.com',
  'booktravel.avionrewards.com',
  'public.rbcroyalbank.com',
  'jobs.rbc.com',
  'catalog.rbcrewards.com',
  'www6.rbc.com',
  'apps.royalbank.com',
  'maps.rbcroyalbank.com',
  'avionrewards.com',
  'ppl-reader.fg.rbc.com',
  'caribbean.rbcroyalbank.com',
  'isso01.fg.rbc.com',
  'rbcpcb.lightning.force.com',
  'rbcroyalbank.com',
  'www.rbcplacementsendirect.com',
  'www.rbcinvestease.com',
  'www.rbcroyalbank.comhttps',
  'sso03.rbcroyalbank.com',
  'www.rbcbanqueroyale.com',
  'auth.avionrewards.com',
  'discover.rbcroyalbank.com',
  'app2.rbcpayedge.com',
  'ssoa.rbc.com',
  'mcgillpersonalfinance.com',
  'mcgillfinancespersonnelles.com',
  'mortgage.rbc.com',
  'wwwx3.royalbank.com',
  'www.mcgillpersonalfinance.com',
  'www.rbcfinancialplanning.com',
  'www.guelphagriculturalmanagement.com',
  'advisor.rbcfinancialplanning.com',
  'business.rbc.com',
  'www6.royalbank.com',
  'groupadvantage.rbc.com',
  'apply.payplanbyrbc.rbcroyalbank.com',
  'www.rbcbank.com',
  'diversite.rbc.com',
  'learn.mcgillpersonalfinance.com',
  'credit-compass-ui-0ap0.apps.ocp.fg.rbc.com',
  'agentassist.apps.cloud.fg.rbc.com',
  'www.mcgillfinancespersonnelles.com',
  'services.rbc.com',
  'locator.rbcfinancialplanning.com',
  'www.gestionagricoleguelph.com',
  'ppl-so.fg.rbc.com',
  'contact.rbc.com',
  'homeportal.rbc.com',
  'commercial.rbcroyalbank.com',
  'apply.rbcbank.com',
  'contact.rbc.comhttps',
  'diversity.rbc.com',
  'hypotheque.rbc.com',
  'guelphagriculturalmanagement.com',
  'www.rcapleasing.com',
  'online.royalbank.com',
  'insights4.fg.rbc.com',
  'www1.rbcdirectinvesting.com',
  'auth.steavionrewards.com',
  'ppl-publisher.fg.rbc.com',
  'www.thefoundersjourney.ca',
  'learn.guelphagriculturalmanagement.com',
  'forms.rbc.com',
  'thoughtleadership.rbc.com',
  'www1.rbcinvestease.com',
  'isso01.fg.rbc.comsgw1',
  'learn.thefoundersjourney.ca',
  'www.leparcoursdufondateur.ca',
  'thefoundersjourney.ca',
  'www.sterbcplacementsendirect.com',
  'rbc-stg.phenompro.com',
  'rbc-ikea-ca.uat.rbc.jifiti.com',
  'crossborder.rbc.com',
  'gestionagricoleguelph.com',
  'cloud.e.usbank.rbcbank.com',
  'leadershipavise.rbc.com',
  'www-rbcroyalbank-com.translate.goog',
  'www-rbc-com.translate.goog',
  'leparcoursdufondateur.ca',
  'rbcinvestease.com',
  'rbc-commercial.cment.net',
  'climate-ui.apps.ocp.fg.rbc.com',
  'rbc.com',
  'bat2rbcexpressenligne.com',
  'unlockportal-mobilewebonline.com',
  'sign-online-unlockportal.com',
  'mobile-viewunlockportal-online.com',
  'mobile-portalonline-session.com',
  'rbc-services.cment.net',
  'www.bat2rbcexpressenligne.ca',
  'bat2rbcexpressenligne.ca',
  'bat2rbcexpressonline.ca',
  'bat2rbcexpressonline.com',
  'rbcdirectinvesting.com',
  'www.bat2rbcexpressenligne.com',
  'www.bat2rbcexpressonline.com',
  'jobs-rbc-com.translate.goog',
  'rbc-forms.cment.net',
  'www.royalbank.com',
  'rbc-hypotheques.cment.net',
  'search-parse-result-1258344701.cos-internal.ap-guangzhou.tencentcos.cn',
  'silver.rbcfinancialplanning.com',
  'test-rbc-ca.pantheonsite.io',
  'web.archive.org',
  '10.104.141.25',
  '3b56ca87-2720-4f71-a23c-f58750976403-agent.getwriter.app',
  'ad-instantpage-sg.tiktokv.com',
  'brokerchooser.com',
  'clientconnect-ui.apps.ocp.fg.rbc.com',
  'clientconnect-ui.apps.pcf.fg.rbc.com',
  'feed.dm-offers.com',
  'getting-started-easy-apply.rbcbank.com',
  'inspiredinvestor.rbcdirectinvesting.com',
  'llllooo.xyz',
  'main--crw0--rbc.preview.da.live',
  'main--crw0-training--rbc.preview.da.live',
  'public.rbcwcm.fg.rbc.com',
  'rbc3.litmos.com',
  'rbccontact.cment.net',
  'rbcmarketingexport.local',
  'richmediawireless.com',
  'sod-1162-v4-rbc-ca.pantheonsite.io',
  'unlockportalweb-online.com',
  'urlm.com.br',
  'www-rbcplacementsendirect-com.translate.goog',
  'www.bat2rbcexpressonline.ca',
]);

function isAccountSelectorTool() {
  return Boolean(document.querySelector('main .account-selector:not(.short):not(.slider)'));
}

function cleanUrl() {
  const url = new URL(window.location.href);
  url.search = '';
  if (url.hash.includes('?')) [url.hash] = url.hash.split('?');
  return url.href;
}

function isOutbound(url) {
  try {
    const target = new URL(url, window.location.href);
    return ['http:', 'https:'].includes(target.protocol)
      && target.hostname !== window.location.hostname
      && !RBC_MANAGED_HOSTS.has(target.hostname);
  } catch (e) {
    return false;
  }
}

// Authored block name (set on every block by decorateBlock() in aem.js), or
// "default-content-<n>" (1-based section position) for clicks outside any block.
function clickSection(el) {
  const block = el.closest('[data-block-name]');
  if (block) return block.dataset.blockName;
  const section = el.closest('.section');
  const sections = [...document.querySelectorAll('main .section')];
  const index = section ? sections.indexOf(section) + 1 : 0;
  return index ? `default-content-${index}` : 'default-content';
}

function trackClick(event) {
  const clickable = event.target.closest?.('a[href], button[href]');
  if (!clickable) return;
  const url = clickable.getAttribute('href');
  if (!url) return;
  window.dataLayer.push({
    event: 'click',
    click_url: url,
    click_text: (clickable.textContent || '').trim(),
    click_section: clickSection(clickable),
    outbound: isOutbound(url),
  });
}

function initClickTracking() {
  document.addEventListener('click', trackClick, true);
  // auxclick covers the middle-mouse-button "open in new tab" gesture, which
  // never fires a regular click event. Ctrl/Cmd+click still fires click as usual.
  document.addEventListener('auxclick', (event) => {
    if (event.button === 1) trackClick(event);
  }, true);
}

function trackPageView() {
  if (isAccountSelectorTool()) return;
  window.dataLayer.push({
    event: 'page_view',
    page_title: document.title,
    page_location: window.location.href,
    page_referrer: document.referrer,
    clean_url: cleanUrl(),
  });
}

function initBfcacheTracking() {
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) {
      if (isAccountSelectorTool()) {
        window.dispatchEvent(new Event('account-selector:restore'));
        return;
      }
      trackPageView();
    }
  });
}

function flushAccountSelectorQueue() {
  const queued = window.rbcDataLayerQueue || [];
  window.rbcDataLayerReady = true;
  queued.splice(0).forEach((event) => window.dataLayer.push(event));
}

let gtmStarted = false;

export default function loadGtm() {
  if (gtmStarted) return;
  gtmStarted = true;
  window.dataLayer.push({ 'gtm.start': Date.now(), event: 'gtm.js' });
  loadScript(`https://www.googletagmanager.com/gtm.js?id=${GTM_ID}`, { async: true });

  flushAccountSelectorQueue();
  trackPageView();

  initClickTracking();
  initBfcacheTracking();
  initEcommerce();
}
