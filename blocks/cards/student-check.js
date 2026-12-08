import { createElement, safeUrl } from '../../utils/dom.js';
import decorateTooltips from '../../utils/tooltips.js';

/**
 * The account's student version, when it has one: same product code, student persona.
 * @param {object} product The card's record
 * @param {object[]} all Every product record
 */
export const studentVariant = (product, all) => all.find((p) => p.variantOf
  && p.variantOf === product.productCode && p.persona === 'student' && p.applyUrl);

function panel(student, applyUrl, ph, close) {
  const question = createElement('p', { class: 'cards-student-check-question' }, [
    ph.areYouAFullTimeStudent || 'Are you a Full-Time Student?',
    ' ',
    createElement('a', { href: '#tooltip-full-time-student' }, '?'),
  ]);
  const button = (text, href) => createElement('a', { class: 'button secondary', href: safeUrl(href) }, text);
  const closer = createElement('button', { type: 'button', class: 'cards-student-check-close', 'aria-label': ph.close || 'Close' }, 'X');
  closer.addEventListener('click', close);
  const box = createElement('div', {
    class: 'cards-student-check', role: 'dialog', 'aria-label': question.firstChild.textContent,
  }, [
    closer,
    question,
    button(ph.yesIAm || 'Yes, I am', student.applyUrl),
    button(ph.noImNot || 'No, I\'m not', applyUrl),
  ]);
  decorateTooltips(box);
  return box;
}

/**
 * Cards with a student version ask "Are you a Full-Time Student?" before opening the
 * application: yes goes to the student account's application, no to the card's own.
 * @param {Map<Element, {product: object}>} records Each card and its record
 * @param {object[]} all Every product record
 * @param {object} ph Placeholders
 */
export default function studentCheck(records, all, ph) {
  records.forEach(({ product }, li) => {
    const student = studentVariant(product, all);
    const apply = [...li.querySelectorAll('a.button')].find((a) => a.href === safeUrl(product.applyUrl));
    if (!student || !apply) return;
    let box;
    const close = () => {
      box?.remove();
      box = null;
      apply.focus();
    };
    apply.addEventListener('click', (e) => {
      e.preventDefault();
      if (box) return;
      box = panel(student, product.applyUrl, ph, close);
      const head = li.querySelector('.cards-product-head');
      box.style.top = head ? `${head.offsetTop + head.offsetHeight}px` : '0';
      li.append(box);
      box.querySelector('a.button').focus();
    });
  });
}
