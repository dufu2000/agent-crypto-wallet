/**
 * Agent Crypto Wallet - Coinbase Exchange
 * Direct Coinbase Advanced Trade API implementation
 */

import Exchange from './exchanges.js';
import Logger from '../core/logger.js';
import config from '../core/config.js';
import crypto from 'crypto';

/**
 * Coinbase API endpoints
 */
const COINBASE_API = {
  mainnet: {
    rest: 'https://api.coinbase.com/api/v3/brokerage',
    websocket: 'wss://advanced-trade-ws.coinbase.com',
  },
};

/**
 * Coinbase Exchange Class
 */
class CoinbaseExchange extends Exchange {
  constructor(options = {}) {
    super({
      name: 'coinbase',
      enabled: options.enabled !== false,
      apiKey: options.apiKey || config.get('exchanges.coinbase.apiKey'),
      apiSecret: options.apiSecret || config.get('exchanges.coinbase.apiSecret'),
      timeout: options.timeout || 30000,
    });

    // API configuration
    this.apiKey = this.apiKey || options.apiKey;
    this.apiSecret = this.apiSecret || options.apiSecret;

    const network = COINBASE_API.mainnet;
    this.baseUrl = options.baseUrl || network.rest;
  }

  /**
   * Initialize exchange connection
   */
  async initialize() {
    this.logger.info('Initializing Coinbase exchange');

    if (!this.apiKey || !this.apiSecret) {
      throw new Error('Coinbase API credentials not configured');
    }

    // Test connection
    await this.testConnection();

    this.logger.info('Coinbase exchange initialized successfully');

    return {
      name: 'coinbase',
      enabled: this.enabled,
    };
  }

  /**
   * Test connection
   */
  async testConnection() {
    try {
      await this.makeRequest('GET', '/datetime');
      return true;
    } catch (error) {
      throw new Error(`Coinbase connection test failed: ${error.message}`);
    }
  }

  /**
   * Generate signature for authenticated requests
   */
  generateSignature(method, requestPath, body = '') {
    const timestamp = Date.now().toString();
    const message = timestamp + method + requestPath + body;

    return {
      timestamp,
      signature: crypto
        .createHmac('sha256', this.apiSecret)
        .update(message)
        .digest('base64'),
    };
  }

  /**
   * Make authenticated API request
   */
  async makeSignedRequest(method, endpoint, params = {}) {
    const body = Object.keys(params).length > 0 ? JSON.stringify(params) : '';
    const { timestamp, signature } = this.generateSignature(method, endpoint, body);

    const url = `${this.baseUrl}${endpoint}`;

    const headers = {
      'CB-ACCESS-KEY': this.apiKey,
      'CB-ACCESS-SIGN': signature,
      'CB-ACCESS-TIMESTAMP': timestamp,
      'Content-Type': 'application/json',
    };

    const response = await fetch(url, {
      method,
      headers,
      body: method !== 'GET' ? body : undefined,
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.message || `Request failed: ${response.status}`);
    }

    return await response.json();
  }

  /**
   * Make public API request
   */
  async makeRequest(method, endpoint, params = {}) {
    let url = `${this.baseUrl}${endpoint}`;

    if (method === 'GET' && Object.keys(params).length > 0) {
      url += '?' + new URLSearchParams(params).toString();
    }

    const response = await fetch(url, {
      method,
      headers: {
        'Content-Type': 'application/json',
      },
      body: method !== 'GET' ? JSON.stringify(params) : undefined,
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.message || `Request failed: ${response.status}`);
    }

    return await response.json();
  }

  /**
   * Get ticker for a symbol
   */
  async getTicker(symbol) {
    await this.checkRateLimit();

    try {
      // Coinbase format is BTC-USD, convert from CCXT format BTC/USD
      const coinbaseSymbol = this.formatSymbolForCoinbase(symbol);

      const data = await this.makeRequest('GET', `/products/${coinbaseSymbol}/ticker`);

      return {
        symbol: symbol,
        bid: parseFloat(data.bid),
        ask: parseFloat(data.ask),
        last: parseFloat(data.price),
        high: parseFloat(data.high_24h),
        low: parseFloat(data.low_24h),
        volume: parseFloat(data.volume_24h),
        timestamp: new Date(data.time).getTime(),
      };
    } catch (error) {
      this.logger.error('Failed to get ticker', { error: error.message });
      throw error;
    }
  }

