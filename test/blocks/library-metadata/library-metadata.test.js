import decorate from '../../../blocks/library-metadata/library-metadata.js';

describe('Library metadata', () => {
  beforeEach(() => {
    document.body.className = '';
    document.body.innerHTML = '';
  });

  test('presents design guidance without changing existing metadata or rich content', () => {
    document.body.innerHTML = `<div class="library-metadata">
      <div><div><p>name</p></div><div><p>Cards (Icons)</p></div></div>
      <div><div><p>description</p></div><div><p>The original <strong>description</strong>.</p></div></div>
      <div><div><p>design-guidance</p></div><div>
        <p><strong>Backgrounds:</strong> choose an existing treatment.</p>
        <p>Read the <a href="/docs/enablement/formatting-cheatsheet">formatting guide</a>.</p>
      </div></div>
      <div><div><p>searchtags</p></div><div><p>features, benefits</p></div></div>
    </div>`;
    const block = document.querySelector('.library-metadata');
    const [name, description, guidance, tags] = block.children;
    const existing = [name, description, tags].map((row) => row.outerHTML);
    const value = guidance.lastElementChild;
    const link = value.querySelector('a');
    const html = value.innerHTML;

    decorate(block);

    expect(document.body.classList.contains('library-page')).toBe(true);
    expect([name, description, tags].map((row) => row.outerHTML)).toEqual(existing);
    expect(guidance.firstElementChild.textContent).toBe('Design guidance');
    expect(guidance.lastElementChild).toBe(value);
    expect(value.innerHTML).toBe(html);
    expect(value.querySelector('a')).toBe(link);
  });

  test('supports existing entries without guidance and preserves incomplete or unknown rows', () => {
    document.body.innerHTML = `<div class="library-metadata">
      <div><div><p>name</p></div><div><p>Cards</p></div></div>
      <div><div><p>description</p></div><div><p>Original description.</p></div></div>
      <div><div><p>design-guidance</p></div></div>
      <div></div>
      <div><div></div><div><p>Unlabelled content.</p></div></div>
      <div><div><p>future-field</p></div><div><p>Keep this content.</p></div></div>
    </div>`;
    const block = document.querySelector('.library-metadata');
    const original = block.innerHTML;

    expect(() => decorate(block)).not.toThrow();

    expect(block.innerHTML).toBe(original);
    expect(document.body.classList.contains('library-page')).toBe(true);
  });
});
