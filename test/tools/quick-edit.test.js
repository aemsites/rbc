import { quickEditOrigin } from '../../tools/quick-edit/quick-edit.js';

describe('quickEditOrigin', () => {
  it('loads a da-nx branch', () => {
    expect(quickEditOrigin('secsel2')).toBe('https://secsel2--da-nx--adobe.aem.live');
  });

  it('loads local da-nx', () => {
    expect(quickEditOrigin('local')).toBe('http://localhost:6456');
  });

  it.each([null, '', 'on', '{"detail":{}}', 'evil.com/x'])('leaves %p to the proxy', (ref) => {
    expect(quickEditOrigin(ref)).toBeNull();
  });
});
