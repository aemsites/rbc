import studentCheck, { studentVariant } from '../../../blocks/cards/student-check.js';

jest.mock('../../../utils/tooltips.js', () => jest.fn());

const advantage = { productCode: '099', applyUrl: 'https://apply.test/?pid1=099' };
const student = {
  variantOf: '099', persona: 'student', productCode: '066', applyUrl: 'https://apply.test/?pid1=066',
};
const newcomer = { variantOf: '099', persona: 'newcomer', applyUrl: 'https://apply.test/?pid1=099' };

test('finds the student version of an account', () => {
  expect(studentVariant(advantage, [newcomer, student])).toBe(student);
  expect(studentVariant(student, [newcomer, student])).toBeUndefined();
});

test('the apply button asks first, with yes and no going to the two applications', () => {
  const li = document.createElement('li');
  li.innerHTML = '<div class="cards-product-head"></div><a class="button" href="https://apply.test/?pid1=099">Open Account</a>';
  document.body.append(li);
  studentCheck(new Map([[li, { product: advantage }]]), [student], {});
  li.querySelector('a.button').click();
  const box = li.querySelector('.cards-student-check');
  expect([...box.querySelectorAll('a.button')].map((a) => a.href)).toEqual([student.applyUrl, advantage.applyUrl]);
  box.querySelector('.cards-student-check-close').click();
  expect(li.querySelector('.cards-student-check')).toBeNull();
});
