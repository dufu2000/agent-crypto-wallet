/**
 * Agent Crypto Wallet - TRON Chain Implementation
 * Handles TRON and TRC20 token operations using TronWeb
 */

import TronWeb from 'tronweb';
import * as bip39 from 'bip39';
import { hdkey } from 'ethereumjs-wallet';
import Logger from '../core/logger.js';
import config from '../core/config.js';
import security from '../core/security.js';

/**
 * TRON network configurations
 */
const NETWORKS = {
  mainnet: {
    fullNode: 'https://api.trongrid.io',
    solidityNode: 'https://api.trongrid.io',
    eventServer: 'https://api.trongrid.io',
  },
  nile: {
    fullNode: 'https://nile.trongrid.io',
    solidityNode: 'https://nile.trongrid.io',
    eventServer: 'https://nile.trongrid.io',
  },
  shasta: {
    fullNode: 'https://api.shasta.trongrid.io',
    solidityNode: 'https://api.shasta.trongrid.io',
    eventServer: 'https://api.shasta.trongrid.io',
  },
};

/**
 * Common TRC20 token addresses
 */
const TOKENS = {
  USDT: 'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t',
  USDC: 'TEkxiTehnzSmSe2XqrBj4w32Run966rdz8',
  USDD: 'TPYmHEhy5n8TCEfYqh6VwthFJmDmLogXJv',
};

/**
 * TRC20 ABI (minimal)
 */
const TRC20_ABI = [
  {
    'constant': false,
    'inputs': [
      { 'name': '_spender', 'type': 'address' },
      { 'name': '_value', 'type': 'uint256' }
    ],
    'name': 'approve',
    'outputs': [{ 'name': '', 'type': 'bool' }],
    'type': 'function'
  },
  {
    'constant': true,
    'inputs': [],
    'name': 'totalSupply',
    'outputs': [{ 'name': '', 'type': 'uint256' }],
    'type': 'function'
  },
  {
    'constant': false,
    'inputs': [
      { 'name': '_from', 'type': 'address' },
      { 'name': '_to', 'type': 'address' },
      { 'name': '_value', 'type': 'uint256' }
    ],
    'name': 'transferFrom',
    'outputs': [{ 'name': '', 'type': 'bool' }],
    'type': 'function'
  },
  {
    'constant': true,
    'inputs': [],
    'name': 'decimals',
    'outputs': [{ 'name': '', 'type': 'uint8' }],
    'type': 'function'
  },
  {
    'constant': true,
    'inputs': [{ 'name': '_owner', 'type': 'address' }],
    'name': 'balanceOf',
    'outputs': [{ 'name': 'balance', 'type': 'uint256' }],
    'type': 'function'
  },
  {
    'constant': true,
    'inputs': [],
    'name': 'symbol',
    'outputs': [{ 'name': '', 'type': 'string' }],
    'type': 'function'
  },
  {
    'constant': false,
    'inputs': [
      { 'name': '_to', 'type': 'address' },
      { 'name': '_value', 'type': 'uint256' }
    ],
    'name': 'transfer',
    'outputs': [{ 'name': '', 'type': 'bool' }],
    'type': 'function'
  },
  {
    'constant': true,
    'inputs': [
      { 'name': '_owner', 'type': 'address' },
      { 'name': '_spender', 'type': 'address' }
    ],
    'name': 'allowance',
    'outputs': [{ 'name': '', 'type': 'uint256' }],
    'type': 'function'
  },
  {
    'constant': true,
    'inputs': [],
    'name': 'name',
    'outputs': [{ 'name': '', 'type': 'string' }],
    'type': 'function'
  },
];

/**
 * TRON Chain Class
 */
