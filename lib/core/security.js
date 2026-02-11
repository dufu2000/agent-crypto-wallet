/**
 * Agent Crypto Wallet - Security Module
 * Handles encryption, credential management, and MPC integration
 */

import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * Security configuration
 */
const SECURITY_CONFIG = {
  algorithm: 'aes-256-gcm',
  keyLength: 32,
  ivLength: 16,
  saltLength: 64,
  iterations: 100000,
};

/**
 * Get OpenClaw credentials directory
 */
function getCredentialsDir() {
  return path.join(os.homedir(), '.openclaw', 'credentials');
}

/**
 * Derive encryption key from password
 */
function deriveKey(password, salt) {
  return crypto.pbkdf2Sync(
    password,
    salt,
    SECURITY_CONFIG.iterations,
    SECURITY_CONFIG.keyLength,
    'sha256'
  );
}

/**
 * Encrypt data using AES-256-GCM
 */
function encrypt(plaintext, password) {
  const salt = crypto.randomBytes(SECURITY_CONFIG.saltLength);
  const iv = crypto.randomBytes(SECURITY_CONFIG.ivLength);
  const key = deriveKey(password, salt);

  const cipher = crypto.createCipheriv(SECURITY_CONFIG.algorithm, key, iv);

  let encrypted = cipher.update(plaintext, 'utf8', 'hex');
  encrypted += cipher.final('hex');

  const authTag = cipher.getAuthTag();

  return {
    encrypted,
    salt: salt.toString('hex'),
    iv: iv.toString('hex'),
    authTag: authTag.toString('hex'),
    algorithm: SECURITY_CONFIG.algorithm,
  };
}

/**
 * Decrypt data using AES-256-GCM
 */
function decrypt(encryptedData, password) {
  const salt = Buffer.from(encryptedData.salt, 'hex');
  const iv = Buffer.from(encryptedData.iv, 'hex');
  const authTag = Buffer.from(encryptedData.authTag, 'hex');
  const key = deriveKey(password, salt);

  const decipher = crypto.createDecipheriv(SECURITY_CONFIG.algorithm, key, iv);
  decipher.setAuthTag(authTag);

  let decrypted = decipher.update(encryptedData.encrypted, 'hex', 'utf8');
  decrypted += decipher.final('utf8');

  return decrypted;
}

/**
 * Generate random seed phrase (BIP39)
 */
function generateSeedPhrase(length = 12) {
  const wordCount = length === 24 ? 24 : 12;
  const entropySize = wordCount === 24 ? 32 : 16;

  // For production, use the actual bip39 library
  // This is a placeholder for development
  const entropy = crypto.randomBytes(entropySize);
  const words = [];

  // This would normally use bip39.entropyToMnemonic(entropy)
  // For now, return a placeholder
  return `abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about`;

  // Real implementation:
  // import * as bip39 from 'bip39';
  // return bip39.entropyToMnemonic(entropy);
}

/**
 * Validate seed phrase
 */
function validateSeedPhrase(seedPhrase) {
  // Real implementation would use bip39.validateMnemonic
  // import * as bip39 from 'bip39';
  // return bip39.validateMnemonic(seedPhrase);

  // Placeholder
  const words = seedPhrase.trim().split(/\s+/);
  return words.length === 12 || words.length === 24;
}

/**
 * Save encrypted credentials
 */
function saveCredentials(agentId, credentials, password) {
  const credentialsDir = getCredentialsDir();

  if (!fs.existsSync(credentialsDir)) {
    fs.mkdirSync(credentialsDir, { recursive: true });
  }

  const filename = `${agentId}.json`;
  const filepath = path.join(credentialsDir, filename);

  const encrypted = encrypt(JSON.stringify(credentials), password);

  fs.writeFileSync(
    filepath,
    JSON.stringify({
      version: 1,
      agentId,
      createdAt: new Date().toISOString(),
      ...encrypted,
    }),
    'utf8'
  );

  return filepath;
}

/**
 * Load and decrypt credentials
 */
function loadCredentials(agentId, password) {
  const filepath = path.join(getCredentialsDir(), `${agentId}.json`);

  if (!fs.existsSync(filepath)) {
    return null;
  }

  const encrypted = JSON.parse(fs.readFileSync(filepath, 'utf8'));

  try {
    const decrypted = decrypt(encrypted, password);
    return JSON.parse(decrypted);
  } catch (error) {
    throw new Error('Failed to decrypt credentials. Invalid password or corrupted data.');
  }
}

/**
 * Delete credentials
 */
function deleteCredentials(agentId) {
  const filepath = path.join(getCredentialsDir(), `${agentId}.json`);

  if (fs.existsSync(filepath)) {
    fs.unlinkSync(filepath);
    return true;
  }

  return false;
}

/**
 * List all credential files
 */
function listCredentials() {
  const credentialsDir = getCredentialsDir();

  if (!fs.existsSync(credentialsDir)) {
    return [];
  }

  const files = fs.readdirSync(credentialsDir)
    .filter(file => file.endsWith('.json'))
    .map(file => {
      const filepath = path.join(credentialsDir, file);
      const stats = fs.statSync(filepath);
      const data = JSON.parse(fs.readFileSync(filepath, 'utf8'));

      return {
        agentId: data.agentId,
        createdAt: data.createdAt,
        version: data.version,
        filesize: stats.size,
      };
    });

  return files;
}

