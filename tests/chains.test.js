/**
 * Agent Crypto Wallet - Chain Implementation Tests
 */

import { describe, it } from 'node:test';
import assert from 'node:assert';

describe('Bitcoin Chain', () => {
  import BitcoinChain from '../lib/chains/bitcoin.js';

  it('should create Bitcoin chain instance', () => {
    const btc = new BitcoinChain();
    assert.ok(btc);
    assert.equal(btc.network, 'mainnet');
  });

  it('should validate Bitcoin addresses', () => {
    // Valid addresses
    assert.equal(BitcoinChain.validateAddress('bc1qxy2kgdygjrsqtzq2n0yrf2493p83kkfjhx0wlh'), true);
    assert.equal(BitcoinChain.validateAddress('1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa'), true);

    // Invalid addresses
    assert.equal(BitcoinChain.validateAddress('invalid'), false);
    assert.equal(BitcoinChain.validateAddress('0x742d35Cc6634C0532925a3b844Bc9e7595f0bEb'), false);
  });

  it('should convert BTC to satoshis', () => {
    assert.equal(BitcoinChain.btcToSatoshis(1), 100000000);
    assert.equal(BitcoinChain.btcToSatoshis(0.5), 50000000);
    assert.equal(BitcoinChain.btcToSatoshis(0.00000001), 1);
  });

  it('should convert satoshis to BTC', () => {
    assert.equal(BitcoinChain.satoshisToBtc(100000000), '1.00000000');
    assert.equal(BitcoinChain.satoshisToBtc(50000000), '0.50000000');
  });
});

describe('EVM Chain', () => {
  import EVMChain from '../lib/chains/evm.js';

  it('should create EVM chain instance', () => {
    const evm = new EVMChain({ network: 'ethereum' });
    assert.ok(evm);
    assert.equal(evm.network, 'ethereum');
  });

  it('should create Base chain instance', () => {
    const base = new EVMChain({ network: 'base' });
    assert.ok(base);
    assert.equal(base.network, 'base');
  });

  it('should validate EVM addresses', () => {
    // Valid addresses
    assert.equal(EVMChain.validateAddress('0x742d35Cc6634C0532925a3b844Bc9e7595f0bEb'), true);
    assert.equal(EVMChain.validateAddress('0x742d35cc6634c0532925a3b844bC9E7595f0bEb'), true);

    // Invalid addresses
    assert.equal(EVMChain.validateAddress('invalid'), false);
    assert.equal(EVMChain.validateAddress('0x123'), false);
  });
});

describe('TRON Chain', () => {
  import TronChain from '../lib/chains/tron.js';

  it('should create TRON chain instance', () => {
    const tron = new TronChain();
    assert.ok(tron);
    assert.equal(tron.network, 'mainnet');
  });

  it('should validate TRON addresses', () => {
    // Valid addresses
    assert.equal(TronChain.validateAddress('TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t'), true);
    assert.equal(TronChain.validateAddress('TLyqzVGLV1srkB7dToTAEqgDSfPtXRJZYH'), true);

    // Invalid addresses
    assert.equal(TronChain.validateAddress('invalid'), false);
    assert.equal(TronChain.validateAddress('0x742d35Cc6634C0532925a3b844Bc9e7595f0bEb'), false);
  });

  it('should convert TRX to SUN', () => {
    assert.equal(TronChain.trxToSun(1), 1000000);
    assert.equal(TronChain.trxToSun(0.5), 500000);
    assert.equal(TronChain.trxToSun(0.000001), 1);
  });

  it('should convert SUN to TRX', () => {
    assert.equal(TronChain.sunToTrx(1000000), '1.000000');
    assert.equal(TronChain.sunToTrx(500000), '0.500000');
  });
});

describe('Chain Integration', () => {
  it('should use consistent seed phrase across chains', async () => {
    const seedPhrase = 'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about';

    const btc = new BitcoinChain();
    const eth = new EVMChain({ network: 'ethereum' });
    const base = new EVMChain({ network: 'base' });
    const tron = new TronChain();

    await btc.initialize(seedPhrase);
    await eth.initialize(seedPhrase);
    await base.initialize(seedPhrase);
    await tron.initialize(seedPhrase);

    // All should have addresses derived from same seed
    assert.ok(btc.getAddress());
    assert.ok(eth.getAddress());
    assert.ok(base.getAddress());
    assert.ok(tron.getAddress());

    // Ethereum and Base should have different addresses (different derivation paths)
    assert.notEqual(eth.getAddress(), base.getAddress());
  });
});
