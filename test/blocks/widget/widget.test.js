import decorate, { parseWidgetHref } from '../../../blocks/widget/widget.js';

describe('parseWidgetHref', () => {
  test('parses a path with one subdirectory', () => {
    expect(parseWidgetHref('/widgets/path1/name.html')).toEqual({
      widgetPath: 'path1',
      widgetName: 'name',
    });
  });

  test('parses a path with no subdirectory', () => {
    expect(parseWidgetHref('/widgets/name.html')).toEqual({
      widgetPath: '',
      widgetName: 'name',
    });
  });

  test('parses a nested path with multiple subdirectories', () => {
    expect(parseWidgetHref('/widgets/a/b/c.js')).toEqual({
      widgetPath: 'a/b',
      widgetName: 'c',
    });
  });

  test('strips the .html extension from widgetName', () => {
    const { widgetName } = parseWidgetHref('/widgets/my-widget.html');
    expect(widgetName).toBe('my-widget');
    expect(widgetName).not.toContain('.html');
  });

  test('strips any file extension from widgetName', () => {
    const { widgetName } = parseWidgetHref('/widgets/folder/widget.js');
    expect(widgetName).toBe('widget');
  });
});

describe('decorate', () => {
  let consoleSpy;

  beforeEach(() => {
    global.fetch = jest.fn().mockResolvedValue({
      text: () => Promise.resolve('<p>Widget HTML</p>'),
    });
    consoleSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    consoleSpy.mockRestore();
    delete global.fetch;
  });

  test('applies widgetName class and removes block class', async () => {
    const widget = document.createElement('div');
    widget.classList.add('widget', 'block');
    const a = document.createElement('a');
    a.href = 'http://localhost/widgets/mypath/my-widget.html?theme=dark';
    widget.append(a);
    await decorate(widget);
    expect(widget.classList.contains('my-widget')).toBe(true);
    expect(widget.classList.contains('block')).toBe(false);
  });

  test('sets dataset.source and applies searchParams as dataset properties', async () => {
    const widget = document.createElement('div');
    widget.classList.add('widget', 'block');
    const a = document.createElement('a');
    a.href = 'http://localhost/widgets/mypath/my-widget.html?theme=dark';
    widget.append(a);
    await decorate(widget);
    expect(widget.dataset.source).toBeTruthy();
    expect(widget.dataset.theme).toBe('dark');
  });

  test('sets widget.innerHTML from fetch response', async () => {
    const widget = document.createElement('div');
    widget.classList.add('widget');
    const a = document.createElement('a');
    a.href = 'http://localhost/widgets/content.html';
    widget.append(a);
    global.fetch = jest.fn().mockResolvedValue({
      text: () => Promise.resolve('<span>Content</span>'),
    });
    await decorate(widget);
    expect(widget.innerHTML).toBe('<span>Content</span>');
  });

  test('renames widget-wrapper and widget-container classes', async () => {
    const container = document.createElement('div');
    container.className = 'widget-container';
    const wrapper = document.createElement('div');
    wrapper.className = 'widget-wrapper';
    const widget = document.createElement('div');
    widget.classList.add('widget', 'block');
    const a = document.createElement('a');
    a.href = 'http://localhost/widgets/my-widget.html';
    widget.append(a);
    wrapper.append(widget);
    container.append(wrapper);
    await decorate(widget);
    expect(wrapper.classList.contains('my-widget-wrapper')).toBe(true);
    expect(wrapper.classList.contains('widget-wrapper')).toBe(false);
    expect(container.classList.contains('my-widget-container')).toBe(true);
    expect(container.classList.contains('widget-container')).toBe(false);
  });

  test('catches fetch errors and resolves without throwing', async () => {
    const widget = document.createElement('div');
    const a = document.createElement('a');
    a.href = 'http://localhost/widgets/bad-widget.html';
    widget.append(a);
    global.fetch = jest.fn().mockRejectedValue(new Error('Network failure'));
    await expect(decorate(widget)).resolves.toBeUndefined();
    expect(consoleSpy).toHaveBeenCalled();
  });

  test('handles widget with no subdirectory in URL', async () => {
    const widget = document.createElement('div');
    widget.classList.add('block');
    const a = document.createElement('a');
    a.href = 'http://localhost/widgets/simple.html';
    widget.append(a);
    await decorate(widget);
    expect(widget.classList.contains('simple')).toBe(true);
  });

  test('does not throw when wrapper and container elements are absent', async () => {
    const widget = document.createElement('div');
    widget.classList.add('widget', 'block');
    const a = document.createElement('a');
    a.href = 'http://localhost/widgets/standalone.html';
    widget.append(a);
    await expect(decorate(widget)).resolves.toBeUndefined();
    expect(widget.classList.contains('standalone')).toBe(true);
  });

  test('calls loadCSS with widget css URL', async () => {
    const { loadCSS } = await import('../../../scripts/aem.js');
    const widget = document.createElement('div');
    widget.classList.add('widget');
    const a = document.createElement('a');
    a.href = 'http://localhost/widgets/subdir/themed.html';
    widget.append(a);
    await decorate(widget);
    expect(loadCSS).toHaveBeenCalledWith(
      expect.stringContaining('themed.css'),
    );
  });
});
