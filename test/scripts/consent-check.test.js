import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

jest.mock('../../scripts/aem.js', () => ({ loadScript: jest.fn() }));

describe('OneTrust banner accessibility', () => {
  let existingWrapper;

  test('preserves the agreed LCP text constraint without clipping consent controls', () => {
    const css = readFileSync(resolve(__dirname, '../../styles/lazy-styles.css'), 'utf8');
    const rule = css.match(/([^{}]+)\{([^{}]+)\}/);
    expect(rule).not.toBeNull();
    expect(rule[2]).toMatch(/max-height:\s*4\.5em\s*!important/);
    expect(rule[2]).toMatch(/overflow-y:\s*auto\s*!important/);
    const banner = document.createElement('div');
    banner.id = 'onetrust-banner-sdk';
    banner.innerHTML = `<div id="onetrust-policy-text">Cookie policy</div>
      <div class="ot-b-addl-desc">Additional policy</div><button>Accept</button>`;
    const selector = rule[1].replace(/\/\*[\s\S]*?\*\//g, '').trim();
    expect(banner.querySelectorAll(selector)).toHaveLength(2);
    expect(banner.matches(selector)).toBe(false);
    expect(banner.querySelector('button').matches(selector)).toBe(false);
  });

  beforeAll(async () => {
    existingWrapper = jest.fn();
    window.OptanonWrapper = existingWrapper;
    await import('../../scripts/consent-check.js');
  });

  beforeEach(() => {
    document.body.innerHTML = '';
    existingWrapper.mockClear();
  });

  afterAll(() => {
    document.body.innerHTML = '';
    delete window.OptanonWrapper;
  });

  test.each(['Privacy', 'Confidentialité'])('names the banner region using %s', (label) => {
    document.body.innerHTML = `<div id="onetrust-banner-sdk" aria-label="${label}">
      <div role="dialog" aria-label="${label}">
        <div id="onetrust-policy-text">Cookie policy</div>
        <div class="ot-b-addl-desc">Additional policy</div>
        <button>Accept</button>
      </div>
    </div>`;
    window.OptanonWrapper();
    const banner = document.getElementById('onetrust-banner-sdk');
    expect(banner.getAttribute('role')).toBe('region');
    expect(banner.getAttribute('aria-label')).toBe(label);
    expect(banner.getAttribute('aria-labelledby')).toBe('onetrust-banner-label');
    expect(document.getElementById('onetrust-banner-label').textContent).toBe(label);
    expect(banner.querySelector('[role="dialog"]')).not.toBeNull();
    expect(banner.querySelector('#onetrust-policy-text').getAttribute('tabindex')).toBe('0');
    expect(banner.querySelector('.ot-b-addl-desc').getAttribute('tabindex')).toBe('0');
    expect(banner.querySelector('button').hasAttribute('tabindex')).toBe(false);
    expect(existingWrapper).toHaveBeenCalledTimes(1);
  });

  test('preserves an existing banner role and remains idempotent', () => {
    document.body.innerHTML = `<div id="onetrust-banner-sdk" role="dialog" aria-label="Privacy">
      <div id="onetrust-policy-text">Cookie policy</div>
    </div>`;
    window.OptanonWrapper();
    const html = document.body.innerHTML;
    window.OptanonWrapper();
    expect(document.body.innerHTML).toBe(html);
    expect(document.getElementById('onetrust-banner-sdk').getAttribute('role')).toBe('dialog');
  });

  test('handles a missing banner and decorates a later SDK callback', () => {
    expect(() => window.OptanonWrapper()).not.toThrow();
    document.body.innerHTML = '<div id="onetrust-banner-sdk" aria-label="Privacy"></div>';
    window.OptanonWrapper();
    expect(document.getElementById('onetrust-banner-sdk').getAttribute('role')).toBe('region');
  });

  test('retains the localized region name after the SDK removes its own label', () => {
    document.body.innerHTML = '<div id="onetrust-banner-sdk" aria-label="Confidentialité"></div>';
    window.OptanonWrapper();
    const banner = document.getElementById('onetrust-banner-sdk');
    banner.removeAttribute('aria-label');
    window.OptanonWrapper();
    expect(banner.getAttribute('aria-labelledby')).toBe('onetrust-banner-label');
    expect(banner.querySelectorAll('#onetrust-banner-label')).toHaveLength(1);
    expect(document.getElementById('onetrust-banner-label').textContent).toBe('Confidentialité');
  });

  test('preserves an existing region label reference', () => {
    document.body.innerHTML = `<span id="policy-label">Cookie information</span>
      <div id="onetrust-banner-sdk" role="region" aria-labelledby="policy-label"></div>`;
    window.OptanonWrapper();
    expect(document.getElementById('onetrust-banner-sdk').getAttribute('aria-labelledby')).toBe('policy-label');
    expect(document.getElementById('onetrust-banner-label')).toBeNull();
  });

  test('restores keyboard access after SDK replacement without moving focus or changing controls', () => {
    document.body.innerHTML = `<div id="onetrust-banner-sdk" aria-label="Privacy">
      <div id="onetrust-policy-text" tabindex="-1">Cookie policy <a href="/privacy">Privacy</a></div>
      <button id="accept">Accept</button>
    </div><div class="ot-b-addl-desc" id="outside">Unrelated content</div>`;
    const accept = document.getElementById('accept');
    accept.focus();
    window.OptanonWrapper();
    expect(document.activeElement).toBe(accept);
    expect(document.getElementById('onetrust-policy-text').tabIndex).toBe(0);
    expect(document.querySelector('#onetrust-policy-text a').hasAttribute('tabindex')).toBe(false);
    expect(document.getElementById('outside').hasAttribute('tabindex')).toBe(false);

    document.getElementById('onetrust-policy-text').outerHTML = '<div id="onetrust-policy-text">Updated policy</div>';
    window.OptanonWrapper();
    expect(document.getElementById('onetrust-policy-text').tabIndex).toBe(0);
    expect(document.activeElement).toBe(accept);
    expect(accept.hasAttribute('tabindex')).toBe(false);
  });
});