  /**
   * Convert symbol format for Coinbase
   */
  formatSymbolForCoinbase(symbol) {
    // Convert BTC/USD to BTC-USD
    return symbol.replace('/', '-');
  }

  /**
   * Convert from Coinbase symbol format
   */
  formatSymbolFromCoinbase(symbol) {
    // Convert BTC-USD to BTC/USD
    return symbol.replace('-', '/');
  }

  /**
   * Get order book
   */
  async getOrderBook(symbol, limit = 100) {
    await this.checkRateLimit();

    try {
      const coinbaseSymbol = this.formatSymbolForCoinbase(symbol);
      const data = await this.makeRequest('GET', `/products/${coinbaseSymbol}/book`, {
        limit: Math.min(limit, 250),
      });

      return {
        symbol,
        bids: data.bids.map(([price, quantity, /* numOrders */]) => ({
          price: parseFloat(price),
          quantity: parseFloat(quantity),
        })),
        asks: data.asks.map(([price, quantity, /* numOrders */]) => ({
          price: parseFloat(price),
          quantity: parseFloat(quantity),
        })),
        timestamp: Date.now(),
      };
    } catch (error) {
      this.logger.error('Failed to get order book', { error: error.message });
      throw error;
    }
  }

  /**
   * Get account balance
   */
  async getBalance(currency = null) {
    await this.checkRateLimit();

    try {
      const data = await this.makeSignedRequest('GET', '/accounts');

      if (currency) {
        const account = data.accounts.find(acc => acc.currency === currency);
        if (!account) {
          return {
            currency,
            total: '0',
            free: '0',
            used: '0',
          };
        }

        return {
          currency: account.currency,
          total: account.available_balance.value,
          free: account.available_balance.value,
          used: (parseFloat(account.balance.value) - parseFloat(account.available_balance.value)).toString(),
        };
      }

      // Return all non-zero balances
      const result = {};
      for (const account of data.accounts) {
        const total = parseFloat(account.balance.value);
        if (total > 0) {
          result[account.currency] = {
            total: account.balance.value,
            free: account.available_balance.value,
            used: (total - parseFloat(account.available_balance.value)).toString(),
          };
        }
      }

      return result;
    } catch (error) {
      this.logger.error('Failed to get balance', { error: error.message });
      throw error;
    }
  }

  /**
   * Create order
   */
  async createOrder(symbol, side, type, amount, price = null, params = {}) {
    await this.checkRateLimit();

    this.validateOrder(symbol, side, type, amount, price);

    this.logger.info('Creating Coinbase order', {
      symbol,
      side,
      type,
      amount,
      price,
    });

    try {
      const coinbaseSymbol = this.formatSymbolForCoinbase(symbol);

      const orderParams = {
        product_id: coinbaseSymbol,
        side: side,
        order_configuration: {},
      };

      if (type === 'market') {
        orderParams.order_configuration.market_market_ioc = {
          base_size: amount,
        };
      } else if (type === 'limit') {
        if (!price) {
          throw new Error('Price is required for limit orders');
        }
        orderParams.order_configuration.limit_limit_gtc = {
          base_size: amount,
          limit_price: price,
        };
      }

      const data = await this.makeSignedRequest('POST', '/orders', orderParams);

      const orderId = data.order_id || data.success_response?.order_id;

      this.logger.trade('coinbase', symbol, side, amount, price || 'market', orderId);

      return {
        id: orderId,
        symbol,
        side,
        type,
        amount,
        price: price || '0',
        filled: '0',
        remaining: amount,
        status: 'new',
        timestamp: Date.now(),
      };
    } catch (error) {
      this.logger.error('Failed to create order', { error: error.message });
      throw error;
    }
  }

