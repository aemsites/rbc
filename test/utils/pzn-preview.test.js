import applyPreview, { previewVariants } from '../../utils/pzn-preview.js';

const fragment = '<div class="dark-background" data-slide-id="IAV" data-preview-title="Avion"><h2>Avion</h2></div>';

function page() {
  const main = document.createElement('main');
  main.innerHTML = `
    <div data-pzn-slot="hero" data-pzn-fragments="/fragments/pzn/homepage-hero/" data-slide-id="IPAD" data-promo="ipad" data-background-mobile="#003168" class="light"><h2>iPad</h2></div>
    <div data-pzn-slot="banner" data-pzn-student="/fragments/student"><p>Default banner</p></div>
    <div><p>Not a slot</p></div>`;
  return main;
}

describe('pzn preview', () => {
  const originalFetch = global.fetch;
  afterEach(() => {
    global.fetch = originalFetch;
    delete document.body.dataset.preselect;
  });

  test('parses slot:variant pairs, repeated or comma separated', () => {
    const params = new URLSearchParams('pzn-variant=hero:nba-cards-iav,tab:student&pzn-variant=banner:student&pzn-variant=');
    expect([...previewVariants(params)]).toEqual([['hero', 'nba-cards-iav'], ['tab', 'student'], ['banner', 'student']]);
  });

  test('inlines the variant before decoration, carrying its section metadata like the worker', async () => {
    global.fetch = jest.fn(async () => ({ ok: true, text: async () => fragment }));
    const main = page();
    await applyPreview(main, new URLSearchParams('pzn-variant=hero:nba-cards-iav,tab:student'));
    const [hero, banner] = main.querySelectorAll('[data-pzn-slot]');

    expect(global.fetch).toHaveBeenCalledWith('/fragments/pzn/homepage-hero/nba-cards-iav.plain.html');
    expect(hero.innerHTML).toBe('<h2>Avion</h2>');
    expect(hero.className).toBe('dark-background');
    expect(hero.dataset).toMatchObject({ slideId: 'IAV', previewTitle: 'Avion', pznApplied: '/fragments/pzn/homepage-hero/nba-cards-iav' });
    expect(hero.dataset.promo).toBeUndefined();
    expect(hero.dataset.backgroundMobile).toBeUndefined();
    expect(banner.textContent).toBe('Default banner');
    expect('pznDecided' in hero.dataset && 'pznDecided' in banner.dataset).toBe(true);
    expect(document.body.dataset.preselect).toBe('student');
  });

  test('a version that extends a base is built on it: its eyebrow, then its content under the headline', async () => {
    const files = {
      '/fragments/student.plain.html': '<div data-extends="/fragments/base" data-eyebrow="Flexibility" class="checklist"><ul><li>No minimum balance</li></ul></div>',
      '/fragments/base.plain.html': '<div data-promo="offer:promo_1"><p>Limited-Time Offer</p><h2>Get up to $600</h2><p>View Offer Details</p></div>',
    };
    global.fetch = jest.fn(async (url) => ({ ok: !!files[url], text: async () => files[url] }));
    const main = page();
    await applyPreview(main, new URLSearchParams('pzn-variant=banner:student'));
    const banner = main.querySelectorAll('[data-pzn-slot]')[1];
    expect(banner.innerHTML).toBe('<p>Flexibility</p><h2>Get up to $600</h2><ul><li>No minimum balance</li></ul><p>View Offer Details</p>');
    expect(banner.className).toBe('checklist');
    expect(banner.dataset.promo).toBe('offer:promo_1');
  });

  test('an empty preview keeps every default and still stops Conductrics swapping', async () => {
    global.fetch = jest.fn();
    const main = page();
    await applyPreview(main, new URLSearchParams('pzn-variant='));
    expect(global.fetch).not.toHaveBeenCalled();
    expect([...main.querySelectorAll('[data-pzn-decided]')]).toHaveLength(2);
  });

  test('a previewed tab hides the other tabs\' sections before decoration', async () => {
    global.fetch = jest.fn();
    const main = document.createElement('main');
    main.innerHTML = `
      <div data-tab="default"><p>iPad hero</p></div>
      <div data-tab="student, all"><p>Student hero</p></div>
      <div data-tab="new-to-canada"><p>Newcomer hero</p></div>
      <div><div class="tabs sections">
        <div><div><a href="#all">All</a></div><div>default</div></div>
        <div><div><a href="#student">Students</a></div><div>students, scroll</div></div>
        <div><div><a href="#new-to-canada">Newcomers</a></div><div>newcomer</div></div>
      </div></div>`;
    await applyPreview(main, new URLSearchParams('pzn-variant=tab:newcomer'));
    const hidden = [...main.querySelectorAll('[data-tab]')].map((s) => s.classList.contains('tab-hidden'));
    expect(hidden).toEqual([true, true, false]);
    expect(document.documentElement.classList.contains('tab-js')).toBe(true);
    expect(document.body.dataset.preselect).toBe('newcomer');
    document.documentElement.classList.remove('tab-js');
  });

  test('a missing fragment leaves the default and says so', async () => {
    global.fetch = jest.fn(async () => ({ ok: false }));
    const main = page();
    await applyPreview(main, new URLSearchParams('pzn-variant=banner:student'));
    const banner = main.querySelector('[data-pzn-slot="banner"]');
    expect(banner.textContent).toBe('Default banner');
    expect(banner.dataset.pznMissing).toBe('/fragments/student');
  });
});
