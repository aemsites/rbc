const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Toronto' });

export default function offerExpired(record) {
  return Boolean(record.offerEndDate) && record.offerEndDate < today();
}

export function offerPending(record) {
  return Boolean(record.offerStartDate) && record.offerStartDate > today();
}

/** An ISO date (`2027-03-01`) written out in the page's language: March 1, 2027 / 1 mars 2027. */
export function longDate(iso) {
  return new Intl.DateTimeFormat(document.documentElement.lang || 'en-CA', { dateStyle: 'long' })
    .format(new Date(`${iso}T12:00:00`));
}

/**
 * The moment the countdown is worked out for: now, or on preview hosts and the stage worker,
 * `?countdown-date=YYYY-MM-DD` (noon Toronto that day), so QA can see any day of the window.
 */
export function countdownNow(location = window.location) {
  const preview = /\.aem\.page$|^localhost$|\.workers\.dev$/.test(location.hostname);
  const date = preview && new URLSearchParams(location.search).get('countdown-date');
  return /^\d{4}-\d{2}-\d{2}$/.test(date || '') ? new Date(`${date}T12:00:00-05:00`) : new Date();
}

const DAY_UNITS = { fr: ['jour', 'jours'], zh: ['天', '天'], en: ['day', 'days'] };

// the Toronto calendar date and time of an instant, as numbers
function toronto(date) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Toronto',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    hourCycle: 'h23',
  }).formatToParts(date).map(({ type, value }) => [type, +value]));
  return {
    day: Date.UTC(parts.year, parts.month - 1, parts.day),
    minutes: parts.hour * 60 + parts.minute,
  };
}

/**
 * The instant an offer ends: midnight after its last day, Toronto time.
 * @param {string} ends the offer's last day, `YYYY-MM-DD`
 * @returns {Date|null}
 */
export function offerEndsAt(ends) {
  const [, y, m, d] = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(ends || '').trim()) || [];
  if (!y) return null;
  // midnight in standard time is 05:00 UTC; in daylight time Toronto already reads 01:00 then
  const guess = Date.UTC(+y, +m - 1, +d + 1, 5);
  return new Date(guess - toronto(new Date(guess)).minutes * 60000);
}

/**
 * A hero's countdown line in an offer's last seven days: its `countdown` copy with `{days}` and
 * `{date}` filled in, or null outside that window. The offer runs through its end date (Toronto),
 * as `offerExpired` has it, and the countdown stops half an hour before the end.
 * @param {string} template authored copy, e.g. `Only {days} left before offer ends {date}.`
 * @param {string} ends the offer's last day, `YYYY-MM-DD`
 * @param {Date} [now]
 */
export function countdownMessage(template, ends, now = new Date()) {
  const [, y, m, d] = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(ends || '').trim()) || [];
  if (!template?.trim() || !y) return null;
  const { day, minutes } = toronto(now);
  const days = (Date.UTC(+y, +m - 1, +d) - day) / 86400000 + 1;
  if (days < 1 || days > 7 || (days === 1 && minutes >= 23 * 60 + 30)) return null;
  const lang = (document.documentElement.lang || 'en').slice(0, 2);
  const [one, many] = DAY_UNITS[lang] || DAY_UNITS.en;
  return template.trim()
    .replaceAll('{days}', `${days} ${days === 1 ? one : many}`)
    .replaceAll('{date}', longDate(`${y}-${m}-${d}`));
}
