/**
 * Agent Crypto Wallet - Main Wallet Class
 * Core wallet abstraction layer for managing cryptocurrency assets
 */

import * as bip39 from 'bip39';
import { BIP32Factory } from 'bip32';
import * as ecc from 'tiny-secp256k1';
import Logger from './logger.js';
import config from './config.js';
import security from './security.js';

// Initialize BIP32 factory
const BIP32 = BIP32Factory(ecc);

/**
 * Supported chains
 */
const CHAINS = {
  BITCOIN: 'bitcoin',
  ETHEREUM: 'ethereum',
  BASE: 'base',
  TRON: 'tron',
};

/**
 * Main Wallet Class
 */
class AgentWallet {
  constructor(options = {}) {
    this.agentId = options.agentId || 'default-agent';
    this.logger = new Logger({ module: `wallet:${this.agentId}` });
    this.config = config.getAll();

    // MPC configuration
    this.mpcEnabled = options.mpc?.enabled !== false;
    this.mpcProvider = options.mpc?.provider || this.config.wallet.mpcProvider;

    // Wallet state
    this.initialized = false;
    this.locked = true;
    this.accounts = {};
    this.balances = {};

    // Encryption password
    this.password = null;

    // MPC wallet instance
    this.mpcWallet = null;
  }

  /**
   * Initialize wallet
   */
  async initialize(options = {}) {
    this.logger.info('Initializing wallet', { agentId: this.agentId });

    try {
      // Check for existing credentials
      const existing = security.loadCredentials(this.agentId, options.password);

      if (existing && !options.forceNew) {
        this.logger.info('Loading existing wallet');
        await this.loadWallet(options.password);
      } else if (options.seedPhrase || options.generateSeed) {
        this.logger.info('Creating new wallet from seed');
        await this.createWallet(options.seedPhrase, options.password);
      } else if (options.forceNew) {
        this.logger.info('Generating new wallet');
        await this.createWallet(null, options.password);
      } else {
        throw new Error('No existing wallet found. Provide seedPhrase or set generateSeed=true');
      }

      this.initialized = true;
      this.locked = false;

      this.logger.walletEvent('initialized', {
        agentId: this.agentId,
        mpcEnabled: this.mpcEnabled,
      });

      return this;
    } catch (error) {
      this.logger.error('Failed to initialize wallet', { error: error.message });
      throw error;
    }
  }

  /**
   * Create new wallet
   */
  async createWallet(seedPhrase = null, password = null) {
    if (!password) {
      throw new Error('Password is required to encrypt wallet');
    }

    this.password = password;

    // Generate or use provided seed phrase
    const mnemonic = seedPhrase || bip39.generateMnemonic();
    const root = BIP32.fromSeed(bip39.mnemonicToSeedSync(mnemonic));

    // Derive keys for each chain
    this.accounts = {
      seedPhrase: mnemonic,
      bitcoin: this.deriveBitcoinKey(root),
      ethereum: this.deriveEVMKey(root),
      base: this.deriveEVMKey(root, true),
      tron: this.deriveTronKey(root),
    };

    // Save encrypted credentials
    await this.saveCredentials();

    this.logger.info('Wallet created successfully', {
      bitcoin: this.accounts.bitcoin.address,
      ethereum: this.accounts.ethereum.address,
      base: this.accounts.base.address,
      tron: this.accounts.tron.address,
    });
  }

  /**
   * Load existing wallet
   */
  async loadWallet(password) {
    this.password = password;

    const credentials = security.loadCredentials(this.agentId, password);

    if (!credentials) {
      throw new Error('Failed to load credentials. Invalid password or wallet not found.');
    }

    this.accounts = credentials.accounts;
    this.balances = credentials.balances || {};

    this.logger.info('Wallet loaded successfully');
  }

