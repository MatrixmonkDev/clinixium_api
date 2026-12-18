import speakeasy from 'speakeasy';
import QRCode from 'qrcode';
import PDFDocument from 'pdfkit';

class TwoFactorService {
  static generateSecret(issuer = null) {
    return speakeasy.generateSecret({
      name: issuer || process.env.TWO_FACTOR_ISSUER || 'Clinixium',
      length: 32,
    });
  }

  static async generateQRCode(secret) {
    try {
      const qrCodeUrl = await QRCode.toDataURL(secret.otpauth_url);
      return qrCodeUrl;
    } catch (error) {
      console.error('QR Code generation error:', error);
      throw new Error('Failed to generate QR code');
    }
  }

  static verifyToken(secret, token) {
    return speakeasy.totp.verify({
      secret: secret,
      encoding: 'base32',
      token: token,
      window: 2, // Allow 2 time steps tolerance
    });
  }

  static generateRecoveryCodes(count = 10) {
    const codes = [];
    for (let i = 0; i < count; i++) {
      codes.push(speakeasy.generateSecret({ length: 32 }).base32);
    }
    return codes;
  }

  static verifyRecoveryCode(recoveryCodes, code) {
    if (!recoveryCodes) return false;
    const codes = JSON.parse(recoveryCodes);
    const index = codes.indexOf(code);
    if (index > -1) {
      codes.splice(index, 1); // Remove used code
      return { valid: true, remainingCodes: codes };
    }
    return { valid: false };
  }

  static getRemainingCodesCount(recoveryCodes) {
    if (!recoveryCodes) return 0;
    const codes = JSON.parse(recoveryCodes);
    return codes.length;
  }

  static async generateRecoveryCodesPDF(recoveryCodes, userName, userEmail) {
    return new Promise((resolve, reject) => {
      try {
        const doc = new PDFDocument({ margin: 50 });
        const chunks = [];

        doc.on('data', (chunk) => chunks.push(chunk));
        doc.on('end', () => resolve(Buffer.concat(chunks)));
        doc.on('error', reject);

        // Add content to PDF
        doc.fontSize(24).text('Clinixium AI', { align: 'center' });
        doc.moveDown();
        doc.fontSize(18).text('Two-Factor Authentication Recovery Codes', { align: 'center' });
        doc.moveDown();
        doc.fontSize(12).text(`Generated for: ${userName || 'User'}`, { align: 'center' });
        doc.fontSize(10).text(`${userEmail || ''}`, { align: 'center' });
        doc.moveDown();
        doc.fontSize(10).text(`Generated on: ${new Date().toLocaleString()}`, { align: 'center' });
        doc.moveDown(2);

        doc.fontSize(14).text('IMPORTANT: Save these codes in a secure location', { align: 'center' });
        doc.moveDown();
        doc.fontSize(10).text('Each code can be used only once to access your account if you lose your 2FA device.', { align: 'center' });
        doc.moveDown(2);

        // Add recovery codes in a table-like format
        doc.fontSize(12);
        const codes = Array.isArray(recoveryCodes) ? recoveryCodes : JSON.parse(recoveryCodes || '[]');
        
        codes.forEach((code, index) => {
          const codeFormatted = `${code.substring(0, 8)}-${code.substring(8, 16)}-${code.substring(16, 24)}-${code.substring(24, 32)}`;
          doc.text(`${index + 1}. ${codeFormatted}`);
          doc.moveDown(0.5);
        });

        doc.moveDown(2);
        doc.fontSize(10).text('Keep this document safe. Do not share it with anyone.', { align: 'center' });
        doc.moveDown();
        doc.fontSize(10).text('If you lose access to your 2FA device, use one of these codes to log in.', { align: 'center' });

        doc.end();
      } catch (error) {
        reject(error);
      }
    });
  }
}

export default TwoFactorService;
