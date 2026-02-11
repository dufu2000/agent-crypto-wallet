/**
 * Agent Crypto Wallet - Bitcoin Chain Implementation
 * Handles Bitcoin (BTC) operations using bitcoinjs-lib
 */

import * as bitcoin from 'bitcoinjs-lib';
import * as bip39 from 'bip39';
import { BIP32Factory } from 'bip32';
import * as ecc from 'tiny-secp256k1';
import Logger from '../core/logger.js';
import config from '../core/config.js';
import security from '../core/security.js';

// Initialize BIP32 factory
const BIP32 = BIP32Factory(ecc);

/**
 * Bitcoin network configurations
 */
const NETWORKS = {
  mainnet: bitcoin.networks.bitcoin,
  testnet: bitcoin.networks.testnet,
  regtest: bitcoin.networks.regtest,
};

/**
 * Default fee rates (satoshis per byte)
 */
const FEE_RATES = {
  slow: 1,
  medium: 5,
  fast: 10,
  fastest: 20,
};

/**
 * Bitcoin Chain Class
 */
class BitcoinChain {
  constructor(options = {}) {
    this.network = options.network || 'mainnet';
    this.networkData = NETWORKS[this.network];
    this.logger = new Logger({ module: `bitcoin:${this.network}` });
    this.nodeUrl = options.nodeUrl || config.get('nodes.bitcoin');
    this.hdPath = options.hdPath || config.get('wallet.hdPath');

    // Account data
    this.seedPhrase = null;
    this.rootKey = null;
    this.address = null;
    this.privateKey = null;
  }

