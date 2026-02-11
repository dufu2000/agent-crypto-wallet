/**
 * Agent Crypto Wallet
 * Cryptocurrency wallet system for AI agents
 *
 * @package agent-crypto-wallet
 * @version 1.0.0
 * @license MIT
 */

import AgentWallet, { createWallet, CHAINS } from './lib/core/wallet.js';

// Export main classes and functions
export {
  AgentWallet,
  createWallet,
  CHAINS,
};

// Export core modules
export { default as Logger } from './lib/core/logger.js';
export { default as Config } from './lib/core/config.js';
export { default as Security } from './lib/core/security.js';

// Export chain modules (when implemented)
// export { default as Bitcoin } from './lib/chains/bitcoin.js';
// export { default as EVM } from './lib/chains/evm.js';
// export { default as TRON } from './lib/chains/tron.js';

// Export payment modules (when implemented)
// export { default as X402 } from './lib/payments/x402.js';
// export { default as MPC } from './lib/payments/mpc.js';

// Export trading modules (when implemented)
// export { default as Exchanges } from './lib/trading/exchanges.js';
// export { default as CCXTAdapter } from './lib/trading/ccxt-adapter.js';

// Default export
export default AgentWallet;
