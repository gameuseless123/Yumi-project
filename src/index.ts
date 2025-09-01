import EventEmitter from 'events';
import logger from './logger';
import { YClient } from './objects/client';
import { loadStartup } from './modules/startup';
import prompts from 'prompts';
import { YPriority } from './types/queue';
import { YMode } from './types/modes';
import { getStartupDelay, isSafeTime } from './data/cooldowns';

/**
 * Global event emitter.
 */
const ee = new EventEmitter();

/**
 * Convert string modes to YMode enum
 * @param modeStrings Array of mode strings
 * @returns Array of YMode enums
 */
function convertStringModesToEnum(modeStrings: string[]): YMode[] {
  const modes: YMode[] = [];
  
  modeStrings.forEach(modeStr => {
    const lowerMode = modeStr.toLowerCase();
    switch (lowerMode) {
      case 'hunt':
        modes.push(YMode.HUNT);
        break;
      case 'fish':
        modes.push(YMode.FISH);
        break;
      case 'battle':
        modes.push(YMode.BATTLE);
        break;
      case 'swap':
        modes.push(YMode.SWAP);
        break;
      case 'explore':
        modes.push(YMode.EXPLORE);
        break;
      default:
        logger.warn(`Unknown mode: ${modeStr}`);
    }
  });

  return modes;
}

/**
 * Validate account file format
 * @param account Account string to validate
 * @returns True if valid format
 */
function validateAccountFormat(account: string): boolean {
  // Should end with .json
  if (!account.endsWith('.json')) {
    return false;
  }
  
  // Should not contain invalid characters
  const invalidChars = /[<>:"/\\|?*]/;
  return !invalidChars.test(account);
}

/**
 * Main application startup
 */
async function startApplication() {
  try {
    logger.info('🚀 NexTClaudeGen - PokéMeow Bot Starting...');

    // Check if it's a safe time to start
    if (!isSafeTime()) {
      const delay = getStartupDelay();
      logger.info(`Waiting for safer time to start operations (${Math.round(delay / 60000)} minutes)`);
      await new Promise(resolve => setTimeout(resolve, delay));
    }

    // Get user input
    const response = await prompts([
      {
        type: 'text',
        name: 'accounts',
        message: 'Enter account files (space-separated, e.g., "account1.json account2.json"):',
        validate: (value: string) => {
          if (!value.trim()) return 'At least one account is required';
          const accounts = value.trim().split(/\s+/);
          const invalid = accounts.find(acc => !validateAccountFormat(acc));
          if (invalid) return `Invalid account format: ${invalid}`;
          return true;
        }
      },
      {
        type: 'multiselect',
        name: 'modes',
        message: 'Select bot modes:',
        choices: [
          { title: 'Hunt Pokémon', value: 'hunt', selected: true },
          { title: 'Fish Pokémon', value: 'fish', selected: true },
          { title: 'Battle', value: 'battle', selected: false },
          { title: 'Auto Swap', value: 'swap', selected: false },
          { title: 'Explore', value: 'explore', selected: false }
        ],
        min: 1
      },
      {
        type: 'confirm',
        name: 'confirm',
        message: 'Start the bot with these settings?',
        initial: true
      }
    ]);

    // Check if user cancelled
    if (!response.confirm) {
      logger.info('Operation cancelled by user');
      process.exit(0);
    }

    const accounts: string[] = response.accounts.trim().split(/\s+/);
    const modeStrings: string[] = response.modes;
    const modes = convertStringModesToEnum(modeStrings);

    logger.info('Starting bot instances', { 
      accountCount: accounts.length, 
      modes: modeStrings 
    });

    // Initialize clients for each account
    const clients: YClient[] = [];
    
    for (const accountFile of accounts) {
      try {
        logger.info(`Initializing client for ${accountFile}...`);
        
        const client = new YClient(ee, accountFile, modes);
        clients.push(client);

        // Load startup logic
        await loadStartup(client);

        // Add initial commands based on selected modes
        await addInitialCommands(client, modes);

        // Attempt login with retry logic
        await loginWithRetry(client);

      } catch (error) {
        logger.error(`Failed to initialize client for ${accountFile}`, { error });
        continue; // Continue with other accounts
      }

      // Add delay between account initializations
      await new Promise(resolve => setTimeout(resolve, 5000));
    }

    if (clients.length === 0) {
      logger.error('No clients successfully initialized');
      process.exit(1);
    }

    logger.info(`Successfully started ${clients.length}/${accounts.length} bot instances`);

    // Setup graceful shutdown
    setupGracefulShutdown(clients);

  } catch (error) {
    logger.error('Failed to start application', { error });
    process.exit(1);
  }
}

/**
 * Add initial commands based on selected modes
 * @param client The client instance
 * @param modes Selected modes
 */
async function addInitialCommands(client: YClient, modes: YMode[]): Promise<void> {
  // Always start with inventory check
  client.addItemToQueue({
    name: 'inventory',
    priority: YPriority.INVENTORY,
    args: [],
  });

  // Add initial commands for each mode
  if (modes.includes(YMode.HUNT)) {
    client.addItemToQueue({
      name: 'hunt',
      priority: YPriority.HUNT,
      args: [],
    });
  }

  if (modes.includes(YMode.FISH)) {
    client.addItemToQueue({
      name: 'fish',
      priority: YPriority.FISH,
      args: [],
    });
  }

  if (modes.includes(YMode.BATTLE)) {
    client.addItemToQueue({
      name: 'battle',
      priority: YPriority.BATTLE,
      args: [],
    });
  }

  // Add checklist to monitor progress
  client.addItemToQueue({
    name: 'checklist',
    priority: YPriority.CHECKLIST,
    args: [],
  });
}

/**
 * Login with retry logic
 * @param client Client to login
 */
async function loginWithRetry(client: YClient): Promise<void> {
  const maxRetries = 3;
  let retryCount = 0;

  while (retryCount < maxRetries) {
    try {
      await client.login(client.ac.token);
      logger.info(`${client.afn}: Successfully logged in`);
      return;
    } catch (error) {
      retryCount++;
      logger.error(`${client.afn}: Login attempt ${retryCount}/${maxRetries} failed`, { error });
      
      if (retryCount >= maxRetries) {
        throw new Error(`Failed to login after ${maxRetries} attempts: ${error}`);
      }
      
      // Wait before retry
      await new Promise(resolve => setTimeout(resolve, 5000 * retryCount));
    }
  }
}

/**
 * Setup graceful shutdown handlers
 * @param clients Array of active clients
 */
function setupGracefulShutdown(clients: YClient[]): void {
  const shutdown = async (signal: string) => {
    logger.info(`Received ${signal}, shutting down gracefully...`);
    
    // Stop all clients
    for (const client of clients) {
      try {
        client.emergencyStop();
        await client.destroy();
        logger.info(`${client.afn}: Client shut down`);
      } catch (error) {
        logger.error(`${client.afn}: Error during shutdown`, { error });
      }
    }
    
    logger.info('All clients shut down. Goodbye!');
    process.exit(0);
  };

  // Handle various shutdown signals
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGUSR2', () => shutdown('SIGUSR2')); // nodemon restart
  
  // Handle uncaught exceptions
  process.on('uncaughtException', (error) => {
    logger.error('Uncaught exception', { error });
    shutdown('uncaughtException');
  });

  process.on('unhandledRejection', (reason, promise) => {
    logger.error('Unhandled rejection', { reason, promise });
    shutdown('unhandledRejection');
  });
}

/**
 * Start the application
 */
startApplication().catch(error => {
  logger.error('Fatal error during startup', { error });
  process.exit(1);
});