class TronChain {
  constructor(options = {}) {
    this.network = options.network || 'mainnet';
    this.networkConfig = NETWORKS[this.network];
    this.logger = new Logger({ module: `tron:${this.network}`);

    // Initialize TronWeb
    const fullNode = options.fullNode || this.networkConfig.fullNode || config.get('nodes.tron');
    this.tronWeb = new TronWeb({
      fullNode: fullNode,
      solidityNode: fullNode,
      eventServer: fullNode,
    });

    // Account data
    this.seedPhrase = null;
    this.privateKey = null;
    this.address = null;
    this.hdPath = options.hdPath || config.get('wallet.hdPathTRON');

    // Tokens
    this.tokens = TOKENS;
  }

  /**
   * Initialize TRON wallet from seed phrase
   */
  async initialize(seedPhrase, options = {}) {
    if (!bip39.validateMnemonic(seedPhrase)) {
      throw new Error('Invalid seed phrase');
    }

    this.seedPhrase = seedPhrase;
    const hdPath = options.hdPath || this.hdPath;

    // Derive private key from seed phrase using BIP44
    const seed = await bip39.mnemonicToSeed(seedPhrase);
    const hdwallet = hdkey.fromMasterSeed(seed);
    const wallet = hdwallet.derivePath(hdPath).getWallet();

    this.privateKey = wallet.getPrivateKey().toString('hex');

    // Initialize TronWeb with private key
    this.tronWeb.setPrivateKey(this.privateKey);
    this.address = this.tronWeb.address.fromHex(
      this.tronWeb.address.toHex(wallet.getAddress().toString())
    );

    this.logger.info('TRON wallet initialized', {
      address: this.address,
      network: this.network,
    });

    return {
      address: this.address,
      network: this.network,
      hdPath,
    };
  }

  /**
   * Generate new wallet
   */
  async generateWallet() {
    const seedPhrase = bip39.generateMnemonic();
    return this.initialize(seedPhrase);
  }

  /**
   * Get address
   */
  getAddress() {
    return this.address;
  }

  /**
   * Get TRX balance
   */
  async getBalance() {
    if (!this.address) {
      throw new Error('Wallet not initialized');
    }

    try {
      const balance = await this.tronWeb.trx.getBalance(this.address);
      const formatted = this.tronWeb.fromSun(balance);

      this.logger.debug('Balance fetched', {
        address: this.address,
        balance: formatted,
      });

      return {
        balance: formatted.toString(),
        sun: balance.toString(),
        decimals: 6,
      };
    } catch (error) {
      this.logger.error('Failed to get balance', { error: error.message });
      throw error;
    }
  }

  /**
   * Get TRC20 token balance
   */
  async getTokenBalance(tokenAddress) {
    if (!this.address) {
      throw new Error('Wallet not initialized');
    }

    try {
      const contract = await this.tronWeb.contract().at(tokenAddress);

      const balance = await contract.balanceOf(this.address).call();
      const decimals = await contract.decimals().call();
      const symbol = await contract.symbol().call();

      const formatted = (balance / Math.pow(10, decimals)).toString();

      this.logger.debug('Token balance fetched', {
        address: this.address,
        token: symbol,
        balance: formatted,
      });

      return {
        balance: formatted,
        raw: balance.toString(),
        decimals: Number(decimals),
        symbol,
        address: tokenAddress,
      };
    } catch (error) {
      this.logger.error('Failed to get token balance', { error: error.message });
      throw error;
    }
  }

  /**
   * Get all token balances
   */
  async getAllBalances() {
    const balances = {
      native: await this.getBalance(),
      tokens: {},
    };

    for (const [symbol, address] of Object.entries(this.tokens)) {
      try {
        balances.tokens[symbol] = await this.getTokenBalance(address);
      } catch (error) {
        this.logger.warn(`Failed to get ${symbol} balance`, { error: error.message });
      }
    }

    return balances;
  }

  /**
   * Estimate bandwidth for transaction
   */
  async estimateBandwidth(to, amount, isToken = false) {
    // TRON bandwidth estimation
    // Each transaction consumes ~250-350 bandwidth
    // Each byte of transaction data consumes 1 bandwidth
    const baseBandwidth = isToken ? 350 : 250;
    return baseBandwidth;
  }

  /**
   * Estimate energy for smart contract calls
   */
  async estimateEnergy(tokenAddress, to, amount) {
    try {
      const contract = await this.tronWeb.contract().at(tokenAddress);
      const value = this.tronWeb.toDecimal(amount);

      // This would typically require a dry-run transaction
      // For now, return a typical TRC20 transfer energy cost
      return 35000; // Typical TRC20 transfer energy
    } catch (error) {
      this.logger.error('Failed to estimate energy', { error: error.message });
      return 35000; // Default estimate
    }
  }

  /**
   * Send TRX
   */
  async send(to, amount, options = {}) {
    if (!this.address) {
      throw new Error('Wallet not initialized');
    }

    this.logger.info('Sending TRX', {
      from: this.address,
      to,
      amount,
    });

    try {
      // Convert amount to SUN (1 TRX = 1,000,000 SUN)
      const amountInSun = this.tronWeb.toSun(amount);

      // Build transaction
      const transaction = await this.tronWeb.transactionBuilder.sendTrx(
        to,
        amountInSun,
        this.address
      );

      // Sign transaction
      const signed = await this.tronWeb.trx.sign(transaction, this.privateKey);

      // Broadcast transaction
      const result = await this.tronWeb.trx.sendRawTransaction(signed);

      if (!result.result) {
        throw new Error(result.code || 'Transaction failed');
      }

      const txId = signed.txID;

      this.logger.payment(this.address, to, amount, 'TRX', txId);

      return {
        txId,
        status: 'broadcast',
        result: result.result,
      };
    } catch (error) {
      this.logger.error('Failed to send TRX', { error: error.message });
      throw error;
    }
  }

  /**
   * Send TRC20 token
   */
  async sendToken(tokenAddress, to, amount, options = {}) {
    if (!this.address) {
      throw new Error('Wallet not initialized');
    }

    this.logger.info('Sending TRC20 token', {
      from: this.address,
      to,
      token: tokenAddress,
      amount,
    });

    try {
      const contract = await this.tronWeb.contract().at(tokenAddress);
      const decimals = await contract.decimals().call();
      const symbol = await contract.symbol().call();

      // Convert amount to token units
      const value = this.tronWeb.toBigNumber(amount).multiply(this.tronWeb.toBigNumber(10).pow(decimals));

      // Send transaction
      const transaction = await contract.transfer(to, value).send({
        from: this.address,
      });

      const txId = transaction;

      this.logger.payment(this.address, to, amount, symbol, txId);

      return {
        txId,
        status: 'broadcast',
      };
    } catch (error) {
      this.logger.error('Failed to send token', { error: error.message });
      throw error;
    }
  }

  /**
   * Approve token spending
   */
  async approve(tokenAddress, spender, amount = 'max') {
    if (!this.address) {
      throw new Error('Wallet not initialized');
    }

    this.logger.info('Approving token spending', {
      owner: this.address,
      spender,
      token: tokenAddress,
      amount,
    });

    try {
      const contract = await this.tronWeb.contract().at(tokenAddress);
      const decimals = await contract.decimals().call();

      let value;
      if (amount === 'max') {
        // Max uint256
        value = this.tronWeb.toBigNumber(2).pow(256).minus(1);
      } else {
        value = this.tronWeb.toBigNumber(amount).multiply(this.tronWeb.toBigNumber(10).pow(decimals));
      }

      const transaction = await contract.approve(spender, value).send({
        from: this.address,
      });

      this.logger.info('Token approved', { txHash: transaction });

      return {
        txHash: transaction,
        status: 'success',
      };
    } catch (error) {
      this.logger.error('Failed to approve token', { error: error.message });
      throw error;
    }
  }

  /**
   * Get transaction
   */
  async getTransaction(txId) {
    try {
      const tx = await this.tronWeb.trx.getTransaction(txId);

      if (!tx) {
        throw new Error('Transaction not found');
      }

      return {
        txID: tx.txID,
        blockNumber: tx.blockNumber,
        ret: tx.ret?.[0],
        contractData: tx.contractData,
        timestamp: tx.timestamp,
      };
    } catch (error) {
      this.logger.error('Failed to get transaction', { error: error.message });
      throw error;
    }
  }

  /**
   * Get account info
   */
  async getAccountInfo() {
    try {
      const account = await this.tronWeb.trx.getAccount(this.address);

      return {
        address: this.address,
        balance: this.tronWeb.fromSun(account.balance || 0).toString(),
        bandwidth: account.bandwidth?.freeNetLimit || 0,
        energy: account.energy?.energyLimit || 0,
      };
    } catch (error) {
      this.logger.error('Failed to get account info', { error: error.message });
      throw error;
    }
  }

  /**
   * Validate address
   */
  static validateAddress(address) {
    return TronWeb.isAddress(address);
  }

  /**
   * Convert TRX to SUN
   */
  static trxToSun(trx) {
    return Math.floor(parseFloat(trx) * 1000000);
  }

  /**
   * Convert SUN to TRX
   */
  static sunToTrx(sun) {
    return (parseInt(sun) / 1000000).toFixed(6);
  }
}

export default TronChain;
export { NETWORKS, TOKENS, TRC20_ABI };
