import decorate from '../../../blocks/campus-finder/campus-finder.js';
import { getMetadata } from '../../../scripts/aem.js';

jest.mock('../../../scripts/scripts.js', () => ({ decorateIcons: jest.fn() }));
jest.mock('../../../utils/placeholders.js', () => ({
  __esModule: true,
  default: jest.fn().mockResolvedValue({}),
  SHEETS: { 'fr-CA': 'fr' },
}));

const SHEET = {
  data: {
    data: [
      {
        Key: 'ubc', School: 'University of British Columbia', Branch: 'UBC', Link: 'https://maps.example/ubc', Image: '',
      },
      {
        Key: 'york', School: 'York University', Branch: 'York University', Link: 'https://maps.example/york', Image: '',
      },
      {
        Key: 'other', School: 'Other', Branch: "Didn't find your school?", Link: '', Image: '',
      },
    ],
  },
  fr: {
    data: [{
      Key: 'york', School: 'Université York', Branch: 'Université York', Link: 'https://maps.example/fr/york', Image: '',
    }],
  },
};

function makeBlock() {
  const block = document.createElement('div');
  block.className = 'campus-finder';
  block.innerHTML = `<div><div><h3>Find your On Campus branch</h3>
    <p><a href="/ca/on-campus-branches.json">/ca/on-campus-branches.json</a></p></div></div>`;
  document.body.append(block);
  return block;
}

beforeEach(() => {
  global.fetch = jest.fn().mockResolvedValue({ ok: true, json: async () => SHEET });
  getMetadata.mockImplementation(() => '');
});

afterEach(() => {
  document.body.innerHTML = '';
  delete global.fetch;
});

test('lists the sheet schools in order between the prompt and Other', async () => {
  const block = makeBlock();
  await decorate(block);
  expect(block.querySelector('a[href$=".json"]')).toBeNull();
  const options = [...block.querySelectorAll('option')].map((o) => o.textContent);
  expect(options).toEqual(['Select Your School', 'University of British Columbia', 'York University', 'Other']);
  expect(block.querySelector('select').getAttribute('aria-labelledby')).toBe(block.querySelector('h3').id);
});

test('shows the chosen school, then the Other copy', async () => {
  const block = makeBlock();
  await decorate(block);
  const select = block.querySelector('select');
  select.value = 'ubc';
  select.dispatchEvent(new Event('change'));
  const link = block.querySelector('.campus-finder-result a');
  expect(link.textContent).toBe('UBC');
  expect(link.getAttribute('target')).toBe('_blank');
  expect(block.querySelector('.campus-finder-result h4').textContent).toBe('RBC On Campus');
  select.value = 'other';
  select.dispatchEvent(new Event('change'));
  expect(block.querySelector('.campus-finder-result').textContent).toBe("Didn't find your school?");
});

test('reads the page language tab of the sheet', async () => {
  getMetadata.mockImplementation((key) => (key === 'lang' ? 'fr-CA' : ''));
  const block = makeBlock();
  await decorate(block);
  expect([...block.querySelectorAll('option')].map((o) => o.textContent)).toContain('Université York');
});