/**
 * Securely hash a value
 */
function hash(value) {
  return crypto.createHash('sha256').update(value).digest('hex');
}

/**
 * Generate random bytes
 */
function randomBytes(length = 32) {
  return crypto.randomBytes(length);
}

/**
 * HMAC signature
 */
function hmacSign(data, secret) {
  return crypto.createHmac('sha256', secret).update(data).digest('hex');
}

/**
 * Verify HMAC signature
 */
function hmacVerify(data, signature, secret) {
  const expected = hmacSign(data, secret);
  return crypto.timingSafeEqual(
    Buffer.from(signature),
    Buffer.from(expected)
  );
}

/**
 * MPC Wallet Operations
 * Integration with Coinbase CDP for MPC signing
 */
class MPCWallet {
  constructor(config = {}) {
    this.provider = config.provider || 'cdp';
    this.apiKey = config.apiKey || process.env.COINBASE_CDP_API_KEY;
    this.apiSecret = config.apiSecret || process.env.COINBASE_CDP_API_SECRET;
    this.endpoint = config.endpoint || 'https://api.cdp.coinbase.com';
  }

  /**
   * Initialize MPC wallet
   */
  async initialize(agentId) {
    if (!this.apiKey) {
      throw new Error('Coinbase CDP API key not configured');
    }

    // Placeholder for MPC wallet initialization
    // Real implementation would call CDP API
    return {
      walletId: hash(agentId),
      address: null, // Would be returned from CDP
      provider: this.provider,
    };
  }

  /**
   * Sign transaction with MPC
   */
  async signTransaction(transaction) {
    if (this.provider === 'cdp') {
      return this.signWithCDP(transaction);
    }

    throw new Error(`Unsupported MPC provider: ${this.provider}`);
  }

  /**
   * Sign with Coinbase CDP
   */
  async signWithCDP(transaction) {
    // Placeholder for CDP signing
    // Real implementation would:
    // 1. Serialize transaction
    // 2. Send to CDP API
    // 3. Get signature from MPC parties
    // 4. Return signature

    return {
      signature: '0x' + '0'.repeat(130), // Placeholder
      r: '0x' + '0'.repeat(64),
      s: '0x' + '0'.repeat(64),
      v: 28,
    };
  }

  /**
   * Get wallet address
   */
  async getAddress() {
    // Placeholder - would query CDP API
    return null;
  }
}

/**
 * Credential Vault for managing API keys and secrets
 */
class CredentialVault {
  constructor(password) {
    this.password = password;
  }

  /**
   * Store API key
   */
  storeApiKey(service, key, secret = null) {
    const agentId = 'global';
    const existing = loadCredentials(agentId, this.password) || {};

    existing.apiKeys = existing.apiKeys || {};
    existing.apiKeys[service] = {
      key,
      secret,
      updatedAt: new Date().toISOString(),
    };

    saveCredentials(agentId, existing, this.password);
  }

  /**
   * Get API key
   */
  getApiKey(service) {
    const agentId = 'global';
    const credentials = loadCredentials(agentId, this.password);

    if (!credentials || !credentials.apiKeys) {
      return null;
    }

    return credentials.apiKeys[service] || null;
  }

  /**
   * List all API keys
   */
  listApiKeys() {
    const agentId = 'global';
    const credentials = loadCredentials(agentId, this.password);

    if (!credentials || !credentials.apiKeys) {
      return {};
    }

    return Object.keys(credentials.apiKeys).reduce((acc, service) => {
      acc[service] = {
        hasKey: !!credentials.apiKeys[service].key,
        hasSecret: !!credentials.apiKeys[service].secret,
        updatedAt: credentials.apiKeys[service].updatedAt,
      };
      return acc;
    }, {});
  }

  /**
   * Remove API key
   */
  removeApiKey(service) {
    const agentId = 'global';
    const existing = loadCredentials(agentId, this.password) || {};

    if (existing.apiKeys && existing.apiKeys[service]) {
      delete existing.apiKeys[service];
      saveCredentials(agentId, existing, this.password);
      return true;
    }

    return false;
  }
}

/**
 * Sanitize sensitive data for logging
 */
function sanitize(data) {
  const sensitiveKeys = [
    'privateKey',
    'secret',
    'password',
    'mnemonic',
    'seed',
    'apiKey',
    'apiSecret',
    'accessToken',
  ];

  if (typeof data !== 'object' || data === null) {
    return data;
  }

  const sanitized = Array.isArray(data) ? [...data] : { ...data };

  for (const key of Object.keys(sanitized)) {
    const lowerKey = key.toLowerCase();

    if (sensitiveKeys.some(sensitive => lowerKey.includes(sensitive.toLowerCase()))) {
      sanitized[key] = '[REDACTED]';
    } else if (typeof sanitized[key] === 'object' && sanitized[key] !== null) {
      sanitized[key] = sanitize(sanitized[key]);
    }
  }

  return sanitized;
}

export default {
  encrypt,
  decrypt,
  generateSeedPhrase,
  validateSeedPhrase,
  saveCredentials,
  loadCredentials,
  deleteCredentials,
  listCredentials,
  hash,
  randomBytes,
  hmacSign,
  hmacVerify,
  MPCWallet,
  CredentialVault,
  sanitize,
  SECURITY_CONFIG,
};
