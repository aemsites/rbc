import { loadFragment } from '../../blocks/fragment/fragment.js';

jest.mock('../../blocks/fragment/fragment.js', () => ({ loadFragment: jest.fn() }));

const flush = () => new Promise((resolve) => { jest.requireActual('timers').setImmediate(resolve); });

function variantFragment(text) {
  const fragment = document.createElement('main');
  fragment.innerHTML = `<div class="section"><p>${text}</p></div>`;
  return fragment;
}

const fire = (name, detail) => window.dispatchEvent(new CustomEvent(name, { detail }));

describe('pzn slots', () => {
  let slot;
  let listeners;

  beforeEach(async () => {
    jest.useFakeTimers();
    document.body.innerHTML = `<main><div class="section pzn-loading" data-pzn-slot="hero" data-pzn-hisa="/fragments/hisa">
      <p>default</p></div></main>`;
    slot = document.querySelector('.section');
    listeners = [];
    const add = window.addEventListener.bind(window);
    jest.spyOn(window, 'addEventListener').mockImplementation((type, fn, opts) => {
      listeners.push([type, fn]);
      add(type, fn, opts);
    });
    await jest.isolateModulesAsync(() => import('../../utils/pzn.js'));
  });

  afterEach(() => {
    listeners.forEach(([type, fn]) => window.removeEventListener(type, fn));
    jest.restoreAllMocks();
    jest.clearAllTimers();
    jest.useRealTimers();
    loadFragment.mockReset();
  });

  test('an overlay event hands its detail to the overlay', async () => {
    const show = jest.fn();
    jest.doMock('../../utils/pzn-overlay.js', () => ({ __esModule: true, default: show }));
    fire('pzn:overlay', { type: 'slider', variant: 'mass' });
    await flush();
    expect(show).toHaveBeenCalledWith({ type: 'slider', variant: 'mass' });
  });

  test('a decision while held swaps in the variant and reveals it', async () => {
    loadFragment.mockResolvedValue(variantFragment('hisa'));
    fire('pzn:fragment', { slot: 'hero', variant: 'hisa' });
    await flush();
    expect(slot.textContent).toBe('hisa');
    expect(slot.classList.contains('pzn-loading')).toBe(false);
  });

  test('a decision without its own row comes from the slot\'s folder', async () => {
    slot.dataset.pznFragments = '/fragments/pzn/savings-hero';
    loadFragment.mockResolvedValue(variantFragment('d2d'));
    fire('pzn:fragment', { slot: 'hero', variant: 'd2d' });
    await flush();
    expect(loadFragment).toHaveBeenCalledWith('/fragments/pzn/savings-hero/d2d');
    expect(slot.textContent).toBe('d2d');
  });

  test('a decision after the timeout keeps the default', async () => {
    jest.advanceTimersByTime(2000);
    fire('pzn:fragment', { slot: 'hero', variant: 'hisa' });
    await flush();
    expect(loadFragment).not.toHaveBeenCalled();
    expect(slot.textContent.trim()).toBe('default');
  });

  test('a variant still loading at the timeout is not applied', async () => {
    let resolveFragment;
    loadFragment.mockReturnValue(new Promise((resolve) => { resolveFragment = resolve; }));
    fire('pzn:fragment', { slot: 'hero', variant: 'hisa' });
    await flush();
    jest.advanceTimersByTime(2000);
    resolveFragment(variantFragment('hisa'));
    await flush();
    expect(slot.textContent.trim()).toBe('default');
    expect(slot.classList.contains('pzn-loading')).toBe(false);
  });

  test('an undecided slot shows the default shortly after Conductrics loads', () => {
    fire('pzn:agents-loaded');
    jest.advanceTimersByTime(299);
    expect(slot.classList.contains('pzn-loading')).toBe(true);
    jest.advanceTimersByTime(1);
    expect(slot.classList.contains('pzn-loading')).toBe(false);
  });

  test('a slot whose variant is loading is not revealed early by the grace', async () => {
    loadFragment.mockReturnValue(new Promise(() => {}));
    fire('pzn:fragment', { slot: 'hero', variant: 'hisa' });
    await flush();
    fire('pzn:agents-loaded');
    jest.advanceTimersByTime(300);
    expect(slot.classList.contains('pzn-loading')).toBe(true);
  });

  test('declined consent shows the default right away', () => {
    fire('consent.update', { consented: false });
    expect(slot.classList.contains('pzn-loading')).toBe(false);
  });
});
