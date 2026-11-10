import { createElement } from '../utils/dom.js';

export default function decorateConsentBanner() {
  const banner = document.querySelector('#onetrust-banner-sdk.otFlat.bottom');
  const text = banner?.querySelector('#onetrust-policy-text');
  if (!text || banner.querySelector('.ot-policy-toggle')) return;

  const french = (text.closest('[lang]')?.getAttribute('lang') || '').toLowerCase().startsWith('fr');
  const labels = french
    ? ['Afficher le texte complet', 'Réduire le texte']
    : ['Expand cookie notice', 'Collapse cookie notice'];
  const button = createElement('button', {
    type: 'button',
    class: 'ot-policy-toggle',
    'aria-controls': text.id,
    'aria-expanded': 'false',
  }, labels[0]);
  button.addEventListener('click', () => {
    const expanded = button.getAttribute('aria-expanded') !== 'true';
    button.setAttribute('aria-expanded', String(expanded));
    button.textContent = labels[Number(expanded)];
    text.classList.toggle('ot-policy-expanded', expanded);
    if (!expanded) text.scrollTop = 0;
  });
  text.after(button);
}
