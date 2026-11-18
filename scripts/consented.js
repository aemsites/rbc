import { loadScript } from './aem.js';
import getPublicConfig from '../utils/config.js';

const CONDUCTRICS_BASE = 'https://client-rbc.cdn-v3.conductrics.com/ac-VyDHnrdzqf/v3/agent-api/js/f-BXnDgyehSJ';
const DEPLOY_TARGETS = {
  stage: 'dt-DiZPkuv8tW2ROP7lH1QuMBJJYtPat9',
  prod: 'dt-5guNDS4GFuH9EdQieVC112ypSNmpff',
};
const PROD_HOSTS = ['main--rbc--aemsites.aem.live', 'www.rbcroyalbank.com'];

const target = PROD_HOSTS.includes(window.location.hostname)
  ? DEPLOY_TARGETS.prod
  : DEPLOY_TARGETS.stage;

getPublicConfig().then(({ conductricsApiKey }) => {
  if (typeof conductricsApiKey !== 'string' || !conductricsApiKey.trim()) {
    throw new Error('Could not obtain a valid public.conductricsApiKey from /config.json');
  }
  const url = new URL(`${CONDUCTRICS_BASE}/${target}`);
  url.searchParams.set('apikey', conductricsApiKey.trim());
  return loadScript(url.href, { async: true });
}).then(() => {
  window.dispatchEvent(new CustomEvent('pzn:agents-loaded'));
}).catch((error) => {
  // eslint-disable-next-line no-console
  console.error('Conductrics loading failed', error);
});
