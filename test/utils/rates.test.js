import { rateSpan, decorateRateCode, decorateRates } from '../../utils/rates.js';

jest.mock('../../utils/config.js', () => jest.fn().mockResolvedValue({
  liveRateApi: 'http://api.example.com/rates',
}));

describe('rateSpan', () => {
  test('returns a span with data-rate-code and fallback text', () => {
    expect(rateSpan('0026', '0.55%')).toBe('<span data-rate-code="0026" aria-busy="true">0.55%</span>');
  });

  test('uses empty string as default fallback', () => {
    expect(rateSpan('0026')).toBe('<span data-rate-code="0026" aria-busy="true"></span>');
  });

  test('escapes html in code', () => {
    const html = rateSpan('"xss"', '');
    expect(html).toContain('&#34;xss&#34;');
    expect(html).not.toContain('"xss"');
  });

  test('escapes html in fallback', () => {
    const html = rateSpan('123', '<b>bad</b>');
    expect(html).toContain('&#60;b&#62;bad&#60;/b&#62;');
  });
});

describe('decorateRateCode', () => {
  test('replaces matching code element with a rate span', () => {
    const div = document.createElement('div');
    div.innerHTML = '<p>Rate: <code>rate 0026840006 0.550%</code></p>';
    decorateRateCode(div);
    expect(div.querySelector('code')).toBeNull();
    const span = div.querySelector('[data-rate-code]');
    expect(span).not.toBeNull();
    expect(span.dataset.rateCode).toBe('0026840006');
    expect(span.textContent).toBe('0.550%');
  });

  test('replaces a code element with no fallback', () => {
    const div = document.createElement('div');
    div.innerHTML = '<code>rate 1234567890</code>';
    decorateRateCode(div);
    expect(div.querySelector('code')).toBeNull();
    const span = div.querySelector('[data-rate-code]');
    expect(span.dataset.rateCode).toBe('1234567890');
    expect(span.textContent).toBe('');
  });

  test('ignores code elements that do not match the rate pattern', () => {
    const div = document.createElement('div');
    div.innerHTML = '<code>not a rate</code>';
    decorateRateCode(div);
    expect(div.querySelector('code')).not.toBeNull();
  });

  test('handles multiple matching code elements', () => {
    const div = document.createElement('div');
    div.innerHTML = '<code>rate 111 1%</code> and <code>rate 222 2%</code>';
    decorateRateCode(div);
    expect(div.querySelectorAll('code').length).toBe(0);
    expect(div.querySelectorAll('[data-rate-code]').length).toBe(2);
  });
});

describe('decorateRates', () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  afterEach(() => {
    global.fetch = undefined;
  });

  test('updates element text with fetched rate value', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({
        result_code: '0',
        result_content: { Value: '5.25' },
      }),
    });
    const div = document.createElement('div');
    div.innerHTML = '<span data-rate-code="FETCHRATE01">fallback</span>';
    await decorateRates(div);
    expect(div.querySelector('[data-rate-code]').textContent).toBe('5.25%');
  });

  test('clears the loading state once the rate resolves', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ result_code: '0', result_content: { Value: '4.10' } }),
    });
    const div = document.createElement('div');
    div.innerHTML = '<span data-rate-code="BUSYRATE01" aria-busy="true">fallback</span>';
    await decorateRates(div);
    expect(div.querySelector('[data-rate-code]').hasAttribute('aria-busy')).toBe(false);
  });

  test('clears the loading state and keeps the fallback when the fetch fails', async () => {
    global.fetch = jest.fn().mockRejectedValue(new Error('network error'));
    const div = document.createElement('div');
    div.innerHTML = '<span data-rate-code="BUSYRATE02" aria-busy="true">fallback</span>';
    await decorateRates(div);
    const span = div.querySelector('[data-rate-code]');
    expect(span.hasAttribute('aria-busy')).toBe(false);
    expect(span.textContent).toBe('fallback');
  });

  test('does not update element text when fetch returns non-zero result_code', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({
        result_code: '1',
        result_content: { Value: '0' },
      }),
    });
    const div = document.createElement('div');
    div.innerHTML = '<span data-rate-code="FETCHRATE02">original</span>';
    await decorateRates(div);
    expect(div.querySelector('[data-rate-code]').textContent).toBe('original');
  });

  test('uses sessionStorage cache when available and fresh', async () => {
    global.fetch = jest.fn();
    const code = 'CACHERATE01';
    const key = `rbc-rate-en-${code}`;
    sessionStorage.setItem(key, JSON.stringify({ time: Date.now(), value: '3.99' }));
    const div = document.createElement('div');
    div.innerHTML = `<span data-rate-code="${code}">fallback</span>`;
    await decorateRates(div);
    expect(div.querySelector('[data-rate-code]').textContent).toBe('3.99%');
    expect(global.fetch).not.toHaveBeenCalled();
  });

  test('handles fetch failure gracefully', async () => {
    global.fetch = jest.fn().mockRejectedValue(new Error('network error'));
    const div = document.createElement('div');
    div.innerHTML = '<span data-rate-code="ERRRATE01">original</span>';
    await decorateRates(div);
    // value should stay as original (empty value string → no update)
    expect(div.querySelector('[data-rate-code]').textContent).toBe('original');
  });

  test('does nothing when root has no rate elements', async () => {
    global.fetch = jest.fn();
    const div = document.createElement('div');
    div.innerHTML = '<p>no rates here</p>';
    await decorateRates(div);
    expect(global.fetch).not.toHaveBeenCalled();
  });
});
