/**
 * Agent Crypto Wallet - x402 Payment Protocol
 * Integration with the x402 protocol for agent-to-agent payments
 */

import Logger from '../core/logger.js';
import config from '../core/config.js';
import security from '../core/security.js';

/**
 * x402 Protocol Configuration
 */
const X402_CONFIG = {
  // Default settings from config
  enabled: true,
  defaultAsset: 'USDC-Base',
  timeout: 30000,
  maxRetries: 3,

  // x402 contract addresses (when available)
  contracts: {
    base: '0x0000000000000000000000000000000000000000', // Placeholder
  },

  // Payment request schema
  requestSchema: {
    version: '1.0',
    type: 'payment_request',
    createdAt: null,
    expiresAt: null,
    from: null,
    to: null,
    amount: null,
    asset: null,
    metadata: {},
  },

  // Payment response schema
  responseSchema: {
    version: '1.0',
    type: 'payment_response',
    requestHash: null,
    status: null, // pending, completed, failed, cancelled
    txHash: null,
    completedAt: null,
    error: null,
  },
};

/**
 * x402 Payment Class
 */
class X402Payment {
  constructor(options = {}) {
    this.config = { ...X402_CONFIG, ...config.get('x402'), ...options };
    this.logger = new Logger({ module: 'x402' });

    // Payment tracking
    this.pendingPayments = new Map();
    this.completedPayments = new Map();
  }

  /**
   * Create payment request
   */
  createPaymentRequest(params) {
    const {
      to,
      amount,
      asset = this.config.defaultAsset,
      expiresAt = null,
      metadata = {},
    } = params;

    const request = {
      ...this.config.requestSchema,
      createdAt: new Date().toISOString(),
      expiresAt: expiresAt || this.getDefaultExpiration(),
      from: null, // Will be set when sending
      to,
      amount: this.normalizeAmount(amount),
      asset,
      metadata,
    };

    // Generate request hash
    request.hash = this.hashRequest(request);
    request.id = this.generateRequestId();

    this.logger.info('Payment request created', {
      id: request.id,
      to,
      amount,
      asset,
    });

    return request;
  }

  /**
   * Validate payment request
   */
  validateRequest(request) {
    const required = ['id', 'hash', 'to', 'amount', 'asset', 'createdAt'];

    for (const field of required) {
      if (!request[field]) {
        throw new Error(`Missing required field: ${field}`);
      }
    }

    // Verify hash
    const computedHash = this.hashRequest(request);
    if (computedHash !== request.hash) {
      throw new Error('Invalid request hash');
    }

    // Check expiration
    if (request.expiresAt) {
      const expiresAt = new Date(request.expiresAt);
      if (expiresAt < new Date()) {
        throw new Error('Payment request has expired');
      }
    }

    // Validate asset
    if (!this.isSupportedAsset(request.asset)) {
      throw new Error(`Unsupported asset: ${request.asset}`);
    }

    // Validate amount
    if (parseFloat(request.amount) <= 0) {
      throw new Error('Amount must be greater than 0');
    }

    return true;
  }

  /**
   * Sign payment request
   */
  signRequest(request, signer) {
    // This would use the wallet to sign the request
    // For now, return a placeholder
    const signature = '0x' + '0'.repeat(130);

    request.signature = signature;
    request.signedAt = new Date().toISOString();

    return request;
  }

  /**
   * Verify request signature
   */
  verifySignature(request, expectedAddress) {
    // This would verify the signature against the expected address
    // For now, return true for testing
    return true;
  }

  /**
   * Send payment via x402 protocol
   */
  async sendPayment(request, wallet) {
    this.validateRequest(request);

    const payment = {
      id: this.generatePaymentId(),
      requestId: request.id,
      status: 'pending',
      createdAt: new Date().toISOString(),
      request,
    };

    this.pendingPayments.set(payment.id, payment);

    this.logger.info('Sending x402 payment', {
      paymentId: payment.id,
      to: request.to,
      amount: request.amount,
      asset: request.asset,
    });

    try {
      // Execute the actual blockchain transaction
      const chain = this.getChainForAsset(request.asset);
      const result = await this.executePayment(request, wallet, chain);

      // Update payment status
      payment.status = 'completed';
      payment.txHash = result.txHash;
      payment.completedAt = new Date().toISOString();
      payment.result = result;

      this.completedPayments.set(payment.id, payment);
      this.pendingPayments.delete(payment.id);

      this.logger.payment(
        request.from || wallet.getAddress(),
        request.to,
        request.amount,
        request.asset,
        result.txHash
      );

      return {
        paymentId: payment.id,
        status: 'completed',
        txHash: result.txHash,
        completedAt: payment.completedAt,
      };
    } catch (error) {
      payment.status = 'failed';
      payment.error = error.message;
      payment.failedAt = new Date().toISOString();

      this.logger.error('Payment failed', {
        paymentId: payment.id,
        error: error.message,
      });

      throw error;
    }
  }

  /**
   * Execute payment on blockchain
   */
  async executePayment(request, wallet, chain) {
    // Determine the asset type and route to appropriate handler
    if (request.asset === 'BTC') {
      return await wallet.sendBitcoinPayment(request.to, parseFloat(request.amount));
    } else if (request.asset === 'USDT-TRC20') {
      return await wallet.sendTRONPayment(request.to, parseFloat(request.amount), 'USDT');
    } else if (request.asset.startsWith('USDT') || request.asset.startsWith('USDC')) {
      // EVM tokens
      const network = request.asset.split('-')[1]?.toLowerCase() || 'ethereum';
      return await wallet.sendEVMPayment(
        request.to,
        parseFloat(request.amount),
        request.asset,
        network
      );
    }

    throw new Error(`Unsupported asset for x402 payment: ${request.asset}`);
  }

