import decorateConsentBanner from '../../scripts/consent-banner.js';
import fetchLocalPlaceholders from '../../utils/placeholders.js';

jest.mock('../../utils/placeholders.js', () => ({
  __esModule: true,
  default: jest.fn(),
}));

describe('consent banner scroll hint', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    document.documentElement.lang = 'en-CA';
    document.body.innerHTML = `<div id="onetrust-banner-sdk" class="otFlat bottom">
      <div id="onetrust-policy"><div id="onetrust-policy-text">Consent wording</div></div>
    </div>`;
    fetchLocalPlaceholders.mockResolvedValue({});
  });

  afterEach(() => {
    document.documentElement.lang = '';
  });

  test('uses the localized placeholder without changing consent wording', async () => {
    fetchLocalPlaceholders.mockResolvedValue({ cookieNoticeScrollHint: 'Authored scroll hint' });
    await decorateConsentBanner();
    expect(document.querySelector('.ot-policy-scroll-hint').textContent).toBe('Authored scroll hint');
    expect(document.getElementById('onetrust-policy-text').textContent).toBe('Consent wording');
  });

  test.each([
    ['en-CA', 'Scroll to read more'],
    ['fr-CA', 'Faites défiler pour en savoir plus'],
  ])('retains the %s cue before the placeholder is authored', async (lang, label) => {
    document.documentElement.lang = lang;
    await decorateConsentBanner();
    expect(document.querySelector('.ot-policy-scroll-hint').textContent).toBe(label);
  });

  test('does not duplicate the hint across concurrent SDK callbacks', async () => {
    await Promise.all([decorateConsentBanner(), decorateConsentBanner()]);
    expect(document.querySelectorAll('.ot-policy-scroll-hint')).toHaveLength(1);
  });

  test('does not update a banner removed while placeholders load', async () => {
    const pending = decorateConsentBanner();
    document.body.innerHTML = '';
    await pending;
    expect(document.querySelector('.ot-policy-scroll-hint')).toBeNull();
  });

  test('leaves floating banners alone', async () => {
    document.getElementById('onetrust-banner-sdk').className = 'otFloating';
    await decorateConsentBanner();
    expect(fetchLocalPlaceholders).not.toHaveBeenCalled();
  });
});
