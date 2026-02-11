/**
 * Agent Crypto Wallet - Exchange Abstraction Layer
 * Provides unified interface for trading on multiple exchanges
 */

import Logger from '../core/logger.js';
import config from '../core/config.js';

/**
 * Supported exchanges
 */
const EXCHANGES = {
  BINANCE: 'binance',
  COINBASE: 'coinbase',
  KRaken: 'kraken',
  OKX: 'okx',
  BYBIT: 'bybit',
};

/**
 * Order types
 */
const ORDER_TYPES = {
  MARKET: 'market',
  LIMIT: 'limit',
  STOP_LOSS: 'stop_loss',
  STOP_LOSS_LIMIT: 'stop_loss_limit',
  TAKE_PROFIT: 'take_profit',
  TAKE_PROFIT_LIMIT: 'take_profit_limit',
  LIMIT_MAKER: 'limit_maker',
};

/**
 * Order sides
 */
const ORDER_SIDES = {
  BUY: 'buy',
  SELL: 'sell',
};

/**
 * Order status
 */
const ORDER_STATUS = {
  NEW: 'new',
  PARTIALLY_FILLED: 'partially_filled',
  FILLED: 'filled',
  CANCELED: 'canceled',
  PENDING_CANCEL: 'pending_cancel',
  REJECTED: 'rejected',
  EXPIRED: 'expired',
};

/**
 * Exchange Abstraction Class
 */
class Exchange {
  constructor(options = {}) {
    this.name = options.name;
    this.enabled = options.enabled !== false;
    this.logger = new Logger({ module: `exchange:${this.name}` });

    // API credentials
    this.apiKey = options.apiKey;
    this.apiSecret = options.apiSecret;
    this.passphrase = options.passphrase; // For some exchanges like Coinbase

    // Configuration
    this.testnet = options.testnet || false;
    this.timeout = options.timeout || 30000;

    // Rate limiting
    this.rateLimit = options.rateLimit || 1200; // requests per minute
    this.requestCount = 0;
    this.requestResetTime = Date.now() + 60000;
  }

  /**
   * Initialize exchange connection
   */
  async initialize() {
    this.logger.info(`Initializing ${this.name} exchange`);

    if (!this.apiKey || !this.apiSecret) {
      throw new Error(`API credentials not configured for ${this.name}`);
    }

    // Test connection
    await this.testConnection();

    this.logger.info(`${this.name} exchange initialized successfully`);

    return {
      name: this.name,
      testnet: this.testnet,
      enabled: this.enabled,
    };
  }

  /**
   * Test connection to exchange
   */
  async testConnection() {
    throw new Error('testConnection must be implemented by subclass');
  }

  /**
   * Get ticker for a symbol
   */
  async getTicker(symbol) {
    throw new Error('getTicker must be implemented by subclass');
  }

  /**
   * Get order book
   */
  async getOrderBook(symbol, limit = 100) {
    throw new Error('getOrderBook must be implemented by subclass');
  }

  /**
   * Get account balance
   */
  async getBalance() {
    throw new Error('getBalance must be implemented by subclass');
  }

  /**
   * Create order
   */
  async createOrder(symbol, side, type, amount, price = null, params = {}) {
    throw new Error('createOrder must be implemented by subclass');
  }

  /**
   * Cancel order
   */
  async cancelOrder(orderId, symbol = null) {
    throw new Error('cancelOrder must be implemented by subclass');
  }

  /**
   * Get order status
   */
  async getOrder(orderId, symbol = null) {
    throw new Error('getOrder must be implemented by subclass');
  }

  /**
   * Get open orders
   */
  async getOpenOrders(symbol = null) {
    throw new Error('getOpenOrders must be implemented by subclass');
  }

  /**
   * Get order history
   */
  async getOrderHistory(symbol = null, limit = 100) {
    throw new Error('getOrderHistory must be implemented by subclass');
  }

  /**
   * Get trade history
   */
  async getTradeHistory(symbol = null, limit = 100) {
    throw new Error('getTradeHistory must be implemented by subclass');
  }

  /**
   * Get trading fees
   */
  async getTradingFees(symbol = null) {
    throw new Error('getTradingFees must be implemented by subclass');
  }

  /**
   * Rate limit check
   */
  async checkRateLimit() {
    const now = Date.now();

    if (now > this.requestResetTime) {
      this.requestCount = 0;
      this.requestResetTime = now + 60000;
    }

    if (this.requestCount >= this.rateLimit) {
      const waitTime = this.requestResetTime - now;
      this.logger.warn(`Rate limit reached, waiting ${waitTime}ms`);
      await new Promise(resolve => setTimeout(resolve, waitTime));
      this.requestCount = 0;
      this.requestResetTime = Date.now() + 60000;
    }

    this.requestCount++;
  }

  /**
   * Normalize symbol
   */
  normalizeSymbol(symbol) {
    return symbol.toUpperCase();
  }

  /**
   * Parse order response
   */
  parseOrderResponse(response) {
    return {
      id: response.id || response.orderId,
      symbol: response.symbol,
      side: response.side,
      type: response.type,
      amount: response.amount,
      price: response.price,
      filled: response.filled || '0',
      remaining: response.remaining || response.amount,
      status: this.parseOrderStatus(response.status),
      timestamp: response.timestamp || Date.now(),
      fee: response.fee || null,
    };
  }

