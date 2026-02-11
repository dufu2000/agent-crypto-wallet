/**
 * Agent Crypto Wallet - Binance Exchange
 * Direct Binance API implementation (alternative to CCXT)
 */

import Exchange from './exchanges.js';
import Logger from '../core/logger.js';
import config from '../core/config.js';
import crypto from 'crypto';

/**
 * Binance API endpoints
 */
const BINANCE_API = {
  mainnet: {
    rest: 'https://api.binance.com',
    websocket: 'wss://stream.binance.com:9443/ws',
  },
  testnet: {
    rest: 'https://testnet.binance.vision',
    websocket: 'wss://testnet.binance.vision/ws',
  },
};

/**
 * Binance Exchange Class
 */
class BinanceExchange extends Exchange {
  constructor(options = {}) {
    super({
      name: 'binance',
      enabled: options.enabled !== false,
      apiKey: options.apiKey || config.get('exchanges.binance.apiKey'),
      apiSecret: options.apiSecret || config.get('exchanges.binance.apiSecret'),
      testnet: options.testnet || config.get('exchanges.binance.testnet'),
      timeout: options.timeout || 30000,
    });

    // API configuration
    this.apiKey = this.apiKey || options.apiKey;
    this.apiSecret = this.apiSecret || options.apiSecret;

    const network = this.testnet ? BINANCE_API.testnet : BINANCE_API.mainnet;
    this.baseUrl = options.baseUrl || network.rest;
    this.recvWindow = options.recvWindow || 5000;
  }

  /**
   * Initialize exchange connection
   */
  async initialize() {
    this.logger.info('Initializing Binance exchange');

    if (!this.apiKey || !this.apiSecret) {
      throw new Error('Binance API credentials not configured');
    }

    // Test connection
    await this.testConnection();

    this.logger.info('Binance exchange initialized successfully');

    return {
      name: 'binance',
      testnet: this.testnet,
      enabled: this.enabled,
    };
  }

  /**
   * Test connection
   */
  async testConnection() {
    try {
      await this.makeRequest('GET', '/api/v3/ping');
      return true;
    } catch (error) {
      throw new Error(`Binance connection test failed: ${error.message}`);
    }
  }

  /**
   * Make signed API request
   */
  async makeSignedRequest(method, endpoint, params = {}) {
    const timestamp = Date.now();
    const queryString = new URLSearchParams({
      ...params,
      timestamp,
    }).toString();

    const signature = crypto
      .createHmac('sha256', this.apiSecret)
      .update(queryString)
      .digest('hex');

    const url = `${this.baseUrl}${endpoint}?${queryString}&signature=${signature}`;

    const response = await fetch(url, {
      method,
      headers: {
        'X-MBX-APIKEY': this.apiKey,
        'Content-Type': 'application/json',
      },
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.msg || `Request failed: ${response.status}`);
    }

    return await response.json();
  }

  /**
   * Make public API request
   */
  async makeRequest(method, endpoint, params = {}) {
    let url = `${this.baseUrl}${endpoint}`;

    if (Object.keys(params).length > 0) {
      url += '?' + new URLSearchParams(params).toString();
    }

    const response = await fetch(url, {
      method,
      headers: {
        'Content-Type': 'application/json',
      },
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.msg || `Request failed: ${response.status}`);
    }

    return await response.json();
  }

