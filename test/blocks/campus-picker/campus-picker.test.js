import decorate, { readCampuses } from '../../../blocks/campus-picker/campus-picker.js';

const BLOCK = `<div class="campus-picker">
  <div><div><picture><img src="/campus.png" alt=""></picture></div><div><p><img src="/logo.png" alt="RBC On Campus"></p><h3>Find your On Campus branch</h3><p>Didn't find your school?</p></div></div>
  <div><div>label</div><div>Select Your School</div></div>
  <div><div><picture><img src="/ualberta.jpg" alt=""></picture></div><div><h4>RBC On Campus</h4><p><a href="https://maps.rbcroyalbank.com/AB-EDMONTON-branch-3286">University of Alberta</a></p></div></div>
  <div><div><h4>RBC On Campus</h4><p><a href="https://maps.rbcroyalbank.com/ON-THUNDER-BAY-branch-4188">Lakehead University</a></p><p>Languages: English, Hindi</p></div></div>
</div>`;

const setup = () => {
  document.body.innerHTML = BLOCK;
  return document.querySelector('.campus-picker');
};

test('reads the intro, the prompt and one campus per branch row', () => {
  const { intro, label, campuses } = readCampuses(setup());
  expect(intro).toHaveLength(2);
  expect(label).toBe('Select Your School');
  expect(campuses.map((c) => c.name)).toEqual(['University of Alberta', 'Lakehead University']);
  expect(Boolean(campuses[0].picture)).toBe(true);
  expect(campuses[1].picture).toBeNull();
});

test('shows only the chosen campus card', () => {
  const block = setup();
  decorate(block);
  const select = block.querySelector('select');
  expect([...select.options].map((o) => o.textContent)).toEqual(['Select Your School', 'University of Alberta', 'Lakehead University']);
  expect(block.querySelector(`label[for="${select.id}"]`)).not.toBeNull();
  const cards = [...block.querySelectorAll('.campus-picker-card')];
  expect(cards.every((c) => c.hidden)).toBe(true);

  select.value = '1';
  select.dispatchEvent(new Event('change'));
  expect(cards.map((c) => c.hidden)).toEqual([true, false]);
  expect(cards[1].textContent).toContain('Languages: English, Hindi');
  expect(cards[1].querySelector('a').href).toContain('branch-4188');
  expect(block.querySelector('.campus-picker-media img').getAttribute('src')).toBe('/campus.png');
  expect(block.querySelector('.campus-picker-panel h3').textContent).toBe('Find your On Campus branch');
});

test('does nothing without campus rows', () => {
  document.body.innerHTML = '<div class="campus-picker"><div><div><h3>Heading</h3></div></div></div>';
  const block = document.querySelector('.campus-picker');
  decorate(block);
  expect(block.querySelector('select')).toBeNull();
});
