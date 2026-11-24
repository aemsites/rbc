import decorateDismissible from '../../utils/dismissible.js';

const main = () => document.querySelector('main');

beforeEach(() => {
  sessionStorage.clear();
  window.dataLayer = [];
  window.placeholders = { data: { close: 'Close' } };
  document.body.innerHTML = `<main>
    <div class="section dismissible" data-pzn-applied="/fragments/pzn/prospect-bar/newcomer"><p>New to Canada?</p></div>
    <div class="section"><p>other</p></div></main>`;
});

test('a dismissible section gets a close button that hides it and reports the dismissal', () => {
  decorateDismissible(main());
  const close = main().querySelector('.section-dismiss');
  expect(close.getAttribute('aria-label')).toBe('Close');
  close.click();
  expect(main().querySelector('.dismissible')).toBeNull();
  expect(window.dataLayer).toEqual([{ event: 'pzn_dismiss', pznFragment: '/fragments/pzn/prospect-bar/newcomer' }]);
  expect(main().querySelectorAll('.section')).toHaveLength(1);
});

test('a section dismissed earlier in the session stays hidden', () => {
  decorateDismissible(main());
  main().querySelector('.section-dismiss').click();
  document.body.innerHTML = `<main><div class="section dismissible" data-pzn-applied="/fragments/pzn/prospect-bar/newcomer">
    <p>New to Canada?</p></div></main>`;
  decorateDismissible(main());
  expect(main().querySelector('.dismissible')).toBeNull();
});
