const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Toronto' });

export default function offerExpired(record) {
  return Boolean(record.offerEndDate) && record.offerEndDate < today();
}

export function offerPending(record) {
  return Boolean(record.offerStartDate) && record.offerStartDate > today();
}