  /**
   * Cancel order
   */
  async cancelOrder(orderId, symbol = null) {
    await this.checkRateLimit();

    try {
      const data = await this.makeSignedRequest('POST', '/orders/batch_cancel', {
        order_ids: [orderId],
      });

      this.logger.info('Order canceled', { orderId });

      return {
        id: orderId,
        status: data.results?.[0]?.success === 'true' ? 'canceled' : 'failed',
      };
    } catch (error) {
      this.logger.error('Failed to cancel order', { error: error.message });
      throw error;
    }
  }

  /**
   * Get order status
   */
  async getOrder(orderId, symbol = null) {
    await this.checkRateLimit();

    try {
      const data = await this.makeSignedRequest('GET', `/orders/historical/${orderId}`);

      const order = data.order || data;

      return {
        id: order.order_id,
        clientOrderId: order.client_order_id,
        symbol: this.formatSymbolFromCoinbase(order.product_id),
        side: order.side.toLowerCase(),
        type: order.order_type.toLowerCase(),
        amount: order.order_configuration?.limit_limit_gtc?.base_size ||
               order.order_configuration?.market_market_ioc?.base_size || '0',
        price: order.order_configuration?.limit_limit_gtc?.limit_price || '0',
        filled: order.filled_size || '0',
        remaining: (parseFloat(order.order_configuration?.limit_limit_gtc?.base_size || '0') -
                    parseFloat(order.filled_size || '0')).toString(),
        status: this.parseOrderStatus(order.status),
        timestamp: new Date(order.created_time).getTime(),
        fee: null,
      };
    } catch (error) {
      this.logger.error('Failed to get order', { error: error.message });
      throw error;
    }
  }

  /**
   * Get open orders
   */
  async getOpenOrders(symbol = null) {
    await this.checkRateLimit();

    try {
      const params = {};
      if (symbol) {
        params.product_id = this.formatSymbolForCoinbase(symbol);
      }

      const data = await this.makeSignedRequest('GET', '/orders', params);

      const orders = data.orders || [];

      return orders.map(order => ({
        id: order.order_id,
        clientOrderId: order.client_order_id,
        symbol: this.formatSymbolFromCoinbase(order.product_id),
        side: order.side.toLowerCase(),
        type: order.order_type.toLowerCase(),
        amount: order.order_configuration?.limit_limit_gtc?.base_size ||
               order.order_configuration?.market_market_ioc?.base_size || '0',
        price: order.order_configuration?.limit_limit_gtc?.limit_price || '0',
        filled: order.filled_size || '0',
        remaining: (parseFloat(order.order_configuration?.limit_limit_gtc?.base_size || '0') -
                    parseFloat(order.filled_size || '0')).toString(),
        status: this.parseOrderStatus(order.status),
        timestamp: new Date(order.created_time).getTime(),
        fee: null,
      }));
    } catch (error) {
      this.logger.error('Failed to get open orders', { error: error.message });
      throw error;
    }
  }

  /**
   * Get order history
   */
  async getOrderHistory(symbol = null, limit = 100) {
    await this.checkRateLimit();

    try {
      const params = {
        limit: Math.min(limit, 100),
      };

      if (symbol) {
        params.product_id = this.formatSymbolForCoinbase(symbol);
      }

      const data = await this.makeSignedRequest('GET', '/orders/historical', params);

      const orders = data.orders || [];

      return orders.map(order => ({
        id: order.order_id,
        clientOrderId: order.client_order_id,
        symbol: this.formatSymbolFromCoinbase(order.product_id),
        side: order.side.toLowerCase(),
        type: order.order_type.toLowerCase(),
        amount: order.order_configuration?.limit_limit_gtc?.base_size ||
               order.order_configuration?.market_market_ioc?.base_size || '0',
        price: order.order_configuration?.limit_limit_gtc?.limit_price || '0',
        filled: order.filled_size || '0',
        remaining: (parseFloat(order.order_configuration?.limit_limit_gtc?.base_size || '0') -
                    parseFloat(order.filled_size || '0')).toString(),
        status: this.parseOrderStatus(order.status),
        timestamp: new Date(order.created_time).getTime(),
        fee: null,
      }));
    } catch (error) {
      this.logger.error('Failed to get order history', { error: error.message });
      throw error;
    }
  }

