import decorate from '../../../blocks/carousel/carousel.js';

// ── global mocks ──────────────────────────────────────────────────────────────

let intersectionCallback;

beforeAll(() => {
  global.IntersectionObserver = class {
    constructor(cb) { intersectionCallback = cb; }

    observe() {}

    disconnect() {}
  };
  global.ResizeObserver = class {
    observe() {}

    disconnect() {}
  };
  // jsdom doesn't implement Element.prototype.scrollTo
  Element.prototype.scrollTo = jest.fn();
});

afterEach(() => {
  jest.clearAllMocks();
});

// ── helpers ───────────────────────────────────────────────────────────────────

/**
 * Build a carousel block element.
 * @param {string[]} classes  extra classes beyond 'carousel'
 * @param {...string[][]} rows  each row is an array of column HTML strings
 */
function makeBlock(classes, ...rows) {
  const block = document.createElement('div');
  block.classList.add('carousel', ...classes);
  rows.forEach((cells) => {
    const row = document.createElement('div');
    cells.forEach((html) => {
      const col = document.createElement('div');
      col.innerHTML = html;
      row.append(col);
    });
    block.append(row);
  });
  return block;
}

// ── basic structure ───────────────────────────────────────────────────────────

describe('decorate', () => {
  test('creates ul.carousel-slides track element in the block', async () => {
    const block = makeBlock(
      [],
      ['<h2>Slide 1</h2><p>Content for slide one</p>'],
      ['<h2>Slide 2</h2><p>Content for slide two</p>'],
    );
    await decorate(block);
    expect(block.querySelector('ul.carousel-slides')).not.toBeNull();
  });

  test('sets role=region and aria-roledescription on the block', async () => {
    const block = makeBlock(
      [],
      ['<h2>A</h2>'],
      ['<h2>B</h2>'],
    );
    await decorate(block);
    expect(block.getAttribute('role')).toBe('region');
    expect(block.getAttribute('aria-roledescription')).toBe('Carousel');
  });

  test('assigns a unique carousel id to each block', async () => {
    const b1 = makeBlock([], ['<h2>S1</h2>'], ['<h2>S2</h2>']);
    const b2 = makeBlock([], ['<h2>S1</h2>'], ['<h2>S2</h2>']);
    await decorate(b1);
    await decorate(b2);
    expect(b1.id).not.toBe(b2.id);
    expect(b1.id).toMatch(/^carousel-\d+$/);
  });

  // ── single-slide behaviour ────────────────────────────────────────────────

  test('single slide: no nav, no prev/next buttons', async () => {
    const block = makeBlock([], ['<h2>Only Slide</h2>']);
    await decorate(block);
    expect(block.querySelector('nav')).toBeNull();
    expect(block.querySelector('.slide-prev')).toBeNull();
    expect(block.querySelector('.slide-next')).toBeNull();
  });

  test('single slide: still creates a carousel-slide element', async () => {
    const block = makeBlock([], ['<h2>Only Slide</h2>']);
    await decorate(block);
    expect(block.querySelectorAll('.carousel-slide').length).toBe(1);
  });

  // ── multi-slide behaviour ─────────────────────────────────────────────────

  test('multi-slide: creates prev and next navigation buttons', async () => {
    const block = makeBlock(
      [],
      ['<h2>Slide 1</h2>'],
      ['<h2>Slide 2</h2>'],
    );
    await decorate(block);
    expect(block.querySelector('.slide-prev')).not.toBeNull();
    expect(block.querySelector('.slide-next')).not.toBeNull();
  });

  test('multi-slide: creates a progress bar for plain carousel', async () => {
    const block = makeBlock(
      [],
      ['<h2>Slide 1</h2>'],
      ['<h2>Slide 2</h2>'],
    );
    await decorate(block);
    expect(block.querySelector('.carousel-progress')).not.toBeNull();
  });

  test('multi-slide: each row becomes a .carousel-slide', async () => {
    const block = makeBlock(
      [],
      ['<h2>A</h2>'],
      ['<h2>B</h2>'],
      ['<h2>C</h2>'],
    );
    await decorate(block);
    expect(block.querySelectorAll('.carousel-slide').length).toBe(3);
  });

  // ── dark class ────────────────────────────────────────────────────────────

  test('dark: automatically adds single class', async () => {
    const block = makeBlock(['dark'], ['<h2>S1</h2>'], ['<h2>S2</h2>']);
    await decorate(block);
    expect(block.classList.contains('single')).toBe(true);
  });

  test('dark: creates slide indicators (ol.carousel-slide-indicators)', async () => {
    const block = makeBlock(['dark'], ['<h2>S1</h2>'], ['<h2>S2</h2>']);
    await decorate(block);
    expect(block.querySelector('.carousel-slide-indicators')).not.toBeNull();
  });

  test('dark: each slide gets a corresponding indicator button', async () => {
    const block = makeBlock(['dark'], ['<h2>S1</h2>'], ['<h2>S2</h2>'], ['<h2>S3</h2>']);
    await decorate(block);
    expect(block.querySelectorAll('.carousel-slide-indicator').length).toBe(3);
  });

  // ── single (non-dark / pill) ──────────────────────────────────────────────

  test('single (non-dark): creates slide indicators', async () => {
    jest.useFakeTimers();
    const block = makeBlock(['single'], ['<h2>S1</h2>'], ['<h2>S2</h2>']);
    await decorate(block);
    expect(block.querySelector('.carousel-slide-indicators')).not.toBeNull();
    jest.useRealTimers();
  });

  test('single (non-dark) pill: autoplay creates a pause button', async () => {
    jest.useFakeTimers();
    const block = makeBlock(['single'], ['<h2>S1</h2>'], ['<h2>S2</h2>']);
    await decorate(block);
    expect(block.querySelector('.slide-pause')).not.toBeNull();
    jest.useRealTimers();
  });

  test('autoplay: pause button starts in playing state (aria-label=Pause)', async () => {
    jest.useFakeTimers();
    const block = makeBlock(['single'], ['<h2>S1</h2>'], ['<h2>S2</h2>']);
    await decorate(block);
    const btn = block.querySelector('.slide-pause');
    // matchMedia returns matches:false → !false → play(true) → aria-label='Pause'
    expect(btn.getAttribute('aria-label')).toBe('Pause');
    jest.useRealTimers();
  });

  test('autoplay: clicking pause button toggles to paused state', async () => {
    jest.useFakeTimers();
    const block = makeBlock(['single'], ['<h2>S1</h2>'], ['<h2>S2</h2>']);
    await decorate(block);
    const btn = block.querySelector('.slide-pause');
    btn.click();
    expect(btn.getAttribute('aria-label')).toBe('Play');
    expect(btn.classList.contains('paused')).toBe(true);
    jest.useRealTimers();
  });

  test('autoplay: clicking pause again resumes playback', async () => {
    jest.useFakeTimers();
    const block = makeBlock(['single'], ['<h2>S1</h2>'], ['<h2>S2</h2>']);
    await decorate(block);
    const btn = block.querySelector('.slide-pause');
    btn.click(); // pause
    btn.click(); // resume
    expect(btn.getAttribute('aria-label')).toBe('Pause');
    expect(btn.classList.contains('paused')).toBe(false);
    jest.useRealTimers();
  });

  // ── vantage ───────────────────────────────────────────────────────────────

  test('vantage: first row becomes .carousel-lead', async () => {
    const block = makeBlock(
      ['vantage'],
      ['<p>Lead content</p>'],
      ['<h2>Slide 1</h2>'],
      ['<h2>Slide 2</h2>'],
    );
    await decorate(block);
    expect(block.querySelector('.carousel-lead')).not.toBeNull();
  });

  test('vantage: creates a progress bar under the track', async () => {
    const block = makeBlock(
      ['vantage'],
      ['<p>Lead</p>'],
      ['<h2>S1</h2>'],
      ['<h2>S2</h2>'],
    );
    await decorate(block);
    expect(block.querySelector('nav .carousel-progress')).not.toBeNull();
  });

  // ── vantage, collapsible ──────────────────────────────────────────────────

  const collapsibleLead = '<p><picture><img src="logo.svg" alt="RBC Vantage"></picture></p>'
    + '<p>Your bank account unlocks <a href="/vantage">more</a>.</p>'
    + '<h2>Unlock More</h2><p>Lead copy.</p>';

  const makeCollapsible = (lead = collapsibleLead) => makeBlock(
    ['vantage', 'collapsible'],
    [lead],
    ['<h3>Avion Rewards</h3><p>Offers</p>', '<picture><img src="a.png" alt=""></picture>'],
    ['<h3>Card Lock</h3><p>Lock it</p>', '<picture><img src="b.png" alt=""></picture>'],
  );

  test('collapsible: the lines before the lead heading become a collapsed toggle', async () => {
    const block = makeCollapsible();
    await decorate(block);
    const toggle = block.querySelector(':scope > button.carousel-toggle');
    const panel = block.querySelector(':scope > .carousel-panel');
    expect(toggle.type).toBe('button');
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(toggle.getAttribute('aria-controls')).toBe(panel.id);
    expect(panel.hidden).toBe(true);
    expect(toggle.querySelector('.carousel-toggle-logo img').alt).toBe('RBC Vantage');
    expect(toggle.querySelector('.carousel-toggle-text').textContent).toBe('Your bank account unlocks more.');
    expect(toggle.querySelector('a, p, h2')).toBeNull();
    expect(panel.querySelector('.carousel-lead h2').textContent).toBe('Unlock More');
    expect(panel.querySelector('.carousel-slides')).not.toBeNull();
    expect(panel.querySelector('.slide-next')).not.toBeNull();
  });

  test('collapsible: the panel is the labelled carousel region', async () => {
    const block = makeCollapsible();
    await decorate(block);
    const toggle = block.querySelector('.carousel-toggle');
    const panel = block.querySelector('.carousel-panel');
    expect(block.hasAttribute('role')).toBe(false);
    expect(panel.getAttribute('role')).toBe('region');
    expect(panel.getAttribute('aria-roledescription')).toBe('Carousel');
    expect(panel.getAttribute('aria-labelledby')).toBe(toggle.id);
  });

  test('collapsible: the toggle opens and closes the panel, repeatedly', async () => {
    const block = makeCollapsible();
    await decorate(block);
    const toggle = block.querySelector('.carousel-toggle');
    const panel = block.querySelector('.carousel-panel');
    toggle.click();
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(panel.hidden).toBe(false);
    expect(panel.inert).toBe(false);
    toggle.click();
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(panel.hidden).toBe(true);
    for (let i = 0; i < 5; i += 1) toggle.click();
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(panel.hidden).toBe(false);
  });

  test('collapsible: stays expanded when the lead has no heading or nothing before it', async () => {
    const noHeading = makeCollapsible('<p>Only a line</p><p>And copy</p>');
    const nothingBefore = makeCollapsible('<h2>Unlock More</h2><p>Lead copy.</p>');
    await decorate(noHeading);
    await decorate(nothingBefore);
    [noHeading, nothingBefore].forEach((block) => {
      expect(block.querySelector('.carousel-toggle')).toBeNull();
      expect(block.querySelector('.carousel-panel')).toBeNull();
      expect(block.getAttribute('role')).toBe('region');
      expect(block.querySelector(':scope > .carousel-lead')).not.toBeNull();
    });
  });

  test('collapsible: ignored on carousels without a vantage lead', async () => {
    const block = makeBlock(['collapsible'], ['<h2>Slide 1</h2>'], ['<h2>Slide 2</h2>']);
    await decorate(block);
    expect(block.querySelector('.carousel-toggle')).toBeNull();
  });

  test('vantage without collapsible keeps its lead and controls expanded', async () => {
    const block = makeBlock(['vantage'], [collapsibleLead], ['<h3>S1</h3>'], ['<h3>S2</h3>']);
    await decorate(block);
    expect(block.querySelector('.carousel-toggle')).toBeNull();
    const lead = block.querySelector(':scope > .carousel-lead');
    expect(lead.textContent).toContain('Your bank account unlocks more.');
    expect(lead.querySelector('h2')).not.toBeNull();
    expect(block.getAttribute('role')).toBe('region');
  });

  // ── slide column classes ──────────────────────────────────────────────────

  test('image-only column gets carousel-slide-image class', async () => {
    const block = makeBlock(
      [],
      ['<h2>Text</h2>', '<picture><img src="t.jpg" alt=""></picture>'],
      ['<h2>S2</h2>', '<p>text</p>'],
    );
    await decorate(block);
    const firstSlide = block.querySelectorAll('.carousel-slide')[0];
    expect(firstSlide.querySelector('.carousel-slide-image')).not.toBeNull();
  });

  test('content column gets carousel-slide-content class', async () => {
    const block = makeBlock(
      [],
      ['<h2>Text</h2>', '<p>Extra content</p>'],
      ['<h2>S2</h2>'],
    );
    await decorate(block);
    const firstSlide = block.querySelectorAll('.carousel-slide')[0];
    expect(firstSlide.querySelector('.carousel-slide-content')).not.toBeNull();
  });

  // ── aria-labelledby ───────────────────────────────────────────────────────

  test('slide aria-labelledby points to its heading id', async () => {
    const block = makeBlock(
      [],
      ['<h2 id="h1">Slide One</h2>'],
      ['<h2 id="h2">Slide Two</h2>'],
    );
    await decorate(block);
    const slides = block.querySelectorAll('.carousel-slide');
    expect(slides[0].getAttribute('aria-labelledby')).toBe('h1');
    expect(slides[1].getAttribute('aria-labelledby')).toBe('h2');
  });

  // ── tile class ────────────────────────────────────────────────────────────

  test('tile class: slides are decorated with tile CSS class', async () => {
    const block = makeBlock(
      ['tile'],
      ['<h2>Tile 1</h2><p>Content</p>'],
      ['<h2>Tile 2</h2><p>Content</p>'],
    );
    await decorate(block);
    const slides = block.querySelectorAll('.carousel-slide');
    expect(slides[0].classList.contains('tile')).toBe(true);
    expect(slides[1].classList.contains('tile')).toBe(true);
  });

  // ── navigation buttons ────────────────────────────────────────────────────

  test('clicking slide-prev triggers scrollTo (shows last slide when at start)', async () => {
    const block = makeBlock(
      [],
      ['<h2>S1</h2>'],
      ['<h2>S2</h2>'],
      ['<h2>S3</h2>'],
    );
    await decorate(block);
    block.querySelector('.slide-prev').click();
    // In jsdom scrollLeft=0 → atStart=true → showSlide(last) → scrollTo called
    expect(Element.prototype.scrollTo).toHaveBeenCalled();
  });

  test('clicking slide-next triggers scrollTo (shows first slide when at end)', async () => {
    const block = makeBlock(
      [],
      ['<h2>S1</h2>'],
      ['<h2>S2</h2>'],
    );
    await decorate(block);
    block.querySelector('.slide-next').click();
    expect(Element.prototype.scrollTo).toHaveBeenCalled();
  });

  // ── indicator buttons ─────────────────────────────────────────────────────

  test('clicking an indicator button triggers scrollTo for that slide', async () => {
    jest.useFakeTimers();
    const block = makeBlock(
      ['single'],
      ['<h2>S1</h2>'],
      ['<h2>S2</h2>'],
      ['<h2>S3</h2>'],
    );
    await decorate(block);
    const indicators = block.querySelectorAll('.carousel-slide-indicator');
    expect(indicators.length).toBe(3);
    indicators[2].querySelector('button').click();
    expect(Element.prototype.scrollTo).toHaveBeenCalled();
    jest.useRealTimers();
  });

  // ── IntersectionObserver / updateActiveSlide ──────────────────────────────

  test('updateActiveSlide: marks intersecting slide as active (dataset and aria-hidden)', async () => {
    const block = makeBlock(['dark'], ['<h2>S1</h2>'], ['<h2>S2</h2>']);
    await decorate(block);
    const slides = block.querySelectorAll('.carousel-slide');
    intersectionCallback([{ isIntersecting: true, target: slides[1] }]);
    expect(block.dataset.activeSlide).toBe('1');
    expect(slides[0].getAttribute('aria-hidden')).toBe('true');
    expect(slides[1].getAttribute('aria-hidden')).toBe('false');
  });

  test('updateActiveSlide: non-intersecting entry is ignored', async () => {
    const block = makeBlock(['dark'], ['<h2>S1</h2>'], ['<h2>S2</h2>']);
    await decorate(block);
    intersectionCallback([{ isIntersecting: false, target: block.querySelectorAll('.carousel-slide')[1] }]);
    expect(block.dataset.activeSlide).toBeUndefined();
  });

  test('updateActiveSlide: active indicator gets disabled+aria-current; others are cleared', async () => {
    jest.useFakeTimers();
    const block = makeBlock(
      ['single'],
      ['<h2>S1</h2>'],
      ['<h2>S2</h2>'],
    );
    await decorate(block);
    const slides = block.querySelectorAll('.carousel-slide');
    intersectionCallback([{ isIntersecting: true, target: slides[0] }]);
    const buttons = block.querySelectorAll('.carousel-slide-indicator button');
    expect(buttons[0].hasAttribute('disabled')).toBe(true);
    expect(buttons[0].getAttribute('aria-current')).toBe('true');
    expect(buttons[1].hasAttribute('disabled')).toBe(false);
    expect(buttons[1].hasAttribute('aria-current')).toBe(false);
    jest.useRealTimers();
  });

  test('updateActiveSlide: links in non-active slides get tabindex=-1', async () => {
    const block = makeBlock(
      ['dark'],
      ['<h2>S1</h2><a href="#">Link A</a>'],
      ['<h2>S2</h2><a href="#">Link B</a>'],
    );
    await decorate(block);
    const slides = block.querySelectorAll('.carousel-slide');
    intersectionCallback([{ isIntersecting: true, target: slides[1] }]);
    const linkInSlide0 = slides[0].querySelector('a');
    expect(linkInSlide0.getAttribute('tabindex')).toBe('-1');
    // active slide links should have tabindex removed
    const linkInSlide1 = slides[1].querySelector('a');
    expect(linkInSlide1.hasAttribute('tabindex')).toBe(false);
  });
});

