const MOBILE_PHONE_QUERY = '(max-width: 639px)';
const DESKTOP_TEXT_CLASS = 'telephone-link-desktop';
const linkTargets = new WeakMap();

export default function decorateTelephoneLinks(root = document) {
  // pages with `header: none` have no header to decorate
  if (!root) return;
  const links = root.querySelectorAll('a[href^="tel:"]');
  if (!links.length) return;
  const media = window.matchMedia(MOBILE_PHONE_QUERY);

  links.forEach((link) => {
    if (linkTargets.has(link)) return;
    const href = link.getAttribute('href');
    linkTargets.set(link, href);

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
