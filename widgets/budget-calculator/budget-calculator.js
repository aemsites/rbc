import fetchLocalPlaceholders from '../../utils/placeholders.js';

// the vendored React app needs RBC's design library CSS, so it runs in a same-origin iframe
export default async function decorate(widget) {
  const frame = widget.querySelector('iframe');
  const lang = document.documentElement.lang.startsWith('fr') ? 'fr' : 'en';
  const title = document.querySelector('h1')?.textContent.trim()
    || (await fetchLocalPlaceholders()).budgetCalculatorTitle?.trim();
  if (!title) throw new Error('Missing budget-calculator-title placeholder');
  frame.title = title;
  frame.src = `${window.hlx.codeBasePath}/widgets/budget-calculator/app/index.html?lang=${lang}`;
  frame.addEventListener('load', () => {
    const win = frame.contentWindow;
    win.document.querySelector('main').setAttribute('aria-label', frame.title);
    // the design library stretches its wrappers to the viewport, so measure the app root
    const app = win.document.getElementById('root');
    const fitModalViewport = () => {
      const { top } = frame.getBoundingClientRect();
      const inset = Math.max(0, -top);
      const height = Math.max(0, window.innerHeight - Math.max(0, top));
      win.document.documentElement.style.setProperty('--calculator-viewport-top', `${inset}px`);
      win.document.documentElement.style.setProperty('--calculator-viewport-height', `${height}px`);
    };
    const fit = () => {
      frame.style.height = `${app.getBoundingClientRect().bottom + win.scrollY}px`;
      fitModalViewport();
    };
    new win.ResizeObserver(fit).observe(app);
    fitModalViewport();
    window.addEventListener('scroll', fitModalViewport, { passive: true });
    window.addEventListener('resize', fitModalViewport);
    win.addEventListener('pagehide', () => {
      window.removeEventListener('scroll', fitModalViewport);
      window.removeEventListener('resize', fitModalViewport);
    }, { once: true });
    win.scrollTo = (options, y) => {
      const top = typeof options === 'object' ? options.top : y;
      const frameTop = frame.getBoundingClientRect().top + window.scrollY;
      window.scrollTo({
        top: frameTop + (typeof top === 'number' ? top : 0),
        behavior: typeof options === 'object' ? options.behavior : 'smooth',
      });
    };
  });
}
