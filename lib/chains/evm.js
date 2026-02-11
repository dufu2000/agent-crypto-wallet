/**
 * Agent Crypto Wallet - EVM Chain Implementation
 * Handles Ethereum, Base, and ERC20 token operations using ethers.js
 */

import { ethers, formatUnits, parseUnits } from 'ethers';
import * as bip39 from 'bip39';
import { HDNodeWallet, Mnemonic } from 'ethers';
import Logger from '../core/logger.js';
import config from '../core/config.js';
import security from '../core/security.js';

/**
 * EVM network configurations
 */
const NETWORKS = {
  ethereum: {
    name: 'ethereum',
    chainId: 1,
    rpcUrl: 'https://eth.llamarpc.com',
    nativeCurrency: {
      name: 'Ether',
      symbol: 'ETH',
      decimals: 18,
    },
  },
  base: {
    name: 'base',
    chainId: 8453,
    rpcUrl: 'https://mainnet.base.org',
    nativeCurrency: {
      name: 'Ether',
      symbol: 'ETH',
      decimals: 18,
    },
  },
  sepolia: {
    name: 'sepolia',
    chainId: 11155111,
    rpcUrl: 'https://rpc.sepolia.org',
    nativeCurrency: {
      name: 'Ether',
      symbol: 'ETH',
      decimals: 18,
    },
  },
  'base-sepolia': {
    name: 'base-sepolia',
    chainId: 84532,
    rpcUrl: 'https://sepolia.base.org',
    nativeCurrency: {
      name: 'Ether',
      symbol: 'ETH',
      decimals: 18,
    },
  },
};

/**
 * Common ERC20 token addresses
 */
const TOKENS = {
  ethereum: {
    USDT: '0xdAC17F958D2ee523a2206206994597C13D831ec7',
    USDC: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48',
    DAI: '0x6B175474E89094C44Da98b954EedeAC495271d0F',
  },
  base: {
    USDC: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913',
    USDbC: '0xd9aAEc86B65d86f6A7B5B1b0c42FFA53177158F2',
    DAI: '0x50c5725949A6F0c72E6C4a641F24049A917DB0Cb',
  },
};

/**
 * ERC20 ABI (minimal)
 */
const ERC20_ABI = [
  'function name() view returns (string)',
  'function symbol() view returns (string)',
  'function decimals() view returns (uint8)',
  'function totalSupply() view returns (uint256)',
  'function balanceOf(address) view returns (uint256)',
  'function transfer(address to, uint256 amount) returns (bool)',
  'function allowance(address owner, address spender) view returns (uint256)',
  'function approve(address spender, uint256 amount) returns (bool)',
  'function transferFrom(address from, address to, uint256 amount) returns (bool)',
  'event Transfer(address indexed from, address indexed to, uint256 value)',
];

/**
 * EVM Chain Class
 */
class EVMChain {
  constructor(options = {}) {
    this.network = options.network || 'ethereum';
    this.networkConfig = NETWORKS[this.network];
    this.logger = new Logger({ module: `evm:${this.network}` });

    // RPC provider
    const rpcUrl = options.rpcUrl || this.networkConfig.rpcUrl || config.get(`nodes.${this.network}`);
    this.provider = new ethers.JsonRpcProvider(rpcUrl);

    // Account data
    this.seedPhrase = null;
    this.wallet = null;
    this.address = null;

    // Tokens
    this.tokens = TOKENS[this.network] || {};
  }