  /**
   * Initialize Bitcoin wallet from seed phrase
   */
  async initialize(seedPhrase, options = {}) {
    if (!bip39.validateMnemonic(seedPhrase)) {
      throw new Error('Invalid seed phrase');
    }

    this.seedPhrase = seedPhrase;
    const seed = bip39.mnemonicToSeedSync(seedPhrase);
    this.rootKey = BIP32.fromSeed(seed, this.networkData);

    // Derive account key
    const path = options.hdPath || this.hdPath;
    const accountKey = this.rootKey.derivePath(path);

    // Generate address (native SegWit)
    const { address } = bitcoin.payments.p2wpkh({
      pubkey: accountKey.publicKey,
      network: this.networkData,
    });

    this.address = address;
    this.privateKey = accountKey.toWIF();

    this.logger.info('Bitcoin wallet initialized', {
      address: this.address,
      network: this.network,
    });

    return {
      address: this.address,
      network: this.network,
      hdPath: path,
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
   * Get balance from blockchain
   */
  async getBalance() {
    try {
      // Use blockstream API (default node URL)
      const url = `${this.nodeUrl}/address/${this.address}`;

      const response = await fetch(url);
      if (!response.ok) {
        throw new Error(`Failed to fetch balance: ${response.statusText}`);
      }

      const data = await response.json();

      const chainStats = data.chain_stats || {};
      const mempoolStats = data.mempool_stats || {};

      const funded = chainStats.funded_txo_sum + mempoolStats.funded_txo_sum;
      const spent = chainStats.spent_txo_sum + mempoolStats.spent_txo_sum;
      const balance = funded - spent;

      this.logger.debug('Balance fetched', {
        address: this.address,
        balance: balance / 100000000, // Convert to BTC
      });

      return {
        balance: (balance / 100000000).toString(), // Convert satoshis to BTC
        confirmed: (chainStats.funded_txo_sum - chainStats.spent_txo_sum) / 100000000,
        unconfirmed: (mempoolStats.funded_txo_sum - mempoolStats.spent_txo_sum) / 100000000,
        satoshis: balance.toString(),
      };
    } catch (error) {
      this.logger.error('Failed to get balance', { error: error.message });
      throw error;
    }
  }

  /**
   * Get UTXOs for address
   */
  async getUtxos() {
    try {
      const url = `${this.nodeUrl}/address/${this.address}/utxo`;

      const response = await fetch(url);
      if (!response.ok) {
        throw new Error(`Failed to fetch UTXOs: ${response.statusText}`);
      }

      const utxos = await response.json();

      return utxos.map(utxo => ({
        txid: utxo.txid,
        vout: utxo.vout,
        value: utxo.value,
        status: utxo.status,
      }));
    } catch (error) {
      this.logger.error('Failed to get UTXOs', { error: error.message });
      throw error;
    }
  }

  /**
   * Estimate transaction fee
   */
  async estimateFee(outputs, feeRate = FEE_RATES.medium) {
    const utxos = await this.getUtxos();

    if (utxos.length === 0) {
      throw new Error('No UTXOs available');
    }

    // Create a dummy transaction to estimate size
    const psbt = new bitcoin.Psbt({ network: this.networkData });

    // Add inputs (we'll add actual inputs for real transaction)
    let inputCount = 0;
    let inputValue = 0;

    for (const utxo of utxos) {
      psbt.addInput({
        hash: utxo.txid,
        index: utxo.vout,
        witnessUtxo: {
          script: Buffer.from(
            bitcoin.payments.p2wpkh({
              pubkey: Buffer.from(this.getPublicKey(), 'hex'),
              network: this.networkData,
            }).output
          ),
          value: utxo.value,
        },
      });

      inputValue += utxo.value;
      inputCount++;

      if (inputValue > this.calculateOutputTotal(outputs) + 10000) {
        break; // We have enough
      }
    }

    // Add outputs
    for (const output of outputs) {
      psbt.addOutput({
        address: output.address,
        value: output.amount,
      });
    }

    // Estimate size (SegWit transaction)
    // Base size ~ 10.5 bytes + input_count * 68 + output_count * 31
    const estimatedSize = Math.ceil(10.5 + inputCount * 68 + outputs.length * 31);
    const fee = estimatedSize * feeRate;

    return {
      satoshis: fee,
      btc: fee / 100000000,
      estimatedSize,
      feeRate,
    };
  }

  /**
   * Calculate total output value
   */
  calculateOutputTotal(outputs) {
    return outputs.reduce((sum, output) => sum + output.amount, 0);
  }

  /**
   * Create transaction
   */
  async createTransaction(outputs, options = {}) {
    const utxos = await this.getUtxos();

    if (utxos.length === 0) {
      throw new Error('No UTXOs available');
    }

    const feeRate = options.feeRate || FEE_RATES.medium;
    const feeEstimate = await this.estimateFee(outputs, feeRate);

    const psbt = new bitcoin.Psbt({ network: this.networkData });

    let inputValue = 0;

    // Add inputs
    for (const utxo of utxos) {
      psbt.addInput({
        hash: utxo.txid,
        index: utxo.vout,
        witnessUtxo: {
          script: Buffer.from(
            bitcoin.payments.p2wpkh({
              pubkey: Buffer.from(this.getPublicKey(), 'hex'),
              network: this.networkData,
            }).output
          ),
          value: utxo.value,
        },
      });

      inputValue += utxo.value;

      // Check if we have enough
      const outputTotal = this.calculateOutputTotal(outputs);
      if (inputValue >= outputTotal + feeEstimate.satoshis) {
        break;
      }
    }

    // Add outputs
    for (const output of outputs) {
      psbt.addOutput({
        address: output.address,
        value: output.amount,
      });
    }

    // Add change output if needed
    const outputTotal = this.calculateOutputTotal(outputs);
    const change = inputValue - outputTotal - feeEstimate.satoshis;

    if (change > 1000) { // Dust threshold
      psbt.addOutput({
        address: this.address,
        value: change,
      });
    }

    return {
      psbt,
      fee: feeEstimate.satoshis,
      inputs: psbt.inputCount,
      outputs: psbt.outputCount,
    };
  }

  /**
   * Sign transaction
   */
  signTransaction(psbt) {
    const keyPair = bitcoin.ECPair.fromWIF(this.privateKey, this.networkData);

    // Sign all inputs
    for (let i = 0; i < psbt.inputCount; i++) {
      psbt.signInput(i, keyPair);
    }

    psbt.finalizeAllInputs();

    return psbt.extractTransaction();
  }

  /**
   * Send transaction
   */
  async send(to, amount, options = {}) {
    this.logger.info('Creating Bitcoin transaction', {
      from: this.address,
      to,
      amount,
    });

    const outputs = [{
      address: to,
      amount: Math.floor(amount * 100000000), // Convert BTC to satoshis
    }];

    const { psbt, fee } = await this.createTransaction(outputs, options);

    // Sign transaction
    const tx = this.signTransaction(psbt);
    const txHex = tx.toHex();
    const txId = tx.getId();

    this.logger.info('Transaction signed', { txId, fee });

    // Broadcast transaction
    const broadcastResult = await this.broadcastTransaction(txHex);

    this.logger.payment(this.address, to, amount, 'BTC', txId);

    return {
      txId,
      txHex,
      fee,
      ...broadcastResult,
    };
  }

  /**
   * Broadcast transaction to network
   */
  async broadcastTransaction(txHex) {
    try {
      const url = `${this.nodeUrl}/tx`;

      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'text/plain',
        },
        body: txHex,
      });

      if (!response.ok) {
        throw new Error(`Failed to broadcast: ${response.statusText}`);
      }

      const txId = await response.text();

      return {
        txId,
        status: 'broadcast',
      };
    } catch (error) {
      this.logger.error('Failed to broadcast transaction', { error: error.message });
      throw error;
    }
  }

  /**
   * Get transaction by ID
   */
  async getTransaction(txId) {
    try {
      const url = `${this.nodeUrl}/tx/${txId}`;

      const response = await fetch(url);
      if (!response.ok) {
        throw new Error(`Failed to get transaction: ${response.statusText}`);
      }

      return await response.json();
    } catch (error) {
      this.logger.error('Failed to get transaction', { error: error.message });
      throw error;
    }
  }

  /**
   * Get public key
   */
  getPublicKey() {
    if (!this.rootKey) {
      throw new Error('Wallet not initialized');
    }

    const accountKey = this.rootKey.derivePath(this.hdPath);
    return accountKey.publicKey.toString('hex');
  }

  /**
   * Validate address
   */
  static validateAddress(address, network = 'mainnet') {
    try {
      bitcoin.address.toOutputScript(address, NETWORKS[network]);
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Convert BTC to satoshis
   */
  static btcToSatoshis(btc) {
    return Math.floor(parseFloat(btc) * 100000000);
  }

  /**
   * Convert satoshis to BTC
   */
  static satoshisToBtc(satoshis) {
    return (parseInt(satoshis) / 100000000).toFixed(8);
  }
}

export default BitcoinChain;
export { FEE_RATES, NETWORKS };
