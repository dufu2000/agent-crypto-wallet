#!/usr/bin/env node

/**
 * Agent Crypto Wallet Installer
 * Installs the crypto wallet skill into OpenClaw
 */

import fs from 'fs';
import path from 'path';
import os from 'os';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// ANSI color codes
const colors = {
  reset: '\x1b[0m',
  bright: '\x1b[1m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  cyan: '\x1b[36m',
};

function log(message, color = 'reset') {
  console.log(`${colors[color]}${message}${colors.reset}`);
}

function getOpenClawDir() {
  const homeDir = os.homedir();
  return path.join(homeDir, '.openclaw');
}

function getSkillsDir() {
  return path.join(getOpenClawDir(), 'skills');
}

function copyDir(src, dest) {
  if (!fs.existsSync(dest)) {
    fs.mkdirSync(dest, { recursive: true });
  }

  const entries = fs.readdirSync(src, { withFileTypes: true });

  for (const entry of entries) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);

    if (entry.isDirectory()) {
      copyDir(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

function main() {
  log('\n╔════════════════════════════════════════════════════════════╗', 'cyan');
  log('║          🔐 Agent Crypto Wallet Installer                 ║', 'cyan');
  log('║     Cryptocurrency Wallet System for AI Agents            ║', 'cyan');
  log('╚════════════════════════════════════════════════════════════╝', 'cyan');

  const openClawDir = getOpenClawDir();
  const skillsDir = getSkillsDir();
  const skillDestDir = path.join(skillsDir, 'agent-crypto-wallet');

  // Check if OpenClaw is installed
  if (!fs.existsSync(openClawDir)) {
    log('\n❌ Error: OpenClaw directory not found!', 'red');
    log(`   Expected location: ${openClawDir}`, 'yellow');
    log('\n📦 Please install OpenClaw first:', 'yellow');
    log('   npm install -g openclaw\n', 'yellow');
    process.exit(1);
  }

  log(`\n✅ Found OpenClaw installation: ${openClawDir}`, 'green');

  // Check if skill already exists
  if (fs.existsSync(skillDestDir)) {
    log('\n⚠️  Agent Crypto Wallet skill already installed. Updating...', 'yellow');
    fs.rmSync(skillDestDir, { recursive: true, force: true });
  }

  // Copy skill files
  const skillSourceDir = path.join(__dirname, '../skills/agent-crypto-wallet');

  if (!fs.existsSync(skillSourceDir)) {
    log('\n❌ Error: Skill files not found in package!', 'red');
    process.exit(1);
  }

  copyDir(skillSourceDir, skillDestDir);

  log(`\n✅ Skill installed to: ${skillDestDir}`, 'green');

  // Create workspace and credentials directories
  const workspaceDir = path.join(openClawDir, 'workspace');
  const walletDir = path.join(workspaceDir, 'wallet');
  const credentialsDir = path.join(openClawDir, 'credentials');
  const logsDir = path.join(openClawDir, 'logs');

  [walletDir, credentialsDir, logsDir].forEach(dir => {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
      log(`✅ Created directory: ${dir}`, 'green');
    }
  });

  // Create .gitkeep for credential directory
  const gitkeepPath = path.join(credentialsDir, '.gitkeep');
  if (!fs.existsSync(gitkeepPath)) {
    fs.writeFileSync(gitkeepPath, '# Keep this directory in git\n');
  }

  // Print usage instructions
  log('\n┌──────────────────────────────────────────────────────────────┐', 'blue');
  log('│                    🎉 Installation Complete!                 │', 'blue');
  log('└──────────────────────────────────────────────────────────────┘', 'blue');

  log('\n📚 Usage Examples:', 'cyan');
  log('   Ask your OpenClaw agent:', 'yellow');
  log('   • "Initialize my crypto wallet"', 'white');
  log('   • "Check my BTC balance"', 'white');
  log('   • "Send 100 USDC to 0x742d..."', 'white');
  log('   • "Buy 0.001 BTC on Binance"', 'white');
  log('   • "Show my wallet addresses"', 'white');

  log('\n💼 Supported Assets:', 'cyan');
  log('   • Bitcoin (BTC)', 'white');
  log('   • USDT (ERC20 on Ethereum)', 'white');
  log('   • USDT (TRC20 on TRON)', 'white');
  log('   • USDC (Base network)', 'white');

  log('\n🔗 Supported Exchanges:', 'cyan');
  log('   • Binance', 'white');
  log('   • Coinbase', 'white');

  log('\n🔧 Configuration:', 'cyan');
  log('   The following environment variables are optional but recommended:', 'yellow');
  log('   • COINBASE_CDP_API_KEY - For MPC wallet operations', 'white');
  log('   • COINBASE_CDP_API_SECRET - For MPC wallet operations', 'white');
  log('   • BINANCE_API_KEY - For Binance trading', 'white');
  log('   • BINANCE_API_SECRET - For Binance trading', 'white');
  log('   • COINBASE_API_KEY - For Coinbase trading', 'white');
  log('   • COINBASE_API_SECRET - For Coinbase trading', 'white');

  log('\n📁 Data Storage:', 'cyan');
  log(`   • Wallet data: ${walletDir}`, 'yellow');
  log(`   • Encrypted credentials: ${credentialsDir}`, 'yellow');
  log(`   • Logs: ${logsDir}`, 'yellow');

  log('\n⚠️  Security Notice:', 'cyan');
  log('   • All private keys are encrypted with AES-256-GCM', 'yellow');
  log('   • Never share your password or seed phrase', 'yellow');
  log('   • Credential files are stored locally only', 'yellow');
  log('   • MPC wallet option for enhanced security', 'yellow');

  log('\n💡 For more information, visit:', 'cyan');
  log('   https://github.com/clawfin/agent-crypto-wallet\n', 'yellow');
}

main();
