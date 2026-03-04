import crypto from 'crypto';
const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12;
const TAG_LENGTH = 16;
const MASTER_KEY = process.env.MASTER_KEY || 'visteam-master-encryption-key-32ch'; // Should be 32 bytes
export class CryptoService {
    static encrypt(text) {
        const iv = crypto.randomBytes(IV_LENGTH);
        const cipher = crypto.createCipheriv(ALGORITHM, Buffer.from(MASTER_KEY), iv);
        let encrypted = cipher.update(text, 'utf8', 'hex');
        encrypted += cipher.final('hex');
        const tag = cipher.getAuthTag().toString('hex');
        return {
            value: encrypted,
            iv: iv.toString('hex'),
            tag: tag
        };
    }
    static decrypt(encrypted, ivHex, tagHex) {
        const decipher = crypto.createDecipheriv(ALGORITHM, Buffer.from(MASTER_KEY), Buffer.from(ivHex, 'hex'));
        decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
        let decrypted = decipher.update(encrypted, 'hex', 'utf8');
        decrypted += decipher.final('utf8');
        return decrypted;
    }
}
//# sourceMappingURL=crypto.service.js.map