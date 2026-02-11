/**
 * Agent Crypto Wallet - Core Wallet Tests
 */

import { describe, it, before, after } from 'node:test';
import assert from 'node:assert';
import AgentWallet from '../lib/core/wallet.js';

describe('AgentWallet', () => {
  let wallet;

  before(async () => {
    wallet = new AgentWallet({
      agentId: 'test-agent',
    });
  });

  after(async () => {
    if (wallet) {
      // Cleanup
    }
  });

  it('should create a new wallet instance', () => {
    assert.ok(wallet);
    assert.equal(wallet.agentId, 'test-agent');
  });

  it('should initialize with a new seed', async () => {
    await wallet.initialize({
      password: 'test-password',
      generateSeed: true,
    });

    assert.ok(wallet.initialized);
    assert.equal(wallet.locked, false);
  });

  it('should have addresses for all chains', async () => {
    const addresses = wallet.getAllAddresses();

    assert.ok(addresses.bitcoin);
    assert.ok(addresses.ethereum);
    assert.ok(addresses.base);
    assert.ok(addresses.tron);

    // Bitcoin address should start with bc1
    assert.match(addresses.bitcoin, /^bc1/);

    // EVM addresses should start with 0x
    assert.match(addresses.ethereum, /^0x/);
    assert.match(addresses.base, /^0x/);

    // TRON address should start with T
    assert.match(addresses.tron, /^T/);
  });

  it('should get wallet info', () => {
    const info = wallet.getInfo();

    assert.equal(info.agentId, 'test-agent');
    assert.equal(info.initialized, true);
    assert.equal(info.locked, false);
    assert.ok(info.addresses);
  });

  it('should lock and unlock wallet', () => {
    wallet.lock();
    assert.equal(wallet.locked, true);

    wallet.unlock('test-password');
    assert.equal(wallet.locked, false);
  });
});

describe('Security Module', () => {
  import Security from '../lib/core/security.js';

  it('should encrypt and decrypt data', () => {
    const plaintext = 'sensitive data';
    const password = 'test-password';

    const encrypted = Security.encrypt(plaintext, password);
    assert.ok(encrypted.encrypted);
    assert.ok(encrypted.salt);
    assert.ok(encrypted.iv);
    assert.ok(encrypted.authTag);

    const decrypted = Security.decrypt(encrypted, password);
    assert.equal(decrypted, plaintext);
  });

  it('should generate consistent hashes', () => {
    const data = 'test data';
    const hash1 = Security.hash(data);
    const hash2 = Security.hash(data);

    assert.equal(hash1, hash2);
    assert.equal(hash1.length, 64); // SHA-256 hex length
  });

  it('should generate random bytes', () => {
    const bytes1 = Security.randomBytes(32);
    const bytes2 = Security.randomBytes(32);

    assert.notEqual(bytes1.toString('hex'), bytes2.toString('hex'));
    assert.equal(bytes1.length, 32);
  });

  it('should create and verify HMAC signatures', () => {
    const data = 'test data';
    const secret = 'test secret';

    const signature = Security.hmacSign(data, secret);
    assert.ok(signature);

    const isValid = Security.hmacVerify(data, signature, secret);
    assert.equal(isValid, true);

    const isInvalid = Security.hmacVerify(data, 'wrong', secret);
    assert.equal(isInvalid, false);
  });
});

describe('Config Module', () => {
  import Config from '../lib/core/config.js';

  it('should get default values', () => {
    const network = Config.get('nodes.bitcoin');
    assert.ok(network);

    const defaultNetwork = Config.get('wallet.defaultNetwork');
    assert.equal(defaultNetwork, 'base');
  });

  it('should get nested values', () => {
    const usdcBase = Config.get('assets.USDC_Base');
    assert.ok(usdcBase);
    assert.equal(usdcBase.symbol, 'USDC');
  });

  it('should return default for missing values', () => {
    const missing = Config.get('nonexistent.key', 'default');
    assert.equal(missing, 'default');
  });

  it('should set and get values', () => {
    Config.set('custom.key', 'value');
    const value = Config.get('custom.key');
    assert.equal(value, 'value');
  });
});

describe('Logger Module', () => {
  import Logger from '../lib/core/logger.js';

  it('should create logger instance', () => {
    const logger = new Logger({ module: 'test' });
    assert.ok(logger);
  });

  it('should log at different levels', () => {
    const logger = new Logger({ module: 'test', level: 'debug' });

    // These should not throw
    logger.debug('debug message');
    logger.info('info message');
    logger.warn('warn message');
    logger.error('error message');
  });

  it('should format log entries', () => {
    const logger = new Logger({ module: 'test' });
    const formatted = logger.format('info', 'test message');

    assert.ok(formatted.includes('INFO'));
    assert.ok(formatted.includes('test'));
    assert.ok(formatted.includes('test message'));
  });
});
