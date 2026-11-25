/**
 * Device detection utility for extracting device information from request
 */

export async function getDeviceInfo(req) {
  const userAgent = req.headers['user-agent'] || '';
  const ip = req.ip || req.connection.remoteAddress || req.socket.remoteAddress || 'unknown';

  // Parse user agent to get device info
  const ua = parseUserAgent(userAgent);

  let deviceType = 'desktop';
  if (ua.isMobile) {
    deviceType = 'mobile';
  } else if (ua.isTablet) {
    deviceType = 'tablet';
  }

  const deviceName = `${ua.browser} on ${ua.os} ${ua.platform}`.trim();

  // Get location from IP (async with timeout to not block login)
  const location = await getLocationFromIP(ip);

  return {
    deviceName,
    deviceType,
    ipAddress: ip,
    userAgent,
    location
  };
}

/**
 * Get location from IP address using free IP geolocation service
 * Returns null if localhost or if lookup fails
 */
async function getLocationFromIP(ip) {
  // Skip for localhost/private IPs
  if (ip === 'unknown' || ip === '::1' || ip === '127.0.0.1' || ip.startsWith('192.168.') || ip.startsWith('10.') || ip.startsWith('172.')) {
    return 'Local Network';
  }

  try {
    // Use ip-api.com free service (no API key required for non-commercial use)
    // With 2 second timeout to not block login
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 2000);

    const response = await fetch(`http://ip-api.com/json/${ip}`, {
      signal: controller.signal
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      return null;
    }

    const data = await response.json();

    if (data.status === 'success') {
      return `${data.city}, ${data.country}`;
    }

    return null;
  } catch (error) {
    // Silently fail - don't block login if geolocation fails
    return null;
  }
}

/**
 * Simple user agent parser (basic implementation)
 * For production, consider using a library like 'ua-parser-js'
 */
function parseUserAgent(userAgentString) {
  const ua = userAgentString.toLowerCase();
  
  // Detect browser
  let browser = 'Unknown Browser';
  if (ua.includes('chrome') && !ua.includes('edg')) {
    browser = 'Chrome';
  } else if (ua.includes('safari') && !ua.includes('chrome')) {
    browser = 'Safari';
  } else if (ua.includes('firefox')) {
    browser = 'Firefox';
  } else if (ua.includes('edg')) {
    browser = 'Edge';
  } else if (ua.includes('opera') || ua.includes('opr')) {
    browser = 'Opera';
  }
  
  // Detect OS
  let os = 'Unknown OS';
  let platform = '';
  
  if (ua.includes('windows')) {
    os = 'Windows';
    if (ua.includes('windows nt 10.0')) platform = '10';
    else if (ua.includes('windows nt 6.3')) platform = '8.1';
    else if (ua.includes('windows nt 6.2')) platform = '8';
    else if (ua.includes('windows nt 6.1')) platform = '7';
  } else if (ua.includes('mac os x')) {
    os = 'macOS';
    const match = ua.match(/mac os x (\d+[._]\d+)/);
    if (match) platform = match[1].replace('_', '.');
  } else if (ua.includes('android')) {
    os = 'Android';
    const match = ua.match(/android (\d+\.?\d*)/);
    if (match) platform = match[1];
  } else if (ua.includes('iphone') || ua.includes('ipad')) {
    os = 'iOS';
    const match = ua.match(/os (\d+[._]\d+)/);
    if (match) platform = match[1].replace('_', '.');
  } else if (ua.includes('linux')) {
    os = 'Linux';
  }
  
  // Detect device type
  const isMobile = /android|iphone|ipod|blackberry|iemobile|opera mini/i.test(ua);
  const isTablet = /ipad|android(?!.*mobile)|tablet/i.test(ua) && !isMobile;
  
  return {
    browser,
    os,
    platform,
    isMobile,
    isTablet
  };
}
