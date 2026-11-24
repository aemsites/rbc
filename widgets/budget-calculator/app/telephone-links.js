const MOBILE_PHONE_QUERY = '(max-width: 639px)';
const SUPPORTED_NUMBER = '18007692511';

export default function observeTelephoneLinks(root) {
  const win = root.ownerDocument.defaultView;
  const media = win.parent.matchMedia(MOBILE_PHONE_QUERY);
  const links = new WeakSet();

  function update() {
    root.querySelectorAll('.whats-next-row .tel-number').forEach((number) => {
      let link = number.firstElementChild;
      if (!link && number.childNodes.length === 1 && number.firstChild.nodeType === 3) {
        const label = number.textContent;
        const digits = label.replace(/[\s\u00a0\u2011\u202f()-]/g, '');
        if (digits !== SUPPORTED_NUMBER) return;
        link = root.ownerDocument.createElement('a');
        link.textContent = label;
        links.add(link);
        number.replaceChildren(link);
      }
      if (!link || !links.has(link)) return;
      if (media.matches) {
        if (link.getAttribute('href') !== `tel:${SUPPORTED_NUMBER}`) {
          link.setAttribute('href', `tel:${SUPPORTED_NUMBER}`);
        }
      } else {
        link.removeAttribute('href');
      }
    });
  }

  const observer = new win.MutationObserver(update);
  observer.observe(root, { childList: true, subtree: true, characterData: true });
  media.addEventListener('change', update);
  win.addEventListener('pagehide', () => {
    observer.disconnect();
    media.removeEventListener('change', update);
  }, { once: true });
  update();
}
