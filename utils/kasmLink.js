/**
 * Kasm Cast Link Validation Utility
 *
 * Validates Kasm cast URLs in the format:
 * https://<host>/#/cast/<key>
 *
 * Security notes:
 * - Never fetches the URL (no SSRF risk)
 * - Rejects localhost and IP addresses
 * - Validates format strictly
 */

const CAST_RE =
  /^https:\/\/([a-z0-9-]+\.)+[a-z]{2,}(:\d{1,5})?\/#\/cast\/[A-Za-z0-9_-]{4,64}$/i;

/**
 * Parse and validate a Kasm cast URL
 *
 * @param {string} raw - The raw URL string to validate
 * @returns {object|null} - { url, host } if valid, null if invalid
 */
export function parseCastUrl(raw) {
  // Type and length check
  if (typeof raw !== 'string' || raw.length > 500) {
    return null;
  }

  const value = raw.trim();

  // Regex format check
  if (!CAST_RE.test(value)) {
    return null;
  }

  // Parse URL to extract components
  let url;
  try {
    url = new URL(value);
  } catch (e) {
    return null;
  }

  // Security: reject localhost and IP addresses
  if (url.hostname === 'localhost' || url.hostname === '127.0.0.1') {
    return null;
  }

  // Security: reject IPv4 addresses
  if (/^\d+\.\d+\.\d+\.\d+$/.test(url.hostname)) {
    return null;
  }

  // Security: reject IPv6 addresses
  if (url.hostname.startsWith('[') && url.hostname.endsWith(']')) {
    return null;
  }

  // Must be HTTPS
  if (url.protocol !== 'https:') {
    return null;
  }

  // Return parsed data
  return {
    url: value,
    host: url.host.toLowerCase()
  };
}

/**
 * Validate cast URL format only (for client-side validation)
 * Returns true/false without parsing
 *
 * @param {string} raw - The raw URL string to validate
 * @returns {boolean}
 */
export function isValidCastUrl(raw) {
  return parseCastUrl(raw) !== null;
}

/**
 * Extract host from a valid cast URL
 *
 * @param {string} raw - The raw URL string
 * @returns {string|null} - The host if valid, null otherwise
 */
export function extractHostFromCastUrl(raw) {
  const parsed = parseCastUrl(raw);
  return parsed ? parsed.host : null;
}
