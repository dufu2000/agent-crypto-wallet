---
name: agent-crypto-wallet
description: Cryptocurrency wallet and trading system for AI agents. Provides secure storage and management of Bitcoin (BTC), USDT (ERC20/TRC20), and USDC (Base). Enables agent-to-agent payments via x402 protocol and trading on major exchanges (Binance, Coinbase). Use when the agent needs to send/receive payments, check balances, manage crypto assets, or execute trades.
allowed-tools: Bash Read Write
---

# Agent Crypto Wallet

This skill provides a complete cryptocurrency wallet and trading system for AI agents. It enables secure management of digital assets, payments between agents, and trading on major cryptocurrency exchanges.

## When to Use

- User asks to "initialize my wallet" or "create a crypto wallet"
- User wants to "check my balance" or "show my addresses"
- User asks to "send [amount] [asset] to [address]"
- User wants to "buy" or "sell" cryptocurrency on an exchange
- User asks for "wallet info" or "wallet status"
- User wants to "trade" or "execute order" on Binance/Coinbase
- User asks about "portfolio" or "holdings"

## Supported Assets

| Asset | Network | Use Case |
|-------|---------|----------|
| Bitcoin (BTC) | Bitcoin | Store of value |
| USDT | ERC20 (Ethereum) | Gas-heavy payments |
| USDT | TRC20 (TRON) | Low-fee payments |
| USDC | Base | x402 protocol payments |

## Supported Exchanges

- Binance (spot trading)
- Coinbase Advanced Trade

## Quick Reference

### Wallet Initialization

```bash
# Create new wallet
initialize_wallet "my-agent-001"

# Load existing wallet
load_wallet "my-agent-001" "password"
```

### Balance Operations

```bash
# Check all balances
check_balances

# Check specific asset
check_balance "BTC"

# Get wallet addresses
get_addresses
```

### Payment Operations

```bash
# Send payment via x402
send_payment "0x742d..." "100" "USDC-Base"

# Send Bitcoin
send_payment "bc1q..." "0.001" "BTC"

# Send USDT on TRON (low fees)
send_payment "T..." "100" "USDT-TRC20"
```

### Trading Operations

```bash
# Buy on Binance
create_order "binance" "BTC/USDT" "buy" "0.001" "market"

# Sell with limit order
create_order "binance" "BTC/USDT" "sell" "0.001" "limit" "45000"

# Check order status
check_order "binance" "order_id"

# Get open orders
get_open_orders "binance"
```

## Step-by-Step Operations

### 1. Initialize Wallet

When a user asks to initialize or create a wallet:

```javascript
// Import the wallet module
import AgentWallet from 'agent-crypto-wallet';

// Create wallet instance
const wallet = new AgentWallet({
  agentId: 'agent-001',
  mpc: { provider: 'cdp' }
});

// Initialize (creates new or loads existing)
await wallet.initialize({
  password: 'secure-password',
  generateSeed: true
});
```

**Important:**
- Always require a password for encryption
- Store the encrypted credentials in `~/.openclaw/credentials/`
- Never log or display the seed phrase or private keys
- Use MPC when available for enhanced security

### 2. Check Balances

```javascript
// Get all balances
const balances = await wallet.getAllBalances();

// Check specific asset
const btcBalance = await wallet.getBalance('BTC');
```

### 3. Send Payment

```javascript
// x402 payment (recommended for agent-to-agent)
await wallet.sendPayment({
  to: '0x742d35Cc6634C0532925a3b844Bc9e7595f0bEb',
  amount: '100',
  asset: 'USDC-Base',
  protocol: 'x402'
});

// Native payment
await wallet.sendPayment({
  to: 'bc1q...',
  amount: '0.001',
  asset: 'BTC',
  protocol: 'native'
});
```

### 4. Trade on Exchange

```javascript
// Market order
await wallet.createOrder({
  exchange: 'binance',
  symbol: 'BTC/USDT',
  side: 'buy',
  amount: 0.001,
  type: 'market'
});

// Limit order
await wallet.createOrder({
  exchange: 'binance',
  symbol: 'BTC/USDT',
  side: 'sell',
  amount: 0.001,
  type: 'limit',
  price: 45000
});
```

## Output Format

Present wallet information in this structured format:

