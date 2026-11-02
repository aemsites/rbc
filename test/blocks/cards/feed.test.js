import loadFeed from '../../../blocks/cards/feed.js';

const block = () => {
  const el = document.createElement('div');
  el.innerHTML = '<div><div><p><a href="https://example.com/wp-json">x</a></p></div></div>';
  return el;
};

describe('cards feed', () => {
  afterEach(() => { delete global.fetch; });

  test('builds one card row per post', async () => {
    global.fetch = jest.fn(() => Promise.resolve({
      ok: true,
      json: () => Promise.resolve([
        {
          link: 'https://example.com/a', title: { rendered: 'A &amp; B' }, featured_img: 'https://example.com/a.jpg', _embedded: { 'wp:featuredmedia': [{ alt_text: 'alt a' }] },
        },
        { link: 'https://example.com/b', title: { rendered: 'B' } },
      ]),
    }));
    const el = block();
    await loadFeed(el);
    expect(global.fetch.mock.calls[0][0]).toBe('https://example.com/wp-json');
    expect(el.children).toHaveLength(2);
    expect(el.querySelector('h3 a').textContent).toBe('A & B');
    expect(el.querySelector('img').alt).toBe('alt a');
    expect(el.children[1].querySelector('img')).toBeNull();
  });

  test('empties the block when the feed fails', async () => {
    global.fetch = jest.fn(() => Promise.reject(new Error('offline')));
    const el = block();
    await loadFeed(el);
    expect(el.children).toHaveLength(0);
  });
});
