import { loadFragment } from '../../blocks/fragment/fragment.js';
import { openModal } from '../../blocks/modal/modal.js';

jest.mock('../../blocks/fragment/fragment.js', () => ({ loadFragment: jest.fn() }));
jest.mock('../../blocks/modal/modal.js', () => ({ openModal: jest.fn().mockResolvedValue() }));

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
    // the modal loads from the code base path, as scripts.js loads it
    window.hlx = { codeBasePath: '..' };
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
    openModal.mockClear();
  });

  test('an exit-slider event shows that variant\'s tray, from another tactic\'s folder when named', async () => {
    const show = jest.fn();
    jest.doMock('../../utils/exit-slider.js', () => ({ __esModule: true, default: show }));
    fire('pzn:exit-slider', { variant: 'student' });
    fire('pzn:exit-slider', { variant: 'mass', location: 'abandoned-application' });
    fire('pzn:exit-slider', {});
    await flush();
    expect(show).toHaveBeenCalledTimes(2);
    expect(show).toHaveBeenCalledWith('student', undefined);
    expect(show).toHaveBeenCalledWith('mass', 'abandoned-application');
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

  test('a decision for a modal slot opens it over the page, even late, and only once', async () => {
    document.querySelector('main').insertAdjacentHTML('beforeend', '<div class="section" data-pzn-slot="modal" data-pzn-fragments="/fragments/pzn/modals"></div>');
    jest.advanceTimersByTime(2000);
    fire('pzn:fragment', { slot: 'modal', variant: 'student-check' });
    fire('pzn:fragment', { slot: 'modal', variant: 'student-check' });
    await flush();
    expect(openModal).toHaveBeenCalledTimes(1);
    expect(openModal).toHaveBeenCalledWith('/fragments/pzn/modals/student-check');
    expect(loadFragment).not.toHaveBeenCalled();
    expect(window.dataLayer).toContainEqual({ event: 'pzn_fragment', pznSlot: 'modal', pznFragment: '/fragments/pzn/modals/student-check' });
  });

  describe('a modal that clears the segment when declined', () => {
    const open = async (dismiss = 'clear-segment') => {
      const block = document.createElement('div');
      block.innerHTML = `<dialog><div class="section"${dismiss ? ` data-dismiss="${dismiss}"` : ''}>
        <a href="#close">No</a><a href="/students">Learn More</a><a href="#legal-asterisk">*</a></div></dialog>`;
      openModal.mockResolvedValueOnce(block);
      document.querySelector('main').insertAdjacentHTML('beforeend', '<div class="section" data-pzn-slot="modal" data-pzn-fragments="/fragments/pzn/modals"></div>');
      fire('pzn:fragment', { slot: 'modal', variant: 'student-check' });
      await flush();
      return block.querySelector('dialog');
    };
    const cleared = () => window.dataLayer.some((e) => e.event === 'visitorSegment' && e.visitorSegment === 'null');

    beforeEach(() => {
      window.dataLayer = [];
      sessionStorage.setItem('segments_known', 'true');
    });

    test('closing it without following a link clears the segment', async () => {
      const dialog = await open();
      dialog.querySelector('a[href="#legal-asterisk"]').click();
      dialog.dispatchEvent(new Event('close'));
      expect(cleared()).toBe(true);
      expect(sessionStorage.getItem('segments_known')).toBeNull();
    });

    test('following its link keeps the segment', async () => {
      const dialog = await open();
      dialog.querySelector('a[href="/students"]').click();
      dialog.dispatchEvent(new Event('close'));
      expect(cleared()).toBe(false);
      expect(sessionStorage.getItem('segments_known')).toBe('true');
    });

    test('a modal without the row never clears it', async () => {
      const dialog = await open('');
      dialog.dispatchEvent(new Event('close'));
      expect(cleared()).toBe(false);
    });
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
