const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Toronto' });

export default function offerExpired(record) {
  return Boolean(record.offerEndDate) && record.offerEndDate < today();
}
