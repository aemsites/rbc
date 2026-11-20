import { createElement } from './dom.js';

const MOBILE_PHONE_QUERY = '(max-width: 639px)';
const DESKTOP_TEXT_CLASS = 'telephone-link-desktop';
const DISPLAY_TEXT_CLASS = 'telephone-link-display';
const PAIRED_LINK_CLASS = 'telephone-link-paired';
const linkTargets = new WeakMap();

function addDesktopDisplayText(link) {
  const previous = link.previousSibling;
  const label = link.textContent.trim();
  if (previous?.nodeType !== Node.TEXT_NODE || !label) return;

  const escapedLabel = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = previous.textContent.match(new RegExp(`(${escapedLabel})(\\s*)$`));
  if (!match) return;

  const numberNode = previous.splitText(previous.textContent.length - match[0].length);
  numberNode.splitText(label.length);
  const displayText = createElement('span', { class: DISPLAY_TEXT_CLASS });
  numberNode.replaceWith(displayText);
  displayText.append(numberNode);
  link.classList.add(PAIRED_LINK_CLASS);
}

export default function decorateTelephoneLinks(root = document) {
  const links = root.querySelectorAll('a[href^="tel:"]');
  if (!links.length) return;
  const media = window.matchMedia(MOBILE_PHONE_QUERY);

  links.forEach((link) => {
    if (linkTargets.has(link)) return;
    const href = link.getAttribute('href');
    linkTargets.set(link, href);
    addDesktopDisplayText(link);

    const updateLink = () => {
      if (media.matches) {
        link.setAttribute('href', href);
        link.classList.remove(DESKTOP_TEXT_CLASS);
      } else {
        link.removeAttribute('href');
        link.classList.add(DESKTOP_TEXT_CLASS);
      }
    };

    updateLink();
    media.addEventListener('change', updateLink);
  });
}
