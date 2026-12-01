import decorate from '../../../blocks/fragment/fragment.js';

jest.mock('../../../scripts/scripts.js', () => ({
  decorateExternalLinks: jest.fn(),
  decorateMain: (main) => {
    main.querySelectorAll(':scope > div').forEach((section) => section.classList.add('section'));
    jest.requireActual('../../../utils/footnotes.js').default(main);
  },
}));
jest.mock('../../../scripts/aem.js', () => ({
  loadSections: jest.fn().mockResolvedValue(),
}));
jest.mock('../../../utils/rates.js', () => ({
  decorateRates: jest.fn(),
}));

describe('fragment legal references', () => {
  let warnSpy;

  beforeEach(() => {
    warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      text: async () => `<div><p>Stars out of 5[[mobile-app-rating]]</p>
        <p>Mobile app[[mobile-app-operator]]</p></div>`,
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
    document.body.innerHTML = '';
    global.fetch = undefined;
  });

  test.each(['', 'savings'])('uses host disclaimers with inherited tab "%s"', async (tab) => {
    document.body.innerHTML = `<main>
      <div class="section" ${tab ? `data-tab="${tab}"` : ''}>
        <div class="fragment-wrapper"><div class="fragment">
          <a href="/ca/en/fragments/rbc-mobile-app">Mobile app fragment</a>
        </div></div>
      </div>
      ${tab ? `<div class="section" data-tab="chequing"><div class="disclaimers"><ul>
        <li data-id="mobile-app-rating" data-label="4">Other tab rating</li>
        <li data-id="mobile-app-operator" data-label="5">Other tab operator</li>
      </ul></div></div>` : ''}
      <div class="section" ${tab ? `data-tab="${tab}"` : ''}>
        <div class="disclaimers"><ul>
          <li data-id="mobile-app-rating" data-label="38">Rating terms</li>
          <li data-id="mobile-app-operator" data-label="39">Operator terms</li>
        </ul></div>
      </div>
    </main>`;

    await decorate(document.querySelector('.fragment'));

    const links = [...document.querySelectorAll('sup a.footnote')];
    expect(links.map((a) => a.textContent)).toEqual(['38', '39']);
    expect(links.map((a) => a.getAttribute('href'))).toEqual(['#legal-38', '#legal-39']);
    expect(warnSpy).not.toHaveBeenCalled();
    if (tab) {
      expect(links.every((a) => a.closest('[data-tab]').dataset.tab === tab)).toBe(true);
    }
  });
});
