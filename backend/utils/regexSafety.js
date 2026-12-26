function escapeRegex(value, maxLength = 100) {
  if (value === undefined || value === null) return '';
  return String(value)
    .trim()
    .slice(0, maxLength)
    .replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildSafeRegex(value, flags = 'i', exact = false, maxLength = 100) {
  const escaped = escapeRegex(value, maxLength);
  const pattern = exact ? `^${escaped}$` : escaped;
  return new RegExp(pattern, flags);
}

module.exports = {
  escapeRegex,
  buildSafeRegex
};
