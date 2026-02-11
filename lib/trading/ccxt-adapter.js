/**
 * Agent Crypto Wallet - CCXT Adapter
 * Adapter for CCXT library to support multiple exchanges
 */

import ccxt from 'ccxt';
import Exchange from './exchanges.js';
import Logger from '../core/logger.js';
import config from '../core/config.js';

/**
 * CCXT Exchange Class
 * Wraps CCXT exchange implementation
 */
class CCXTExchange extends Exchange {
  constructor(exchangeId, options = {}) {
    const exchangeOptions = {
      apiKey: options.apiKey,
      secret: options.apiSecret,
      password: options.passphrase, // CCXT uses 'password' for passphrase
      enableRateLimit: true,
      timeout: options.timeout || 30000,
      ...options.config,
    };

    // Set sandbox/testnet mode
    if (options.testnet) {
      exchangeOptions.sandboxMode = true;
    }

    // Create CCXT exchange instance
    const ccxtExchange = new ccxt[exchangeId](exchangeOptions);

    super({
      name: exchangeId,
      enabled: options.enabled !== false,
      apiKey: options.apiKey,
      apiSecret: options.apiSecret,
      passphrase: options.passphrase,
      testnet: options.testnet,
      timeout: options.timeout,
    });

    this.ccxt = ccxtExchange;
    this.exchangeId = exchangeId;
  }

  /**
   * Initialize exchange connection
   */
  async initialize() {
    this.logger.info(`Initializing CCXT exchange: ${this.exchangeId}`);

    if (!this.ccxt.apiKey || !this.ccxt.secret) {
      throw new Error(`API credentials not configured for ${this.exchangeId}`);
    }

    // Test connection by fetching balance
    try {
      await this.ccxt.fetchBalance();
      this.logger.info(`${this.exchangeId} exchange initialized successfully`);
    } catch (error) {
      this.logger.error(`Failed to connect to ${this.exchangeId}`, { error: error.message });
      throw new Error(`Failed to connect to ${this.exchangeId}: ${error.message}`);
    }

    return {
      name: this.exchangeId,
      testnet: this.testnet,
      enabled: this.enabled,
      has: this.ccxt.has,
    };
  }

  /**
   * Test connection
   */
  async testConnection() {
    try {
      await this.ccxt.fetchBalance();
      return true;
    } catch (error) {
      throw new Error(`Connection test failed: ${error.message}`);
    }
  }

  /**
   * Get ticker for a symbol
   */
  async getTicker(symbol) {
    await this.checkRateLimit();

    try {
      const ticker = await this.ccxt.fetchTicker(symbol);
      return {
        symbol: ticker.symbol,
        bid: ticker.bid,
        ask: ticker.ask,
        last: ticker.last,
        high: ticker.high,
        low: ticker.low,
        volume: ticker.baseVolume,
        timestamp: ticker.timestamp,
      };
    } catch (error) {
      this.logger.error('Failed to get ticker', { error: error.message });
      throw error;
    }
  }