  /**
   * Save encrypted credentials
   */
  async saveCredentials() {
    const credentials = {
      agentId: this.agentId,
      accounts: {
        seedPhrase: this.accounts.seedPhrase,
        bitcoin: {
          address: this.accounts.bitcoin?.address,
          publicKey: this.accounts.bitcoin?.publicKey,
        },
        ethereum: {
          address: this.accounts.ethereum?.address,
          publicKey: this.accounts.ethereum?.publicKey,
        },
        base: {
          address: this.accounts.base?.address,
          publicKey: this.accounts.base?.publicKey,
        },
        tron: {
          address: this.accounts.tron?.address,
          publicKey: this.accounts.tron?.publicKey,
        },
      },
      balances: this.balances,
      createdAt: new Date().toISOString(),
    };

    security.saveCredentials(this.agentId, credentials, this.password);
  }

  /**
   * Derive Bitcoin key
   */
  deriveBitcoinKey(root) {
    const path = this.config.wallet.hdPath;
    const child = root.derivePath(path);

    // For BTC, we'd use bitcoinjs-lib to generate address
    // This is a placeholder
    return {
      address: 'bc1q' + child.publicKey.toString('hex').slice(0, 38), // Placeholder
      publicKey: child.publicKey.toString('hex'),
      privateKey: child.toWIF(),
      path,
    };
  }

  /**
   * Derive EVM key (Ethereum/Base)
   */
  deriveEVMKey(root, isBase = false) {
    const path = isBase
      ? "m/44'/60'/0'/0/1" // Base uses same derivation as ETH
      : this.config.wallet.hdPathEVM;

    const child = root.derivePath(path);

    // For EVM, we'd use ethers to generate address
    // This is a placeholder
    const addressHash = security.hash(child.publicKey.toString('hex'));
    const address = '0x' + addressHash.slice(26, 66);

    return {
      address: address.toLowerCase(),
      publicKey: child.publicKey.toString('hex'),
      privateKey: '0x' + child.privateKey?.toString('hex') || '',
      path,
    };
  }

  /**
   * Derive TRON key
   */
  deriveTronKey(root) {
    const path = this.config.wallet.hdPathTRON;
    const child = root.derivePath(path);

    // TRON address derivation
    // This is a placeholder
    const addressHash = security.hash(child.publicKey.toString('hex'));
    const address = 'T' + addressHash.slice(2, 34);

    return {
      address,
      publicKey: child.publicKey.toString('hex'),
      privateKey: child.privateKey?.toString('hex') || '',
      path,
    };
  }

  /**
   * Get address for a chain
   */
  getAddress(chain = 'ethereum') {
    if (!this.initialized) {
      throw new Error('Wallet not initialized. Call initialize() first.');
    }

    if (chain === 'base') {
      return this.accounts.base?.address;
    }

    return this.accounts[chain]?.address;
  }

  /**
   * Get all addresses
   */
  getAllAddresses() {
    if (!this.initialized) {
      throw new Error('Wallet not initialized. Call initialize() first.');
    }

    return {
      bitcoin: this.accounts.bitcoin?.address,
      ethereum: this.accounts.ethereum?.address,
      base: this.accounts.base?.address,
      tron: this.accounts.tron?.address,
    };
  }

  /**
   * Get balance for an asset
   */
  async getBalance(asset) {
    if (!this.initialized) {
      throw new Error('Wallet not initialized. Call initialize() first.');
    }

    // This would call the chain-specific implementation
    // For now, return cached balance or 0
    return this.balances[asset] || '0';
  }

  /**
   * Get all balances
   */
  async getAllBalances() {
    if (!this.initialized) {
      throw new Error('Wallet not initialized. Call initialize() first.');
    }

    // This would fetch balances from all chains
    return this.balances;
  }

  /**
   * Send payment
   */
  async sendPayment(params) {
    if (!this.initialized) {
      throw new Error('Wallet not initialized. Call initialize() first.');
    }

    const {
      to,
      amount,
      asset = 'USDC-Base',
      protocol = 'x402',
    } = params;

    this.logger.info('Sending payment', { to, amount, asset, protocol });

    // Route to appropriate payment handler
    if (protocol === 'x402') {
      return this.sendX402Payment(to, amount, asset);
    } else if (protocol === 'native') {
      return this.sendNativePayment(to, amount, asset);
    }

    throw new Error(`Unsupported protocol: ${protocol}`);
  }

