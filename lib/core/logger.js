/**
 * Agent Crypto Wallet - Logger Module
 * Provides structured logging for wallet operations
 */

import fs from 'fs';
import path from 'path';
import os from 'os';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * Log levels
 */
const LOG_LEVELS = {
  debug: 0,
  info: 1,
  warn: 2,
  error: 3,
  critical: 4,
};

/**
 * ANSI color codes for console output
 */
const COLORS = {
  reset: '\x1b[0m',
  bright: '\x1b[1m',
  dim: '\x1b[2m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  magenta: '\x1b[35m',
  cyan: '\x1b[36m',
  white: '\x1b[37m',
};

/**
 * Color mapping for log levels
 */
const LEVEL_COLORS = {
  debug: 'dim',
  info: 'cyan',
  warn: 'yellow',
  error: 'red',
  critical: 'bright',
};

/**
 * Logger class
 */
class Logger {
  constructor(options = {}) {
    this.level = options.level || 'info';
    this.logFile = options.file;
    this.console = options.console !== false;
    this.module = options.module || 'wallet';

    // Ensure log directory exists
    if (this.logFile) {
      const logDir = path.dirname(this.logFile);
      if (!fs.existsSync(logDir)) {
        fs.mkdirSync(logDir, { recursive: true });
      }
    }
  }

  /**
   * Check if a log level should be output
   */
  shouldLevel(level) {
    return LOG_LEVELS[level] >= LOG_LEVELS[this.level];
  }

  /**
   * Format log entry
   */
  format(level, message, data = null) {
    const timestamp = new Date().toISOString();
    const hostname = os.hostname();
    const pid = process.pid;

    let formatted = `[${timestamp}] [${level.toUpperCase()}] [${this.module}]`;

    if (data) {
      formatted += ` ${message}`;
      if (typeof data === 'object') {
        formatted += `\n${JSON.stringify(data, null, 2)}`;
      } else {
        formatted += ` ${data}`;
      }
    } else {
      formatted += ` ${message}`;
    }

    return formatted;
  }

  /**
   * Colorize console output
   */
  colorize(level, message) {
    const color = LEVEL_COLORS[level];
    return `${COLORS[color]}${message}${COLORS.reset}`;
  }

  /**
   * Write log to file
   */
  writeToFile(formatted) {
    if (this.logFile) {
      try {
        fs.appendFileSync(this.logFile, formatted + '\n');
      } catch (error) {
        console.error(`Failed to write to log file: ${error.message}`);
      }
    }
  }

  /**
   * Core logging method
   */
  log(level, message, data = null) {
    if (!this.shouldLevel(level)) {
      return;
    }

    const formatted = this.format(level, message, data);

    // Console output
    if (this.console) {
      const colored = this.colorize(level, formatted);
      console.log(colored);
    }

    // File output
    this.writeToFile(formatted);
  }

  debug(message, data) {
    this.log('debug', message, data);
  }

  info(message, data) {
    this.log('info', message, data);
  }

  warn(message, data) {
    this.log('warn', message, data);
  }

  error(message, data) {
    this.log('error', message, data);
  }

  critical(message, data) {
    this.log('critical', message, data);
  }

  /**
   * Log transaction
   */
  transaction(txHash, details) {
    this.info('Transaction executed', {
      hash: txHash,
      ...details,
    });
  }

  /**
   * Log payment
   */
  payment(from, to, amount, asset, txHash) {
    this.info('Payment sent', {
      from,
      to,
      amount,
      asset,
      txHash,
    });
  }

  /**
   * Log trade
   */
  trade(exchange, symbol, side, amount, price, orderId) {
    this.info('Trade executed', {
      exchange,
      symbol,
      side,
      amount,
      price,
      orderId,
    });
  }

  /**
   * Log wallet event
   */
  walletEvent(event, data) {
    this.info(`Wallet event: ${event}`, data);
  }

  /**
   * Log security event
   */
  securityEvent(event, data) {
    this.warn(`Security event: ${event}`, data);
  }
}

/**
 * Create a logger instance for a module
 */
function createLogger(module, options = {}) {
  return new Logger({
    ...options,
    module,
  });
}

/**
 * Default logger instance
 */
const defaultLogger = new Logger();

export default Logger;
export { createLogger, defaultLogger };