  /**
   * Parse order status
   */
  parseOrderStatus(status) {
    const statusMap = {
      'new': ORDER_STATUS.NEW,
      'partiallyFilled': ORDER_STATUS.PARTIALLY_FILLED,
      'filled': ORDER_STATUS.FILLED,
      'canceled': ORDER_STATUS.CANCELED,
      'pendingCancel': ORDER_STATUS.PENDING_CANCEL,
      'rejected': ORDER_STATUS.REJECTED,
      'expired': ORDER_STATUS.EXPIRED,
    };

    return statusMap[status] || status;
  }

  /**
   * Calculate order value
   */
  calculateOrderValue(amount, price) {
    return parseFloat(amount) * parseFloat(price);
  }

  /**
   * Validate order parameters
   */
  validateOrder(symbol, side, type, amount, price) {
    if (!symbol) {
      throw new Error('Symbol is required');
    }

    if (!Object.values(ORDER_SIDES).includes(side)) {
      throw new Error(`Invalid side: ${side}`);
    }

    if (!Object.values(ORDER_TYPES).includes(type)) {
      throw new Error(`Invalid order type: ${type}`);
    }

    if (!amount || parseFloat(amount) <= 0) {
      throw new Error('Amount must be greater than 0');
    }

    if (type === ORDER_TYPES.LIMIT && (!price || parseFloat(price) <= 0)) {
      throw new Error('Price is required for limit orders');
    }
  }

  /**
   * Format symbol for exchange
   */
  formatSymbol(base, quote) {
    return `${base.toUpperCase()}/${quote.toUpperCase()}`;
  }

  /**
   * Get exchange info
   */
  getExchangeInfo() {
    return {
      name: this.name,
      enabled: this.enabled,
      testnet: this.testnet,
      rateLimit: this.rateLimit,
    };
  }
}

/**
 * Exchange Manager Class
 */
class ExchangeManager {
  constructor(options = {}) {
    this.logger = new Logger({ module: 'exchange-manager' });
    this.exchanges = new Map();
    this.defaultExchange = options.defaultExchange || EXCHANGES.BINANCE;
  }

  /**
   * Register exchange
   */
  registerExchange(name, exchange) {
    this.exchanges.set(name, exchange);
    this.logger.info(`Exchange registered: ${name}`);
  }

  /**
   * Unregister exchange
   */
  unregisterExchange(name) {
    this.exchanges.delete(name);
    this.logger.info(`Exchange unregistered: ${name}`);
  }

  /**
   * Get exchange
   */
  getExchange(name = null) {
    const exchangeName = name || this.defaultExchange;

    if (!this.exchanges.has(exchangeName)) {
      throw new Error(`Exchange not found: ${exchangeName}`);
    }

    return this.exchanges.get(exchangeName);
  }

  /**
   * Get all exchanges
   */
  getAllExchanges() {
    return Array.from(this.exchanges.values());
  }

  /**
   * Get enabled exchanges
   */
  getEnabledExchanges() {
    return this.getAllExchanges().filter(exchange => exchange.enabled);
  }

  /**
   * Initialize all exchanges
   */
  async initializeAll() {
    const results = [];

    for (const [name, exchange] of this.exchanges) {
      try {
        if (exchange.enabled) {
          const result = await exchange.initialize();
          results.push({ name, success: true, data: result });
        }
      } catch (error) {
        this.logger.error(`Failed to initialize ${name}`, { error: error.message });
        results.push({ name, success: false, error: error.message });
      }
    }

    return results;
  }

  /**
   * Get best price across exchanges
   */
  async getBestPrice(symbol) {
    const enabled = this.getEnabledExchanges();
    const prices = [];

    for (const exchange of enabled) {
      try {
        const ticker = await exchange.getTicker(symbol);
        prices.push({
          exchange: exchange.name,
          bid: parseFloat(ticker.bid),
          ask: parseFloat(ticker.ask),
          spread: parseFloat(ticker.ask) - parseFloat(ticker.bid),
        });
      } catch (error) {
        this.logger.warn(`Failed to get price from ${exchange.name}`, { error: error.message });
      }
    }

    if (prices.length === 0) {
      throw new Error('No prices available');
    }

    // Find best bid (highest) and best ask (lowest)
    const bestBid = prices.reduce((best, current) => current.bid > best.bid ? current : best);
    const bestAsk = prices.reduce((best, current) => current.ask < best.ask ? current : best);

    return {
      symbol,
      bestBid,
      bestAsk,
      allPrices: prices,
    };
  }

  /**
   * Get arbitrage opportunities
   */
  async getArbitrageOpportunities(symbols, minProfitPercent = 1) {
    const opportunities = [];

    for (const symbol of symbols) {
      try {
        const prices = await this.getBestPrice(symbol);
        const profit = ((bestAsk.ask - bestBid.bid) / bestBid.bid) * 100;

        if (profit >= minProfitPercent) {
          opportunities.push({
            symbol,
            buyExchange: bestAsk.exchange,
            sellExchange: bestBid.exchange,
            buyPrice: bestAsk.ask,
            sellPrice: bestBid.bid,
            profitPercent: profit,
          });
        }
      } catch (error) {
        this.logger.warn(`Failed to check arbitrage for ${symbol}`, { error: error.message });
      }
    }

    return opportunities;
  }
}

/**
 * Create exchange manager
 */
function createExchangeManager(options = {}) {
  return new ExchangeManager(options);
}

export default Exchange;
export {
  ExchangeManager,
  createExchangeManager,
  EXCHANGES,
  ORDER_TYPES,
  ORDER_SIDES,
  ORDER_STATUS,
};
