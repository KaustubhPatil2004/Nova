import { Injectable } from '@nestjs/common';
import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from 'crypto';

@Injectable()
export class EncryptionService {
  private readonly algorithm = 'aes-256-gcm';
  private readonly keyLength = 32;
  private readonly ivLength = 16;
  private readonly tagLength = 16;
  private readonly saltLength = 64;

  /**
   * Derives a key from the encryption secret
   */
  private deriveKey(secret: string, salt: Buffer): Buffer {
    return scryptSync(secret, salt, this.keyLength);
  }

  /**
   * Encrypts a string value
   * @param plainText - The text to encrypt
   * @returns Encrypted string in format: salt:iv:encrypted:authTag (base64)
   */
  encrypt(plainText: string): string {
    const secret = process.env.JWT_SECRET;
    if (!secret) {
      throw new Error('JWT_SECRET is not configured');
    }
    
    // Generate random salt and IV
    const salt = randomBytes(this.saltLength);
    const iv = randomBytes(this.ivLength);
    
    // Derive key from secret and salt
    const key = this.deriveKey(secret, salt);
    
    // Create cipher
    const cipher = createCipheriv(this.algorithm, key, iv);
    
    // Encrypt
    let encrypted = cipher.update(plainText, 'utf8', 'base64');
    encrypted += cipher.final('base64');
    
    // Get auth tag for GCM mode (ensures integrity)
    const authTag = cipher.getAuthTag();
    
    // Combine all parts: salt:iv:encrypted:authTag
    return [
      salt.toString('base64'),
      iv.toString('base64'),
      encrypted,
      authTag.toString('base64')
    ].join(':');
  }

  /**
   * Decrypts an encrypted string
   * @param encryptedText - The encrypted text to decrypt
   * @returns Decrypted plain text
   */
  decrypt(encryptedText: string): string {
    const secret = process.env.JWT_SECRET;
    if (!secret) {
      throw new Error('JWT_SECRET is not configured');
    }
    
    // Split the encrypted text into components
    const [saltBase64, ivBase64, encrypted, authTagBase64] = encryptedText.split(':');
    
    if (!saltBase64 || !ivBase64 || !encrypted || !authTagBase64) {
      throw new Error('Invalid encrypted text format');
    }
    
    // Convert from base64
    const salt = Buffer.from(saltBase64, 'base64');
    const iv = Buffer.from(ivBase64, 'base64');
    const authTag = Buffer.from(authTagBase64, 'base64');
    
    // Derive key
    const key = this.deriveKey(secret, salt);
    
    // Create decipher
    const decipher = createDecipheriv(this.algorithm, key, iv);
    decipher.setAuthTag(authTag);
    
    // Decrypt
    let decrypted = decipher.update(encrypted, 'base64', 'utf8');
    decrypted += decipher.final('utf8');
    
    return decrypted;
  }

  /**
   * Checks if a value is encrypted
   */
  isEncrypted(value: string): boolean {
    // Encrypted values have format: salt:iv:encrypted:authTag
    const parts = value.split(':');
    return parts.length === 4;
  }
}