import decorateTooltips from '../../utils/tooltips.js';

function stubPopover(tip) {
  tip.open = false;
  const { matches } = tip;
  tip.matches = (sel) => (sel === ':popover-open' ? tip.open : matches.call(tip, sel));
  tip.showPopover = () => {
    tip.open = true;
    const event = new Event('toggle');
    event.newState = 'open';
    tip.dispatchEvent(event);
  };
  tip.hidePopover = () => { tip.open = false; };
}

describe('decorateTooltips dismissal', () => {
  let tips;

  beforeEach(() => {
    global.fetch = jest.fn(() => Promise.resolve({
      ok: true,
      json: () => Promise.resolve({ data: [{ Key: 'a', Text: 'A' }, { Key: 'b', Text: 'B' }] }),
    }));
    document.body.innerHTML = '<main><p><a href="#tooltip-a">A</a> <a href="#tooltip-b">B</a></p><p id="out">x</p></main>';
    decorateTooltips(document.querySelector('main'));
    tips = [...document.querySelectorAll('.tooltip[popover]')];
    tips.forEach(stubPopover);
  });

  test('opening one tooltip closes the others', () => {
    tips[0].showPopover();
    tips[1].showPopover();
    expect(tips.map((t) => t.open)).toEqual([false, true]);
  });

  test('clicking outside closes open tooltips', () => {
    tips[0].showPopover();
    document.getElementById('out').click();
    expect(tips[0].open).toBe(false);
  });

  test('clicks inside the tooltip or on its own trigger leave it to the browser', () => {
    tips[0].showPopover();
    tips[0].click();
    document.querySelector(`[popovertarget="${tips[0].id}"]`).click();
    expect(tips[0].open).toBe(true);
  });

  test('Escape closes open tooltips', () => {
    tips[1].showPopover();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(tips[1].open).toBe(false);
  });

  test('adds a close button that hides its own tooltip', async () => {
    await new Promise((resolve) => { setTimeout(resolve); });
    const close = tips[0].querySelector('button.tooltip-close');
    expect(close.getAttribute('popovertarget')).toBe(tips[0].id);
    expect(close.getAttribute('popovertargetaction')).toBe('hide');
    expect(close.getAttribute('aria-label')).toBeTruthy();
  });
});
