import {
  countdownMessage, countdownNow, longDate, offerEndsAt,
} from '../../utils/offers.js';

const TEMPLATE = 'Only {days} left before offer ends {date}.';
// Toronto is UTC-5 in February and March 2027 (before daylight time on March 14)
const at = (toronto) => new Date(`${toronto}-05:00`);

afterEach(() => { document.documentElement.lang = 'en-CA'; });

test('shows only in the offer\'s last seven days, counting its end date as the last one', () => {
  document.documentElement.lang = 'en-CA';
  expect(countdownMessage(TEMPLATE, '2027-03-01', at('2027-02-22T12:00'))).toBeNull();
  expect(countdownMessage(TEMPLATE, '2027-03-01', at('2027-02-23T00:05')))
    .toBe('Only 7 days left before offer ends March 1, 2027.');
  expect(countdownMessage(TEMPLATE, '2027-03-01', at('2027-03-01T10:00')))
    .toBe('Only 1 day left before offer ends March 1, 2027.');
});

test('stops half an hour before the end, and after it', () => {
  expect(countdownMessage(TEMPLATE, '2027-03-01', at('2027-03-01T23:29'))).not.toBeNull();
  expect(countdownMessage(TEMPLATE, '2027-03-01', at('2027-03-01T23:30'))).toBeNull();
  expect(countdownMessage(TEMPLATE, '2027-03-01', at('2027-03-02T09:00'))).toBeNull();
});

test('French pages get French days and dates', () => {
  document.documentElement.lang = 'fr-CA';
  expect(countdownMessage('Plus que {days} avant la fin de l\'offre le {date}.', '2027-03-01', at('2027-02-27T12:00')))
    .toBe('Plus que 3 jours avant la fin de l\'offre le 1 mars 2027.');
  expect(longDate('2027-03-01')).toBe('1 mars 2027');
});

test('needs both the copy and a YYYY-MM-DD date', () => {
  expect(countdownMessage('', '2027-03-01', at('2027-02-27T12:00'))).toBeNull();
  expect(countdownMessage(TEMPLATE, 'March 1, 2027', at('2027-02-27T12:00'))).toBeNull();
});

test('preview hosts can set the countdown date; production ignores it', () => {
  const where = (hostname, search) => ({ hostname, search });
  expect(countdownNow(where('pzn-updates--rbc--aemsites.aem.page', '?countdown-date=2027-02-27')).toISOString())
    .toBe('2027-02-27T17:00:00.000Z');
  expect(countdownNow(where('rbc-pzn-stage.aem-poc-lab.workers.dev', '?countdown-date=2027-02-27')).toISOString())
    .toBe('2027-02-27T17:00:00.000Z');
  const live = countdownNow(where('www.rbcroyalbank.com', '?countdown-date=2027-02-27'));
  expect(Math.abs(live - Date.now())).toBeLessThan(1000);
});

test('an offer ends at midnight after its last day, Toronto time, in standard or daylight time', () => {
  expect(offerEndsAt('2027-03-01').toISOString()).toBe('2027-03-02T05:00:00.000Z');
  expect(offerEndsAt('2027-05-31').toISOString()).toBe('2027-06-01T04:00:00.000Z');
  expect(offerEndsAt('May 31, 2027')).toBeNull();
});