  /**
   * Receive payment (incoming payment handler)
   */
  async receivePayment(request, wallet) {
    this.validateRequest(request);

    const paymentId = this.generatePaymentId();
    const payment = {
      id: paymentId,
      requestId: request.id,
      status: 'received',
      receivedAt: new Date().toISOString(),
      request,
    };

    this.logger.info('Payment received', {
      paymentId,
      from: request.from,
      amount: request.amount,
      asset: request.asset,
    });

    // In a real implementation, this would:
    // 1. Verify the payment transaction on-chain
    // 2. Update the payment status
    // 3. Trigger any configured callbacks

    return {
      paymentId,
      status: 'received',
      request,
    };
  }

  /**
   * Get payment status
   */
  getPaymentStatus(paymentId) {
    const pending = this.pendingPayments.get(paymentId);
    const completed = this.completedPayments.get(paymentId);

    return pending || completed || null;
  }

  /**
   * Get pending payments
   */
  getPendingPayments() {
    return Array.from(this.pendingPayments.values());
  }

  /**
   * Get completed payments
   */
  getCompletedPayments() {
    return Array.from(this.completedPayments.values());
  }

  /**
   * Cancel pending payment
   */
  cancelPayment(paymentId) {
    const payment = this.pendingPayments.get(paymentId);

    if (!payment) {
      throw new Error('Payment not found or already completed');
    }

    payment.status = 'cancelled';
    payment.cancelledAt = new Date().toISOString();

    this.pendingPayments.delete(paymentId);

    this.logger.info('Payment cancelled', { paymentId });

    return payment;
  }

  /**
   * Create payment response
   */
  createResponse(requestHash, status, data = {}) {
    return {
      ...this.config.responseSchema,
      requestHash,
      status,
      completedAt: status === 'completed' ? new Date().toISOString() : null,
      ...data,
    };
  }

  /**
   * Parse payment URI
   */
  parsePaymentURI(uri) {
    // x402:address?amount=value&asset=asset&metadata=json
    if (!uri.startsWith('x402:')) {
      throw new Error('Invalid x402 URI');
    }

    const [, query] = uri.split('x402:');
    const [address, queryString] = query.split('?');

    const params = new URLSearchParams(queryString);
    const metadata = params.get('metadata')
      ? JSON.parse(params.get('metadata'))
      : {};

    return {
      to: address,
      amount: params.get('amount'),
      asset: params.get('asset') || this.config.defaultAsset,
      metadata,
    };
  }

  /**
   * Create payment URI
   */
  createPaymentURI(params) {
    const {
      to,
      amount,
      asset = this.config.defaultAsset,
      metadata = {},
    } = params;

    const queryString = new URLSearchParams({
      amount: amount.toString(),
      asset,
      metadata: JSON.stringify(metadata),
    }).toString();

    return `x402:${to}?${queryString}`;
  }

  /**
   * Get chain for asset
   */
  getChainForAsset(asset) {
    const chainMap = {
      'BTC': 'bitcoin',
      'USDT-ERC20': 'ethereum',
      'USDT-TRC20': 'tron',
      'USDC-Base': 'base',
    };

    return chainMap[asset] || 'ethereum';
  }

  /**
   * Check if asset is supported
   */
  isSupportedAsset(asset) {
    const supported = ['BTC', 'USDT-ERC20', 'USDT-TRC20', 'USDC-Base', 'USDC'];
    return supported.includes(asset);
  }

  /**
   * Hash payment request
   */
  hashRequest(request) {
    const data = JSON.stringify({
      to: request.to,
      amount: request.amount,
      asset: request.asset,
      createdAt: request.createdAt,
      metadata: request.metadata || {},
    });

    return security.hash(data);
  }

  /**
   * Generate payment ID
   */
  generatePaymentId() {
    return `pay_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  /**
   * Generate request ID
   */
  generateRequestId() {
    return `req_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  /**
   * Get default expiration time
   */
  getDefaultExpiration() {
    const expiresAt = new Date();
    expiresAt.setHours(expiresAt.getHours() + 24); // Default 24 hours
    return expiresAt.toISOString();
  }

  /**
   * Normalize amount
   */
  normalizeAmount(amount) {
    const num = parseFloat(amount);
    if (isNaN(num) || num <= 0) {
      throw new Error('Invalid amount');
    }
    return num.toString();
  }

  /**
   * Estimate payment fee
   */
  async estimateFee(request, wallet) {
    const chain = this.getChainForAsset(request.asset);

    // This would call the chain-specific fee estimation
    // For now, return placeholder values
    const fees = {
      bitcoin: { amount: '0.0001', currency: 'BTC' },
      ethereum: { amount: '0.002', currency: 'ETH' },
      base: { amount: '0.0001', currency: 'ETH' },
      tron: { amount: '1', currency: 'TRX' },
    };

    return fees[chain] || { amount: '0', currency: 'USD' };
  }
}

/**
 * Create x402 payment instance
 */
function createX402Payment(options = {}) {
  return new X402Payment(options);
}

export default X402Payment;
export { createX402Payment, X402_CONFIG };