  /**
   * Get order book
   */
  async getOrderBook(symbol, limit = 100) {
    await this.checkRateLimit();

    try {
      const orderBook = await this.ccxt.fetchOrderBook(symbol, limit);

      return {
        symbol,
        bids: orderBook.bids.slice(0, limit),
        asks: orderBook.asks.slice(0, limit),
        timestamp: orderBook.timestamp,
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
      const balance = await this.ccxt.fetchBalance();

      if (currency) {
        return {
          currency,
          total: balance[currency]?.total || '0',
          free: balance[currency]?.free || '0',
          used: balance[currency]?.used || '0',
        };
      }

      // Return all non-zero balances
      const result = {};
      for (const [curr, data] of Object.entries(balance)) {
        if (typeof data === 'object' && data.total > 0) {
          result[curr] = {
            total: data.total,
            free: data.free,
            used: data.used,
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

    this.logger.info('Creating order', {
      exchange: this.exchangeId,
      symbol,
      side,
      type,
      amount,
      price,
    });

    try {
      let order;

      if (type === 'market') {
        order = await this.ccxt.createMarketOrder(symbol, side, amount, params);
      } else if (type === 'limit') {
        if (!price) {
          throw new Error('Price is required for limit orders');
        }
        order = await this.ccxt.createLimitOrder(symbol, side, amount, price, params);
      } else {
        // For other order types, use the generic createOrder
        order = await this.ccxt.createOrder(symbol, type, side, amount, price, params);
      }

      this.logger.trade(this.exchangeId, symbol, side, amount, price || 'market', order.id);

      return this.parseOrderResponse(order);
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
      const result = await this.ccxt.cancelOrder(orderId, symbol);

      this.logger.info('Order canceled', { orderId, symbol });

      return {
        id: result.id,
        status: 'canceled',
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
      const order = await this.ccxt.fetchOrder(orderId, symbol);
      return this.parseOrderResponse(order);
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
      const orders = await this.ccxt.fetchOpenOrders(symbol);
      return orders.map(order => this.parseOrderResponse(order));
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
      const orders = await this.ccxt.fetchOrders(symbol, undefined, limit);
      return orders.map(order => this.parseOrderResponse(order));
    } catch (error) {
      this.logger.error('Failed to get order history', { error: error.message });
      throw error;
    }
  }

  /**
   * Get trade history
   */
  async getTradeHistory(symbol = null, limit = 100) {
    await this.checkRateLimit();

    try {
      const trades = await this.ccxt.fetchMyTrades(symbol, undefined, limit);

      return trades.map(trade => ({
        id: trade.id,
        orderId: trade.order,
        symbol: trade.symbol,
        side: trade.side,
        amount: trade.amount,
        price: trade.price,
        fee: trade.fee ? trade.fee.cost : null,
        feeCurrency: trade.fee ? trade.fee.currency : null,
        timestamp: trade.timestamp,
        datetime: trade.datetime,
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
      const fees = await this.ccxt.fetchTradingFees();

      if (symbol && fees[symbol]) {
        return fees[symbol];
      }

      return fees;
    } catch (error) {
      this.logger.error('Failed to get trading fees', { error: error.message });

      // Return default fees if fetch fails
      return {
        maker: 0.001, // 0.1%
        taker: 0.001, // 0.1%
      };
    }
  }

  /**
   * Parse order response
   */
  parseOrderResponse(order) {
    return {
      id: order.id,
      clientOrderId: order.clientOrderId,
      symbol: order.symbol,
      side: order.side,
      type: order.type,
      amount: order.amount,
      price: order.price,
      filled: order.filled || '0',
      remaining: order.remaining || order.amount,
      status: this.parseOrderStatus(order.status),
      timestamp: order.timestamp,
      datetime: order.datetime,
      fee: order.fee ? {
        cost: order.fee.cost,
        currency: order.fee.currency,
        rate: order.fee.rate,
      } : null,
      trades: order.trades || [],
    };
  }

  /**
   * Parse order status from CCXT to our format
   */
  parseOrderStatus(status) {
    const statusMap = {
      'open': 'new',
      'closed': 'filled',
      'canceled': 'canceled',
      'rejected': 'rejected',
      'expired': 'expired',
    };

    return statusMap[status] || status;
  }

  /**
   * Get supported symbols
   */
  async getSymbols() {
    try {
      await this.ccxt.loadMarkets();
      return Object.keys(this.ccxt.markets);
    } catch (error) {
      this.logger.error('Failed to get symbols', { error: error.message });
      return [];
    }
  }

  /**
   * Get market info
   */
  async getMarket(symbol) {
    try {
      await this.ccxt.loadMarkets();
      return this.ccxt.market(symbol);
    } catch (error) {
      this.logger.error('Failed to get market info', { error: error.message });
      return null;
    }
  }

  /**
   * Withdraw funds
   */
  async withdraw(currency, amount, address, params = {}) {
    await this.checkRateLimit();

    try {
      const result = await this.ccxt.withdraw(currency, amount, address, params);

      this.logger.info('Withdrawal initiated', {
        currency,
        amount,
        address,
        txId: result.id,
      });

      return {
        id: result.id,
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
      const address = await this.ccxt.fetchDepositAddress(currency, params);

      return {
        currency,
        address: address.address,
        tag: address.tag,
        network: address.network,
      };
    } catch (error) {
      this.logger.error('Failed to get deposit address', { error: error.message });
      throw error;
    }
  }
}

/**
 * Create CCXT exchange instance
 */
function createCCXTExchange(exchangeId, options = {}) {
  if (!ccxt[exchangeId]) {
    throw new Error(`Unsupported exchange: ${exchangeId}`);
  }

  return new CCXTExchange(exchangeId, options);
}

/**
 * Get list of supported CCXT exchanges
 */
function getSupportedExchanges() {
  return Object.keys(ccxt).filter(key => typeof ccxt[key] === 'function');
}

export default CCXTExchange;
export {
  createCCXTExchange,
  getSupportedExchanges,
  CCXTExchange,
};
