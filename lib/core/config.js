/**
 * Agent Crypto Wallet - Configuration Module
 * Manages wallet configuration, environment variables, and node settings
 */

import os from 'os';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * Default configuration values
 */
const DEFAULTS = {
  // Wallet settings
  wallet: {
    defaultNetwork: 'base',
    mpcProvider: 'cdp',
    hdPath: "m/44'/0'/0'/0", // Default BIP44 path for BTC
    hdPathEVM: "m/44'/60'/0'/0", // BIP44 for EVM chains
    hdPathTRON: "m/44'/195'/0'/0", // BIP44 for TRON
  },

  // Blockchain node URLs
  nodes: {
    bitcoin: 'https://blockstream.info/api',
    ethereum: process.env.ETHEREUM_NODE || 'https://eth-mainnet.alchemyapi.io/v2/YOUR_KEY',
    base: process.env.BASE_NODE || 'https://mainnet.base.org',
    tron: process.env.TRON_NODE || 'https://api.trongrid.io',
  },

  // Supported assets with their properties
  assets: {
    BTC: {
      name: 'Bitcoin',
      network: 'bitcoin',
      decimals: 8,
      symbol: 'BTC',
    },
    USDT_ERC20: {
      name: 'Tether USD',
      network: 'ethereum',
      decimals: 6,
      symbol: 'USDT',
      address: '0xdAC17F958D2ee523a2206206994597C13D831ec7',
    },
    USDT_TRC20: {
      name: 'Tether USD',
      network: 'tron',
      decimals: 6,
      symbol: 'USDT',
      address: 'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t',
    },
    USDC_Base: {
      name: 'USD Coin',
      network: 'base',
      decimals: 6,
      symbol: 'USDC',
      address: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913',
    },
  },

  // Exchange settings
  exchanges: {
    binance: {
      name: 'Binance',
      enabled: !!process.env.BINANCE_API_KEY,
      apiKey: process.env.BINANCE_API_KEY,
      apiSecret: process.env.BINANCE_API_SECRET,
      testnet: process.env.BINANCE_TESTNET === 'true',
    },
    coinbase: {
      name: 'Coinbase',
      enabled: !!process.env.COINBASE_API_KEY,
      apiKey: process.env.COINBASE_API_KEY,
      apiSecret: process.env.COINBASE_API_SECRET,
    },
  },

  // MPC settings
  mpc: {
    cdp: {
      apiKey: process.env.COINBASE_CDP_API_KEY,
      apiSecret: process.env.COINBASE_CDP_API_SECRET,
      endpoint: 'https://api.cdp.coinbase.com',
    },
  },

  // x402 protocol settings
  x402: {
    enabled: true,
    defaultAsset: 'USDC-Base',
    timeout: 30000, // 30 seconds
    maxRetries: 3,
  },

  // Security settings
  security: {
    encryptionAlgorithm: 'aes-256-gcm',
    keyLength: 32,
    ivLength: 16,
    saltLength: 64,
    iterations: 100000,
  },

  // Trading settings
  trading: {
    defaultExchange: 'binance',
    maxSlippage: 0.01, // 1%
    defaultOrderType: 'market',
    confirmOnLargeOrders: true, // Confirm orders above this value
    largeOrderThreshold: 1000, // USD
  },

  // Logging
  logging: {
    level: process.env.LOG_LEVEL || 'info',
    file: path.join(getOpenClawDir(), 'logs', 'wallet.log'),
    console: true,
  },
};

/**
 * Get OpenClaw directory
 */
function getOpenClawDir() {
  return path.join(os.homedir(), '.openclaw');
}

/**
 * Get credentials directory
 */
function getCredentialsDir() {
  return path.join(getOpenClawDir(), 'credentials');
}

/**
 * Get workspace directory
 */
function getWorkspaceDir() {
  return path.join(getOpenClawDir(), 'workspace');
}

/**
 * Get wallet data directory
 */
function getWalletDir() {
  return path.join(getWorkspaceDir(), 'wallet');
}

/**
 * Load user configuration from OpenClaw config
 */
function loadUserConfig() {
  const configFile = path.join(getOpenClawDir(), 'openclaw.json');

  if (!fs.existsSync(configFile)) {
    return {};
  }

  try {
    const config = JSON.parse(fs.readFileSync(configFile, 'utf8'));

    // Extract wallet-specific configuration
    return {
      mpcProvider: config.skills?.entries?.['agent-crypto-wallet']?.mpcProvider,
      apiKey: config.skills?.entries?.['agent-crypto-wallet']?.apiKey,
      ...config.skills?.entries?.['agent-crypto-wallet'],
    };
  } catch (error) {
    console.warn(`Failed to load user config: ${error.message}`);
    return {};
  }
}

/**
 * Validate required environment variables
 */
function validateConfig() {
  const errors = [];
  const warnings = [];

  // Check MPC configuration if enabled
  if (DEFAULTS.wallet.mpcProvider === 'cdp') {
    if (!DEFAULTS.mpc.cdp.apiKey) {
      warnings.push('COINBASE_CDP_API_KEY not set - MPC wallet features limited');
    }
  }

  // Check exchange APIs
  if (DEFAULTS.exchanges.binance.enabled && !DEFAULTS.exchanges.binance.apiSecret) {
    warnings.push('BINANCE_API_SECRET not set - Binance trading will be limited');
  }

  if (DEFAULTS.exchanges.coinbase.enabled && !DEFAULTS.exchanges.coinbase.apiSecret) {
    warnings.push('COINBASE_API_SECRET not set - Coinbase trading will be limited');
  }

  return { errors, warnings };
}

/**
 * Get configuration value by path
 */
function get(path, defaultValue = null) {
  const keys = path.split('.');
  let value = { ...DEFAULTS, ...loadUserConfig() };

  for (const key of keys) {
    if (value && typeof value === 'object' && key in value) {
      value = value[key];
    } else {
      return defaultValue;
    }
  }

  return value;
}

/**
 * Set configuration value (in memory only)
 */
function set(path, value) {
  const keys = path.split('.');
  const lastKey = keys.pop();
  let target = DEFAULTS;

  for (const key of keys) {
    if (!(key in target)) {
      target[key] = {};
    }
    target = target[key];
  }

  target[lastKey] = value;
}

/**
 * Get all configuration
 */
function getAll() {
  return {
    ...DEFAULTS,
    ...loadUserConfig(),
  };
}

/**
 * Ensure required directories exist
 */
function ensureDirectories() {
  const dirs = [
    getCredentialsDir(),
    getWorkspaceDir(),
    getWalletDir(),
    path.join(getOpenClawDir(), 'logs'),
  ];

  for (const dir of dirs) {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }
}

/**
 * Initialize configuration
 */
function initialize() {
  ensureDirectories();
  const validation = validateConfig();

  if (validation.errors.length > 0) {
    console.error('Configuration errors:');
    validation.errors.forEach(error => console.error(`  - ${error}`));
  }

  if (validation.warnings.length > 0) {
    console.warn('Configuration warnings:');
    validation.warnings.forEach(warning => console.warn(`  - ${warning}`));
  }

  return {
    config: getAll(),
    validation,
  };
}

export default {
  get,
  set,
  getAll,
  getOpenClawDir,
  getCredentialsDir,
  getWorkspaceDir,
  getWalletDir,
  validateConfig,
  initialize,
  DEFAULTS,
};