  /**
   * Get ticker for a symbol
   */
  async getTicker(symbol) {
    await this.checkRateLimit();

    try {
      const data = await this.makeRequest('GET', '/api/v3/ticker/24hr', { symbol });

      return {
        symbol: data.symbol,
        bid: parseFloat(data.bidPrice),
        ask: parseFloat(data.askPrice),
        last: parseFloat(data.lastPrice),
        high: parseFloat(data.highPrice),
        low: parseFloat(data.lowPrice),
        volume: parseFloat(data.volume),
        quoteVolume: parseFloat(data.quoteVolume),
        change: parseFloat(data.priceChange),
        changePercent: parseFloat(data.priceChangePercent),
        timestamp: data.closeTime,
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
      const data = await this.makeRequest('GET', '/api/v3/depth', {
        symbol,
        limit: Math.min(limit, 5000),
      });

      return {
        symbol,
        bids: data.bids.map(([price, quantity]) => ({
          price: parseFloat(price),
          quantity: parseFloat(quantity),
        })),
        asks: data.asks.map(([price, quantity]) => ({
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
  async getBalance() {
    await this.checkRateLimit();

    try {
      const data = await this.makeSignedRequest('GET', '/api/v3/account');

      const result = {};
      for (const balance of data.balances) {
        const total = parseFloat(balance.free) + parseFloat(balance.locked);
        if (total > 0) {
          result[balance.asset] = {
            total: total.toString(),
            free: balance.free,
            used: balance.locked,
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

    this.logger.info('Creating Binance order', {
      symbol,
      side,
      type,
      amount,
      price,
    });

    try {
      const orderParams = {
        symbol,
        side: side.toUpperCase(),
        type: type.toUpperCase(),
        quantity: amount,
        ...params,
      };

      if (type === 'limit') {
        if (!price) {
          throw new Error('Price is required for limit orders');
        }
        orderParams.price = price;
        orderParams.timeInForce = params.timeInForce || 'GTC';
      }

      const data = await this.makeSignedRequest('POST', '/api/v3/order', orderParams);

      this.logger.trade('binance', symbol, side, amount, price || 'market', data.orderId);

      return this.parseOrderResponse({
        id: data.orderId.toString(),
        clientOrderId: data.clientOrderId,
        symbol: data.symbol,
        side: data.side.toLowerCase(),
        type: data.type.toLowerCase(),
        amount: data.origQty,
        price: data.price || '0',
        filled: data.executedQty,
        remaining: (parseFloat(data.origQty) - parseFloat(data.executedQty)).toString(),
        status: this.parseOrderStatus(data.status),
        timestamp: data.transactTime,
        fee: null,
      });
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

    if (!symbol) {
      throw new Error('Symbol is required for canceling orders on Binance');
    }

    try {
      await this.makeSignedRequest('DELETE', '/api/v3/order', {
        symbol,
        orderId: orderId,
      });

      this.logger.info('Order canceled', { orderId, symbol });

      return {
        id: orderId.toString(),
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
  async getOrder(orderId, symbol) {
    await this.checkRateLimit();

    if (!symbol) {
      throw new Error('Symbol is required for fetching orders on Binance');
    }

    try {
      const data = await this.makeSignedRequest('GET', '/api/v3/order', {
        symbol,
        orderId: orderId,
      });

      return this.parseOrderResponse({
        id: data.orderId.toString(),
        clientOrderId: data.clientOrderId,
        symbol: data.symbol,
        side: data.side.toLowerCase(),
        type: data.type.toLowerCase(),
        amount: data.origQty,
        price: data.price || '0',
        filled: data.executedQty,
        remaining: (parseFloat(data.origQty) - parseFloat(data.executedQty)).toString(),
        status: this.parseOrderStatus(data.status),
        timestamp: data.transactTime,
        fee: null,
      });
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
      const params = symbol ? { symbol } : {};
      const data = await this.makeSignedRequest('GET', '/api/v3/openOrders', params);

      return data.map(order => this.parseOrderResponse({
        id: order.orderId.toString(),
        clientOrderId: order.clientOrderId,
        symbol: order.symbol,
        side: order.side.toLowerCase(),
        type: order.type.toLowerCase(),
        amount: order.origQty,
        price: order.price || '0',
        filled: order.executedQty,
        remaining: (parseFloat(order.origQty) - parseFloat(order.executedQty)).toString(),
        status: this.parseOrderStatus(order.status),
        timestamp: order.time,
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
        limit: Math.min(limit, 1000),
      };

      if (symbol) {
        params.symbol = symbol;
      }

      const data = await this.makeSignedRequest('GET', '/api/v3/allOrders', params);

      return data.map(order => this.parseOrderResponse({
        id: order.orderId.toString(),
        clientOrderId: order.clientOrderId,
        symbol: order.symbol,
        side: order.side.toLowerCase(),
        type: order.type.toLowerCase(),
        amount: order.origQty,
        price: order.price || '0',
        filled: order.executedQty,
        remaining: (parseFloat(order.origQty) - parseFloat(order.executedQty)).toString(),
        status: this.parseOrderStatus(order.status),
        timestamp: order.time,
        fee: null,
      }));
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

    if (!symbol) {
      throw new Error('Symbol is required for fetching trade history on Binance');
    }

    try {
      const data = await this.makeSignedRequest('GET', '/api/v3/myTrades', {
        symbol,
        limit: Math.min(limit, 1000),
      });

      return data.map(trade => ({
        id: trade.id.toString(),
        orderId: trade.orderId.toString(),
        symbol: trade.symbol,
        side: trade.isBuyer ? 'buy' : 'sell',
        amount: trade.qty,
        price: trade.price,
        fee: trade.commission,
        feeCurrency: trade.commissionAsset,
        timestamp: trade.time,
        datetime: new Date(trade.time).toISOString(),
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
      const data = await this.makeSignedRequest('GET', '/api/v3/account');

      const fees = {
        maker: data.makerCommission ? data.makerCommission / 10000 : 0.001, // Convert basis points
        taker: data.takerCommission ? data.takerCommission / 10000 : 0.001,
      };

      return fees;
    } catch (error) {
      this.logger.error('Failed to get trading fees', { error: error.message });
      // Return default fees
      return {
        maker: 0.001, // 0.1%
        taker: 0.001, // 0.1%
      };
    }
  }

  /**
   * Parse order status from Binance to our format
   */
  parseOrderStatus(status) {
    const statusMap = {
      'NEW': 'new',
      'PARTIALLY_FILLED': 'partially_filled',
      'FILLED': 'filled',
      'CANCELED': 'canceled',
      'PENDING_CANCEL': 'pending_cancel',
      'REJECTED': 'rejected',
      'EXPIRED': 'expired',
    };

    return statusMap[status] || status.toLowerCase();
  }

  /**
   * Get exchange info (symbols, trading rules)
   */
  async getExchangeInfo(symbol = null) {
    try {
      const params = symbol ? { symbol } : {};
      const data = await this.makeRequest('GET', '/api/v3/exchangeInfo', params);

      return data;
    } catch (error) {
      this.logger.error('Failed to get exchange info', { error: error.message });
      throw error;
    }
  }
}

/**
 * Create Binance exchange instance
 */
function createBinanceExchange(options = {}) {
  return new BinanceExchange(options);
}

export default BinanceExchange;
export { createBinanceExchange };
