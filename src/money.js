function formatPrice(minor, currency = 'DKK') {
  if (minor == null) return '';
  const major = Math.round(minor) / 100;
  return `${major.toLocaleString('da-DK', { minimumFractionDigits: 0, maximumFractionDigits: 2 })} ${currency}`;
}

function parsePriceToMinor(raw) {
  if (raw == null) return null;
  const digits = String(raw).replace(/[^\d]/g, '');
  if (!digits) return null;
  return parseInt(digits, 10) * 100;
}

module.exports = { formatPrice, parsePriceToMinor };
