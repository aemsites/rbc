// pzn-overlay loads the modal block lazily, after isolation ends, so its mock is the shared one
import { openModal } from '../../blocks/modal/modal.js';

jest.mock('../../blocks/modal/modal.js', () => ({ openModal: jest.fn() }));
jest.mock('../../utils/exit-slider.js', () => {
  const actual = jest.requireActual('../../utils/exit-slider.js');
  return { __esModule: true, default: jest.fn(), overlayPath: actual.overlayPath };
});
jest.mock('../../utils/products.js', () => ({ ROOTS: { 'fr-CA': '/fr/' }, getProduct: jest.fn() }));

const flush = () => new Promise((resolve) => { jest.requireActual('timers').setImmediate(resolve); });

function modalBlock({ dismiss = 'clear-segment' } = {}) {
  const block = document.createElement('div');
  block.innerHTML = `<dialog><div class="section"${dismiss ? ` data-dismiss="${dismiss}"` : ''}>
    <a href="#close">No</a><a href="/students">Learn More</a><a href="#legal-asterisk">*</a></div></dialog>`;
  return block;
}

// each test gets a fresh module (its once-per-page memory) and the mocks it uses
let showOverlay;
let showExitSlider;
let getMetadata;

beforeEach(async () => {
  window.hlx = { codeBasePath: '..' };
  window.dataLayer = [];
  document.body.innerHTML = '';
  await jest.isolateModulesAsync(async () => {
    ({ default: showOverlay } = await import('../../utils/pzn-overlay.js'));
    ({ default: showExitSlider } = await import('../../utils/exit-slider.js'));
    ({ getMetadata } = await import('../../scripts/aem.js'));
  });
  openModal.mockReset().mockImplementation(async () => modalBlock());
});

test('a modal opens from the modals folder in the page\'s language, once per page', async () => {
  await showOverlay({ type: 'modal', variant: 'student-check' });
  await showOverlay({ type: 'modal', variant: 'student-check' });
  expect(openModal).toHaveBeenCalledTimes(1);
  expect(openModal).toHaveBeenCalledWith('/fragments/pzn/modals/student-check');
  expect(window.dataLayer).toContainEqual({ event: 'pzn_overlay', pznOverlay: 'modal', pznFragment: '/fragments/pzn/modals/student-check' });

  getMetadata.mockImplementation((key) => (key === 'lang' ? 'fr-CA' : null));
  await showOverlay({ type: 'modal', tactic: 'other-modals', variant: 'student-check' });
  expect(openModal).toHaveBeenLastCalledWith('/fr/fragments/pzn/other-modals/student-check');
  getMetadata.mockImplementation(() => null);
});

test('a slider shows in the tray, from exit-intent unless the event names its tactic', async () => {
  await showOverlay({ type: 'slider', variant: 'mass' });
  await showOverlay({ type: 'slider', tactic: 'abandoned-application', variant: 'advantage' });
  expect(showExitSlider).toHaveBeenNthCalledWith(1, 'mass', 'exit-intent');
  expect(showExitSlider).toHaveBeenNthCalledWith(2, 'advantage', 'abandoned-application');
});

test('an unknown type or a bad name shows nothing', async () => {
  await showOverlay({ type: 'popup', variant: 'mass' });
  await showOverlay({ type: 'modal', variant: '../nav' });
  await showOverlay({ type: 'slider', tactic: '../modals', variant: 'mass' });
  await showOverlay();
  expect(openModal).not.toHaveBeenCalled();
  expect(showExitSlider).not.toHaveBeenCalled();
});

describe('a modal that clears the segment when declined', () => {
  const open = async (options) => {
    const block = modalBlock(options);
    openModal.mockResolvedValueOnce(block);
    await showOverlay({ type: 'modal', variant: 'student-check' });
    await flush();
    return block.querySelector('dialog');
  };
  const cleared = () => window.dataLayer.some((e) => e.event === 'visitorSegment' && e.visitorSegment === 'null');

  beforeEach(() => { sessionStorage.setItem('segments_known', 'true'); });

  test('closing it without following a link clears the segment', async () => {
    const dialog = await open();
    dialog.querySelector('a[href="#legal-asterisk"]').click();
    dialog.dispatchEvent(new Event('close'));
    expect(cleared()).toBe(true);
    expect(window.dataLayer).toContainEqual({ event: 'overlay_dismiss', overlay_dismiss: { type: 'modal', tactic: 'modals', variant: 'student-check' } });
    expect(sessionStorage.getItem('segments_known')).toBeNull();
  });

  test('following its link keeps the segment', async () => {
    const dialog = await open();
    dialog.querySelector('a[href="/students"]').click();
    dialog.dispatchEvent(new Event('close'));
    expect(cleared()).toBe(false);
    expect(window.dataLayer.some((e) => e.event === 'overlay_dismiss')).toBe(false);
    expect(sessionStorage.getItem('segments_known')).toBe('true');
  });

  test('a modal without the row reports the dismiss but never clears the segment', async () => {
    const dialog = await open({ dismiss: '' });
    dialog.dispatchEvent(new Event('close'));
    expect(cleared()).toBe(false);
    expect(window.dataLayer.some((e) => e.event === 'overlay_dismiss')).toBe(true);
  });
});
