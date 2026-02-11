/**
 * Agent Crypto Wallet - x402 Payment Protocol Tests
 */

import { describe, it } from 'node:test';
import assert from 'node:assert';
import X402Payment, { createX402Payment } from '../lib/payments/x402.js';

describe('X402Payment', () => {
  let x402;

  before(() => {
    x402 = createX402Payment();
  });

  it('should create payment request', () => {
    const request = x402.createPaymentRequest({
      to: '0x742d35Cc6634C0532925a3b844Bc9e7595f0bEb',
      amount: '100',
      asset: 'USDC-Base',
    });

    assert.ok(request.id);
    assert.ok(request.hash);
    assert.equal(request.to, '0x742d35Cc6634C0532925a3b844Bc9e7595f0bEb');
    assert.equal(request.amount, '100');
    assert.equal(request.asset, 'USDC-Base');
    assert.ok(request.createdAt);
    assert.ok(request.expiresAt);
  });

  it('should validate payment request', () => {
    const request = x402.createPaymentRequest({
      to: '0x742d35Cc6634C0532925a3b844Bc9e7595f0bEb',
      amount: '100',
      asset: 'USDC-Base',
    });

    assert.doesNotThrow(() => x402.validateRequest(request));
  });

  it('should reject invalid payment request', () => {
    const invalidRequest = {
      to: '0x742d35Cc6634C0532925a3b844Bc9e7595f0bEb',
      amount: '100',
      asset: 'USDC-Base',
    };

    assert.throws(() => x402.validateRequest(invalidRequest));
  });

  it('should reject invalid asset', () => {
    const request = x402.createPaymentRequest({
      to: '0x742d35Cc6634C0532925a3b844Bc9e7595f0bEb',
      amount: '100',
      asset: 'INVALID',
    });

    assert.throws(() => x402.validateRequest(request));
  });

  it('should reject invalid amount', () => {
    const request = x402.createPaymentRequest({
      to: '0x742d35Cc6634C0532925a3b844Bc9e7595f0bEb',
      amount: '-100',
      asset: 'USDC-Base',
    });

    assert.throws(() => x402.validateRequest(request));
  });

  it('should create payment URI', () => {
    const uri = x402.createPaymentURI({
      to: '0x742d35Cc6634C0532925a3b844Bc9e7595f0bEb',
      amount: '100',
      asset: 'USDC-Base',
    });

    assert.equal(uri.startsWith('x402:0x'), true);
    assert.ok(uri.includes('amount=100'));
    assert.ok(uri.includes('asset=USDC-Base'));
  });

  it('should parse payment URI', () => {
    const uri = 'x402:0x742d35Cc6634C0532925a3b844Bc9e7595f0bEb?amount=100&asset=USDC-Base';

    const parsed = x402.parsePaymentURI(uri);

    assert.equal(parsed.to, '0x742d35Cc6634C0532925a3b844Bc9e7595f0bEb');
    assert.equal(parsed.amount, '100');
    assert.equal(parsed.asset, 'USDC-Base');
  });

  it('should check supported assets', () => {
    assert.equal(x402.isSupportedAsset('BTC'), true);
    assert.equal(x402.isSupportedAsset('USDT-ERC20'), true);
    assert.equal(x402.isSupportedAsset('USDT-TRC20'), true);
    assert.equal(x402.isSupportedAsset('USDC-Base'), true);
    assert.equal(x402.isSupportedAsset('INVALID'), false);
  });

  it('should get chain for asset', () => {
    assert.equal(x402.getChainForAsset('BTC'), 'bitcoin');
    assert.equal(x402.getChainForAsset('USDT-ERC20'), 'ethereum');
    assert.equal(x402.getChainForAsset('USDT-TRC20'), 'tron');
    assert.equal(x402.getChainForAsset('USDC-Base'), 'base');
  });

  it('should create payment response', () => {
    const response = x402.createResponse('request_hash', 'completed', {
      txHash: '0xabc123',
    });

    assert.equal(response.requestHash, 'request_hash');
    assert.equal(response.status, 'completed');
    assert.equal(response.txHash, '0xabc123');
  });

  it('should track payments', () => {
    // Payment status tracking would be tested here
    // For now, just verify the methods exist
    assert.equal(typeof x402.getPaymentStatus, 'function');
    assert.equal(typeof x402.getPendingPayments, 'function');
    assert.equal(typeof x402.getCompletedPayments, 'function');
    assert.equal(typeof x402.cancelPayment, 'function');
  });
});
