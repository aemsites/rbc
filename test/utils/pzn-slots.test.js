import {
  fragmentPath, isModalPath, isModalSlot, ownedSlot, ownedSlots,
} from '../../utils/pzn-slots.js';

const SHEET = {
  data: [
    { page: '/bank-accounts, /fr/comptes-bancaires', slot: 'tab', agent: 'a-tab' },
    { page: '/bank-accounts', slot: 'hero', agent: 'a-hero' },
    { page: '/bank-accounts', slot: 'bank-account-intro', 'stage-agent': 'a-intro' },
    { page: '/bank-accounts', slot: 'tiles', agent: '' },
    { page: '/bank-accounts/chequing-accounts, /personal', slot: 'prospect-test', agent: 'a-pure' },
  ],
};

describe('pzn slot ownership', () => {
  test('the prospect test and engine own the hero, other rows their own slot', () => {
    expect(ownedSlot('prospect-test')).toBe('hero');
    expect(ownedSlot('prospect-engine')).toBe('hero');
    expect(ownedSlot('promo')).toBe('promo');
    expect(ownedSlot('')).toBe('hero');
  });

  test('a page owns the slots its rows name, once a row has an agent in any column', () => {
    expect([...ownedSlots(SHEET, '/bank-accounts')].sort()).toEqual(['bank-account-intro', 'hero', 'tab']);
    expect([...ownedSlots(SHEET, '/bank-accounts/')].sort()).toEqual(['bank-account-intro', 'hero', 'tab']);
    expect([...ownedSlots(SHEET, '/personal')]).toEqual(['hero']);
    expect([...ownedSlots(SHEET, '/bank-accounts/savings-accounts')]).toEqual([]);
  });

  test('reads the sheet in DA\'s tab format and tolerates no sheet', () => {
    expect([...ownedSlots({ ':names': ['data'], data: { data: SHEET.data } }, '/personal')]).toEqual(['hero']);
    expect(ownedSlots(null, '/personal').size).toBe(0);
  });
});

describe('pzn fragment path', () => {
  const section = (attrs) => {
    const el = document.createElement('div');
    Object.entries(attrs).forEach(([name, value]) => el.setAttribute(name, value));
    return el;
  };

  test('a slot\'s own variant row wins over its folder', () => {
    const el = section({ 'data-pzn-fragments': '/fragments/pzn/hero/', 'data-pzn-hisa': '/elsewhere/hisa' });
    expect(fragmentPath(el, 'hisa')).toBe('/elsewhere/hisa');
    expect(fragmentPath(el, 'd2d')).toBe('/fragments/pzn/hero/d2d');
    expect(fragmentPath(section({}), 'd2d')).toBeNull();
  });
});

describe('pzn modal slots', () => {
  test('a same-site /modals/ path opens as a modal', () => {
    expect(isModalPath('/fragments/pzn/modals/student-check')).toBe(true);
    expect(isModalPath('/fr/fragments/pzn/modals/student-check')).toBe(true);
    expect(isModalPath('/fragments/pzn/pba-hero/student')).toBe(false);
    expect(isModalPath('https://example.com/modals/x')).toBe(false);
    expect(isModalPath(null)).toBe(false);
  });

  test('a slot whose folder or rows are modals is a modal slot', () => {
    const slot = (attrs) => {
      const el = document.createElement('div');
      Object.entries(attrs).forEach(([name, value]) => el.setAttribute(name, value));
      return el;
    };
    expect(isModalSlot(slot({ 'data-pzn-slot': 'modal', 'data-pzn-fragments': '/fragments/pzn/modals' }))).toBe(true);
    expect(isModalSlot(slot({ 'data-pzn-slot': 'modal', 'data-pzn-fragments': '/fragments/pzn/modals/' }))).toBe(true);
    expect(isModalSlot(slot({ 'data-pzn-slot': 'modal', 'data-pzn-student': '/fragments/pzn/modals/student-check' }))).toBe(true);
    expect(isModalSlot(slot({ 'data-pzn-slot': 'hero', 'data-pzn-fragments': '/fragments/pzn/pba-hero' }))).toBe(false);
  });
});
