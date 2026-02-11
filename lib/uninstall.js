#!/usr/bin/env node

/**
 * Agent Crypto Wallet Uninstaller
 * Removes the crypto wallet skill from OpenClaw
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

function main() {
  log('\n╔════════════════════════════════════════════════════════════╗', 'cyan');
  log('║          🔐 Agent Crypto Wallet Uninstaller               ║', 'cyan');
  log('║     Removing Cryptocurrency Wallet Skill                  ║', 'cyan');
  log('╚════════════════════════════════════════════════════════════╝', 'cyan');

  const openClawDir = getOpenClawDir();
  const skillsDir = getSkillsDir();
  const skillDestDir = path.join(skillsDir, 'agent-crypto-wallet');

  // Check if skill is installed
  if (!fs.existsSync(skillDestDir)) {
    log('\n⚠️  Agent Crypto Wallet skill is not installed.', 'yellow');
    process.exit(0);
  }

  // Remove skill directory
  log(`\n🗑️  Removing skill from: ${skillDestDir}`, 'yellow');
  fs.rmSync(skillDestDir, { recursive: true, force: true });
  log('✅ Skill removed successfully.', 'green');

  // Ask about data removal
  log('\n⚠️  Your wallet data and credentials are still stored locally.', 'yellow');
  log('   If you want to remove them, manually delete:', 'yellow');
  log(`   • ${path.join(openClawDir, 'workspace', 'wallet')}`, 'white');
  log(`   • ${path.join(openClawDir, 'credentials')}/*agent-crypto-wallet*`, 'white');

  log('\n✅ Uninstallation complete!', 'green');
  log('\n💡 Thank you for using Agent Crypto Wallet!', 'cyan');
  log('   Feedback: https://github.com/clawfin/agent-crypto-wallet/issues\n', 'yellow');
}

main();