```markdown
## Wallet Information

**Agent ID:** agent-001
**Status:** Active

### Addresses
- **Bitcoin:** bc1q...
- **Ethereum:** 0x...
- **Base:** 0x...
- **TRON:** T...

### Balances
- **BTC:** 0.1234
- **USDT (ERC20):** 1,000.00
- **USDT (TRC20):** 500.00
- **USDC (Base):** 2,500.00

### Recent Transactions
- [TX_ID] Sent 100 USDC to 0x742d...
- [TX_ID] Received 0.001 BTC from bc1q...
```

## Security Best Practices

1. **Never expose private keys** - Use the security module for all key operations
2. **Always encrypt credentials** - Store encrypted credentials only
3. **Validate all addresses** - Use chain-specific address validation
4. **Confirm large transactions** - Ask user to confirm transfers above threshold
5. **Use MPC for high-value operations** - Leverage multi-party computation when available
6. **Sanitize logs** - Never log sensitive data (use security.sanitize())

## Transaction Confirmation Thresholds

Ask for user confirmation when:
- Single transaction > $100 USD equivalent
- Daily total > $1,000 USD equivalent
- New recipient address (first time sending)

## Error Handling

Handle these common errors:

| Error | Solution |
|-------|----------|
| "Insufficient balance" | Check balance, calculate fees |
| "Invalid address" | Validate address format for network |
| "Network error" | Retry with exponential backoff |
| "Transaction failed" | Check gas/fees, try again |

## Asset Network Mapping

When user mentions an asset without network:
- USDT → Default to TRC20 (lower fees)
- USDC → Default to Base (x402 compatible)
- BTC → Bitcoin network

## Trading Best Practices

1. **Check current price** before placing orders
2. **Verify order parameters** before execution
3. **Use limit orders** for better price control
4. **Monitor order status** after execution
5. **Calculate fees** when estimating returns

## Environment Configuration

The skill uses these environment variables (if set):

```bash
COINBASE_CDP_API_KEY=xxx         # MPC wallet operations
COINBASE_CDP_API_SECRET=xxx
BINANCE_API_KEY=xxx              # Binance trading
BINANCE_API_SECRET=xxx
COINBASE_API_KEY=xxx             # Coinbase trading
COINBASE_API_SECRET=xxx
```

## Data Storage

- **Wallet data:** `~/.openclaw/workspace/wallet/`
- **Encrypted credentials:** `~/.openclaw/credentials/`
- **Logs:** `~/.openclaw/logs/wallet.log`

## x402 Payment Protocol

The x402 protocol enables seamless agent-to-agent payments:

1. Sender creates payment request
2. Request is signed and transmitted
3. Receiver validates signature
4. Payment is executed on blockchain
5. Confirmation is sent back

Use x402 for all agent-to-agent payments when possible.

## Example Conversations

### User: "Check my crypto balance"

**Response:**
```
Let me check your wallet balances...

## Your Crypto Balances

**BTC:** 0.0521 (~$2,152)
**USDT (TRC20):** 1,500.00
**USDC (Base):** 3,200.00

**Total Portfolio Value:** ~$6,852
```

### User: "Send 500 USDC to 0x742d..."

**Response:**
```
I'll send 500 USDC to 0x742d...

**Confirming transaction:**
- Amount: 500 USDC
- To: 0x742d35Cc6634C0532925a3b844Bc9e7595f0bEb
- Network: Base
- Estimated fee: ~$0.10

✓ Transaction sent: 0xabc123...

You can track the transaction on BaseScan.
```

### User: "Buy 0.01 BTC on Binance"

**Response:**
```
I'll buy 0.01 BTC on Binance.

**Order Details:**
- Exchange: Binance
- Pair: BTC/USDT
- Side: BUY
- Amount: 0.01 BTC
- Type: Market

**Current Price:** $42,150
**Estimated Cost:** $421.50

✓ Order executed: #12345678
```

## Troubleshooting

### Wallet not found
- Run `initialize_wallet` to create new wallet
- Check `~/.openclaw/credentials/` for existing wallets

### Transaction stuck
- Check transaction status on blockchain explorer
- Verify gas fees are sufficient
- Try increasing gas for EVM transactions

### Exchange connection failed
- Verify API keys are set correctly
- Check if exchange is in maintenance mode
- Ensure IP is not blocked by exchange

## Required Tools

- `Bash` - For running commands and scripts
- `Read` - For reading configuration and wallet data
- `Write` - For saving wallet data and transaction records

## References

- `/references/quick-start.md` - Quick start guide
- `/references/api-reference.md` - Complete API documentation
- `/references/security.md` - Security best practices