  /**
   * Send payment via x402 protocol
   */
  async sendX402Payment(to, amount, asset) {
    // This would use the x402 integration
    this.logger.info('Sending x402 payment', { to, amount, asset });

    // Placeholder for x402 implementation
    return {
      protocol: 'x402',
      txHash: '0x' + '0'.repeat(64),
      status: 'pending',
    };
  }

  /**
   * Send native payment
   */
  async sendNativePayment(to, amount, asset) {
    // Determine chain from asset
    const chain = this.getChainForAsset(asset);

    // Route to chain-specific implementation
    switch (chain) {
      case 'ethereum':
        return this.sendEVMPayment(to, amount, asset, 'ethereum');
      case 'base':
        return this.sendEVMPayment(to, amount, asset, 'base');
      case 'tron':
        return this.sendTRONPayment(to, amount, asset);
      case 'bitcoin':
        return this.sendBitcoinPayment(to, amount);
      default:
        throw new Error(`Unsupported asset: ${asset}`);
    }
  }

  /**
   * Get chain for asset
   */
  getChainForAsset(asset) {
    const assetMap = {
      'BTC': 'bitcoin',
      'USDT-ERC20': 'ethereum',
      'USDT-TRC20': 'tron',
      'USDC-Base': 'base',
    };

    return assetMap[asset] || 'ethereum';
  }

  /**
   * Send EVM payment
   */
  async sendEVMPayment(to, amount, asset, chain) {
    // Placeholder for EVM payment
    this.logger.info('Sending EVM payment', { to, amount, asset, chain });

    return {
      chain,
      asset,
      txHash: '0x' + '0'.repeat(64),
      status: 'pending',
    };
  }

  /**
   * Send TRON payment
   */
  async sendTRONPayment(to, amount, asset) {
    // Placeholder for TRON payment
    this.logger.info('Sending TRON payment', { to, amount, asset });

    return {
      chain: 'tron',
      asset,
      txHash: '0x' + '0'.repeat(64),
      status: 'pending',
    };
  }

  /**
   * Send Bitcoin payment
   */
  async sendBitcoinPayment(to, amount) {
    // Placeholder for Bitcoin payment
    this.logger.info('Sending Bitcoin payment', { to, amount });

    return {
      chain: 'bitcoin',
      asset: 'BTC',
      txHash: '0x' + '0'.repeat(64),
      status: 'pending',
    };
  }

  /**
   * Create trade order
   */
  async createOrder(params) {
    if (!this.initialized) {
      throw new Error('Wallet not initialized. Call initialize() first.');
    }

    const {
      exchange = 'binance',
      symbol,
      side,
      amount,
      price,
    } = params;

    this.logger.info('Creating order', { exchange, symbol, side, amount, price });

    // This would route to the exchange module
    return {
      exchange,
      orderId: 'placeholder_order_id',
      status: 'pending',
    };
  }

  /**
   * Lock wallet
   */
  lock() {
    this.locked = true;
    this.password = null;
    this.logger.securityEvent('wallet_locked');
  }

  /**
   * Unlock wallet
   */
  unlock(password) {
    if (!security.loadCredentials(this.agentId, password)) {
      throw new Error('Invalid password');
    }

    this.password = password;
    this.locked = false;
    this.logger.securityEvent('wallet_unlocked');
  }

  /**
   * Export seed phrase (use with caution)
   */
  exportSeedPhrase() {
    if (this.locked) {
      throw new Error('Wallet is locked');
    }

    return this.accounts.seedPhrase;
  }

  /**
   * Get wallet info
   */
  getInfo() {
    return {
      agentId: this.agentId,
      initialized: this.initialized,
      locked: this.locked,
      mpcEnabled: this.mpcEnabled,
      addresses: this.getAllAddresses(),
    };
  }
}

/**
 * Factory function to create wallet
 */
async function createWallet(options = {}) {
  const wallet = new AgentWallet(options);
  await wallet.initialize(options);
  return wallet;
}

export default AgentWallet;
export { createWallet, CHAINS };