  /**
   * Initialize EVM wallet from seed phrase
   */
  async initialize(seedPhrase, options = {}) {
    if (!bip39.validateMnemonic(seedPhrase)) {
      throw new Error('Invalid seed phrase');
    }

    this.seedPhrase = seedPhrase;
    const hdPath = options.hdPath || config.get('wallet.hdPathEVM');

    // Create wallet from mnemonic
    this.wallet = HDNodeWallet.fromPhrase(seedPhrase, '', hdPath);

    // Connect wallet to provider
    this.wallet = this.wallet.connect(this.provider);
    this.address = this.wallet.address;

    this.logger.info('EVM wallet initialized', {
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
    const entropy = ethers.randomBytes(16);
    const seedPhrase = Mnemonic.fromEntropy(entropy).phrase;
    return this.initialize(seedPhrase);
  }

  /**
   * Get address
   */
  getAddress() {
    return this.address;
  }

  /**
   * Get native token balance (ETH)
   */
  async getBalance() {
    if (!this.wallet) {
      throw new Error('Wallet not initialized');
    }

    try {
      const balance = await this.provider.getBalance(this.address);
      const formatted = formatUnits(balance, 18);

      this.logger.debug('Balance fetched', {
        address: this.address,
        balance: formatted,
      });

      return {
        balance: formatted,
        wei: balance.toString(),
        decimals: 18,
      };
    } catch (error) {
      this.logger.error('Failed to get balance', { error: error.message });
      throw error;
    }
  }

  /**
   * Get ERC20 token balance
   */
  async getTokenBalance(tokenAddress) {
    if (!this.wallet) {
      throw new Error('Wallet not initialized');
    }

    try {
      const tokenContract = new ethers.Contract(tokenAddress, ERC20_ABI, this.provider);
      const balance = await tokenContract.balanceOf(this.address);
      const decimals = await tokenContract.decimals();
      const symbol = await tokenContract.symbol();

      const formatted = formatUnits(balance, decimals);

      this.logger.debug('Token balance fetched', {
        address: this.address,
        token: symbol,
        balance: formatted,
      });

      return {
        balance: formatted,
        raw: balance.toString(),
        decimals,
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
   * Estimate gas for transaction
   */
  async estimateGas(to, value, data = '0x') {
    try {
      const gasEstimate = await this.provider.estimateGas({
        from: this.address,
        to,
        value,
        data,
      });

      const feeData = await this.provider.getFeeData();

      return {
        gasLimit: gasEstimate.toString(),
        gasPrice: feeData.gasPrice?.toString() || '0',
        maxFeePerGas: feeData.maxFeePerGas?.toString() || '0',
        maxPriorityFeePerGas: feeData.maxPriorityFeePerGas?.toString() || '0',
      };
    } catch (error) {
      this.logger.error('Failed to estimate gas', { error: error.message });
      throw error;
    }
  }

  /**
   * Send native token (ETH)
   */
  async send(to, amount, options = {}) {
    if (!this.wallet) {
      throw new Error('Wallet not initialized');
    }

    this.logger.info('Sending native token', {
      from: this.address,
      to,
      amount,
    });

    try {
      const value = parseUnits(amount.toString(), 18);

      // Get nonce
      const nonce = await this.provider.getTransactionCount(this.address, 'pending');

      // Estimate gas
      const gasEstimate = await this.estimateGas(to, value);

      // Build transaction
      const tx = {
        to,
        value,
        nonce,
        gasLimit: gasEstimate.gasLimit,
        ...options,
      };

      // Add EIP-1559 fields if supported
      const feeData = await this.provider.getFeeData();
      if (feeData.maxFeePerGas && feeData.maxPriorityFeePerGas) {
        tx.maxFeePerGas = feeData.maxFeePerGas;
        tx.maxPriorityFeePerGas = feeData.maxPriorityFeePerGas;
      } else if (feeData.gasPrice) {
        tx.gasPrice = feeData.gasPrice;
      }

      // Send transaction
      const sentTx = await this.wallet.sendTransaction(tx);
      const txHash = sentTx.hash;

      this.logger.info('Transaction sent', { txHash });

      // Wait for confirmation
      const receipt = await sentTx.wait();

      this.logger.payment(this.address, to, amount, this.networkConfig.nativeCurrency.symbol, txHash);

      return {
        txHash,
        blockNumber: receipt.blockNumber,
        gasUsed: receipt.gasUsed.toString(),
        status: receipt.status === 1 ? 'success' : 'failed',
      };
    } catch (error) {
      this.logger.error('Failed to send transaction', { error: error.message });
      throw error;
    }
  }

  /**
   * Send ERC20 token
   */
  async sendToken(tokenAddress, to, amount, options = {}) {
    if (!this.wallet) {
      throw new Error('Wallet not initialized');
    }

    this.logger.info('Sending ERC20 token', {
      from: this.address,
      to,
      token: tokenAddress,
      amount,
    });

    try {
      const tokenContract = new ethers.Contract(tokenAddress, ERC20_ABI, this.wallet);
      const decimals = await tokenContract.decimals();
      const symbol = await tokenContract.symbol();

      const value = parseUnits(amount.toString(), decimals);

      // Estimate gas
      const gasEstimate = await tokenContract.transfer.estimateGas(to, value);

      // Send transaction
      const tx = await tokenContract.transfer(to, value, {
        gasLimit: gasEstimate * 120n / 100n, // Add 20% buffer
        ...options,
      });

      this.logger.info('Token transaction sent', { txHash: tx.hash });

      // Wait for confirmation
      const receipt = await tx.wait();

      this.logger.payment(this.address, to, amount, symbol, tx.hash);

      return {
        txHash: tx.hash,
        blockNumber: receipt.blockNumber,
        gasUsed: receipt.gasUsed.toString(),
        status: receipt.status === 1 ? 'success' : 'failed',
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
    if (!this.wallet) {
      throw new Error('Wallet not initialized');
    }

    this.logger.info('Approving token spending', {
      owner: this.address,
      spender,
      token: tokenAddress,
      amount,
    });

    try {
      const tokenContract = new ethers.Contract(tokenAddress, ERC20_ABI, this.wallet);
      const decimals = await tokenContract.decimals();

      let value;
      if (amount === 'max') {
        value = ethers.MaxUint256;
      } else {
        value = parseUnits(amount.toString(), decimals);
      }

      const tx = await tokenContract.approve(spender, value);
      const receipt = await tx.wait();

      this.logger.info('Token approved', { txHash: tx.hash });

      return {
        txHash: tx.hash,
        blockNumber: receipt.blockNumber,
        status: receipt.status === 1 ? 'success' : 'failed',
      };
    } catch (error) {
      this.logger.error('Failed to approve token', { error: error.message });
      throw error;
    }
  }

  /**
   * Get transaction
   */
  async getTransaction(txHash) {
    try {
      const tx = await this.provider.getTransaction(txHash);
      const receipt = await this.provider.getTransactionReceipt(txHash);

      return {
        hash: tx.hash,
        from: tx.from,
        to: tx.to,
        value: formatUnits(tx.value, 18),
        gasUsed: receipt?.gasUsed.toString(),
        status: receipt?.status === 1 ? 'success' : 'failed',
        blockNumber: tx.blockNumber,
      };
    } catch (error) {
      this.logger.error('Failed to get transaction', { error: error.message });
      throw error;
    }
  }

  /**
   * Get block number
   */
  async getBlockNumber() {
    return await this.provider.getBlockNumber();
  }

  /**
   * Validate address
   */
  static validateAddress(address) {
    return ethers.isAddress(address);
  }

  /**
   * Get token info
   */
  async getTokenInfo(tokenAddress) {
    const tokenContract = new ethers.Contract(tokenAddress, ERC20_ABI, this.provider);

    const [name, symbol, decimals, totalSupply] = await Promise.all([
      tokenContract.name(),
      tokenContract.symbol(),
      tokenContract.decimals(),
      tokenContract.totalSupply(),
    ]);

    return {
      name,
      symbol,
      decimals: Number(decimals),
      totalSupply: formatUnits(totalSupply, Number(decimals)),
      address: tokenAddress,
    };
  }
}

export default EVMChain;
export { NETWORKS, TOKENS, ERC20_ABI };
