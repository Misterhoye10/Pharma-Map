export const TYPE_LABELS = {
  received: 'Received', dispensed: 'Dispensed', adjusted: 'Adjusted',
  damaged: 'Damaged', expired: 'Written off as expired', transferred: 'Transferred out',
};
export const dateTime = (iso) => new Date(iso).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });
export const signed = (n) => (n > 0 ? `+${n}` : String(n));