  /**
   * Get trade history (fills)
   */
  async getTradeHistory(symbol = null, limit = 100) {
    await this.checkRateLimit();

    try {
      const params = {
        limit: Math.min(limit, 100),
      };

      if (symbol) {
        params.product_id = this.formatSymbolForCoinbase(symbol);
      }

      const data = await this.makeSignedRequest('GET', '/orders/historical/fills', params);

      const fills = data.fills || [];

      return fills.map(fill => ({
        id: fill.order_id,
        orderId: fill.order_id,
        symbol: this.formatSymbolFromCoinbase(fill.product_id),
        side: fill.side.toLowerCase(),
        amount: fill.size,
        price: fill.price,
        fee: fill.fee,
        feeCurrency: fill.fee_currency || 'USD',
        timestamp: new Date(fill.created_time).getTime(),
        datetime: fill.created_time,
      }));
    } catch (error) {
      this.logger.error('Failed to get trade history', { error: error.message });
      throw error;
    }
  }

  /**
   * Get trading fees
   */
  async getTradingFees(symbol = null) {
    await this.checkRateLimit();

    try {
      const params = {};
      if (symbol) {
        params.product_id = this.formatSymbolForCoinbase(symbol);
      }

      const data = await this.makeSignedRequest('GET', '/transaction_summary', params);

      // Parse fee from transaction summary
      // Default to standard Coinbase fees
      return {
        maker: 0.0015, // 0.15%
        taker: 0.0025, // 0.25%
        volume: data.total_volume || '0',
      };
    } catch (error) {
      this.logger.error('Failed to get trading fees', { error: error.message });
      // Return default Coinbase fees
      return {
        maker: 0.0015, // 0.15%
        taker: 0.0025, // 0.25%
      };
    }
  }

  /**
   * Parse order status from Coinbase to our format
   */
  parseOrderStatus(status) {
    const statusMap = {
      'OPEN': 'new',
      'FILLED': 'filled',
      'PARTIALLY_FILLED': 'partially_filled',
      'CANCELED': 'canceled',
      'PENDING': 'new',
      'REJECTED': 'rejected',
      'EXPIRED': 'expired',
    };

    return statusMap[status] || status.toLowerCase();
  }

  /**
   * Get list of available products
   */
  async getProducts() {
    try {
      const data = await this.makeRequest('GET', '/products');

      return data.products || [];
    } catch (error) {
      this.logger.error('Failed to get products', { error: error.message });
      throw error;
    }
  }

  /**
   * Get product info
   */
  async getProduct(symbol) {
    try {
      const coinbaseSymbol = this.formatSymbolForCoinbase(symbol);
      const data = await this.makeRequest('GET', `/products/${coinbaseSymbol}`);

      return data;
    } catch (error) {
      this.logger.error('Failed to get product info', { error: error.message });
      throw error;
    }
  }

  /**
   * Withdraw to crypto address
   */
  async withdraw(currency, amount, address, params = {}) {
    await this.checkRateLimit();

    try {
      const data = await this.makeSignedRequest('POST', '/withdrawals/crypto', {
        amount,
        currency,
        crypto_address: address,
        ...params,
      });

      this.logger.info('Withdrawal initiated', {
        currency,
        amount,
        address,
        withdrawalId: data.withdrawal_id,
      });

      return {
        id: data.withdrawal_id,
        currency,
        amount,
        address,
        status: 'pending',
      };
    } catch (error) {
      this.logger.error('Failed to withdraw', { error: error.message });
      throw error;
    }
  }

  /**
   * Get deposit address
   */
  async getDepositAddress(currency, params = {}) {
    await this.checkRateLimit();

    try {
      const data = await this.makeSignedRequest('POST', '/addresses', {
        currency,
        ...params,
      });

      return {
        currency,
        address: data.address || data.crypto_address,
        network: data.network,
      };
    } catch (error) {
      this.logger.error('Failed to get deposit address', { error: error.message });
      throw error;
    }
  }
}

/**
 * Create Coinbase exchange instance
 */
function createCoinbaseExchange(options = {}) {
  return new CoinbaseExchange(options);
}

export default CoinbaseExchange;
export { createCoinbaseExchange };