// ── flip: navy cards that turn over (front | back) ────────────────────────────

describe('decorate (flip)', () => {
  const FRONT_ART = '<p><picture><img src="art.png" alt=""></picture></p><h3 id="ion">RBC ION+ Visa</h3><p>Get rewarded</p>';
  const FRONT_PHOTO = '<h3 id="gosmart">RBC Direct Investing</h3><p>Get $100</p><p><picture><img src="photo.jpg" alt=""></picture></p>';
  const BACK = '<p><em>Limited time offer</em></p><h3>Details</h3><p><strong>$48 Annual Fee Rebate</strong></p><p>Students get a rebate.</p><p><a href="/learn">Learn More</a></p>';

  const flipBlock = () => makeBlock(
    ['flip'],
    [FRONT_ART, BACK],
    [FRONT_PHOTO, BACK],
  );

  test('builds a navy front and back face per row', async () => {
    const block = flipBlock();
    await decorate(block);
    const cards = block.querySelectorAll('.carousel-slide.flip-card');
    expect(cards.length).toBe(2);
    cards.forEach((card) => {
      expect(card.querySelector('.flip-card-front').classList.contains('tile-navy')).toBe(true);
      expect(card.querySelector('.flip-card-back').classList.contains('tile-navy')).toBe(true);
    });
  });

  test('ignores an extra cell after front | back', async () => {
    const block = makeBlock(['flip'], [FRONT_ART, BACK, 'light-gradient']);
    await decorate(block);
    const card = block.querySelector('.flip-card');
    expect(card.querySelector('.flip-card-front').classList.contains('tile-light-gradient')).toBe(false);
    expect(card.textContent).not.toContain('light-gradient');
  });

  test('a picture opening the front is art; one ending it is the photo behind the copy', async () => {
    const block = flipBlock();
    await decorate(block);
    const [art, photo] = block.querySelectorAll('.flip-card-front');
    expect(art.querySelector('.flip-card-art img').getAttribute('src')).toBe('art.png');
    expect(art.querySelector('.flip-card-background')).toBeNull();
    expect(photo.querySelector('.flip-card-background img').getAttribute('src')).toBe('photo.jpg');
    expect(photo.classList.contains('flip-card-photo')).toBe(true);
  });

  test('labels the slide by its front title and marks the back pill', async () => {
    const block = flipBlock();
    await decorate(block);
    const card = block.querySelector('.flip-card');
    expect(card.getAttribute('aria-labelledby')).toBe('ion');
    expect(card.querySelector('.flip-card-back .tile-pill').textContent).toBe('Limited time offer');
  });

  test('"Explore More" turns the card over and the back button turns it back', async () => {
    const block = flipBlock();
    await decorate(block);
    const card = block.querySelector('.flip-card');
    const front = card.querySelector('.flip-card-front');
    const back = card.querySelector('.flip-card-back');
    const explore = front.querySelector('.flip-card-toggle');
    expect(explore.textContent).toBe('Explore More');
    expect(explore.getAttribute('aria-controls')).toBe(back.id);
    expect(back.inert).toBe(true);

    explore.click();
    expect(card.classList.contains('flipped')).toBe(true);
    expect(explore.getAttribute('aria-expanded')).toBe('true');
    expect(front.inert).toBe(true);
    expect(back.inert).toBe(false);

    back.querySelector('.flip-card-return').click();
    expect(card.classList.contains('flipped')).toBe(false);
    expect(explore.getAttribute('aria-expanded')).toBe('false');
    expect(back.inert).toBe(true);
  });

  test('Escape on the back turns the card back', async () => {
    const block = flipBlock();
    await decorate(block);
    const card = block.querySelector('.flip-card');
    card.querySelector('.flip-card-front .flip-card-toggle').click();
    card.querySelector('.flip-card-back').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(card.classList.contains('flipped')).toBe(false);
  });
});
