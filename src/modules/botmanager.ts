import { YClient } from '../objects/client';
import { HuntLogic } from './commands/hunt';
import { FishLogic } from './commands/fish';
import { BattleLogic } from './commands/battle';
import { MessageParser } from './messageParser';
import { CooldownManager } from './cooldownManager';
import { CaptchaDetector } from './captchaDetector';
import { YMode } from '../types/modes';
import { YPriority } from '../types/queue';
import logger from '../logger';

export class BotManager {
  private client: YClient;
  private huntLogic: HuntLogic;
  private fishLogic: FishLogic;
  private battleLogic: BattleLogic;
  private messageParser: MessageParser;
  private cooldownManager: CooldownManager;
  private captchaDetector: CaptchaDetector;
  
  private sessionStartTime: number;
  private isActive: boolean = false;
  private statsInterval: NodeJS.Timeout | null = null;

  constructor(client: YClient) {
    this.client = client;
    this.huntLogic = new HuntLogic(client);
    this.fishLogic = new FishLogic(client);
    this.battleLogic = new BattleLogic(client);
    this.messageParser = new MessageParser();
    this.cooldownManager = new CooldownManager();
    this.captchaDetector = new CaptchaDetector();
    this.sessionStartTime = Date.now();
  }

  /**
   * Initialize the bot manager and start operations
   */
  public async initialize(): Promise<void> {
    logger.info(`${this.client.afn}: Initializing bot manager`);

    // Setup message handling
    this.setupMessageHandling();

    // Start periodic tasks
    this.startPeriodicTasks();

    // Begin operations
    this.isActive = true;

    logger.info(`${this.client.afn}: Bot manager initialized and active`);
  }

  /**
   * Setup message handling for PokéMeow responses
   */
  private setupMessageHandling(): void {
    this.client.on('messageCreate', async (message) => {
      // Only process PokéMeow messages in our channels
      if (message.author.id !== '664508672713424926') return;
      if (!this.client.ac.channels.includes(message.channelId)) return;

      // Parse the message
      const parseResult = this.messageParser.parseMessage(message);
      
      if (parseResult) {
        // Handle cooldowns
        if (parseResult.cooldown && parseResult.command) {
          this.cooldownManager.setCooldown(
            this.client.user!.id, 
            parseResult.command, 
            parseResult.cooldown
          );
        }

        // Check for captcha
        if (this.captchaDetector.detectCaptcha(message)) {
          await this.handleCaptcha(message);
          return;
        }

        // Route response to appropriate handler
        await this.routeResponse(parseResult);

        // Reset ongoing state
        this.client.q.ongoing = false;
      }
    });
  }

  /**
   * Route parsed responses to appropriate handlers
   */
  private async routeResponse(response: any): Promise<void> {
    switch (response.type) {
      case 'hunt':
        if (response.success) {
          this.huntLogic.handleHuntSuccess(response.data);
        } else {
          this.huntLogic.handleHuntFailure();
        }
        break;

      case 'fish':
        if (response.success) {
          this.fishLogic.handleFishSuccess(response.data);
        } else {
          this.fishLogic.handleFishFailure();
        }
        break;

      case 'battle':
        this.battleLogic.handleBattleResult(response.data);
        break;

      case 'inventory':
        if (response.success) {
          await this.handleInventoryUpdate(response.data);
        }
        break;

      case 'error':
        await this.handleError(response);
        break;
    }
  }

  /**
   * Handle captcha detection
   */
  private async handleCaptcha(message: any): Promise<void> {
    logger.error(`${this.client.afn}: CAPTCHA DETECTED - Pausing all operations`);
    
    this.client.q.captcha = true;
    this.captchaDetector.handleCaptcha(message, this.client);

    // Notify if enabled
    if (this.client.ac.notifications?.captcha) {
      this.notifyUser(`CAPTCHA detected for ${this.client.afn}. Manual intervention required.`);
    }

    // Schedule captcha check
    setTimeout(() => {
      this.checkCaptchaResolution();
    }, 300000); // Check again in 5 minutes
  }

  /**
   * Check if captcha is resolved
   */
  private async checkCaptchaResolution(): Promise<void> {
    const resolved = await this.captchaDetector.checkCaptchaStatus(this.client);
    
    if (resolved) {
      logger.info(`${this.client.afn}: Captcha resolved, resuming operations`);
      this.client.q.captcha = false;
      this.resumeOperations();
    } else {
      // Check again later
      setTimeout(() => this.checkCaptchaResolution(), 300000);
    }
  }

  /**
   * Handle inventory updates
   */
  private async handleInventoryUpdate(inventoryData: any): Promise<void> {
    logger.debug(`${this.client.afn}: Inventory updated`);

    // Update logic classes with new inventory data
    this.fishLogic.updateInventoryData(inventoryData);
    
    // Check for low resources
    if (inventoryData.pokeballs) {
      const totalBalls = Object.values(inventoryData.pokeballs).reduce((a: any, b: any) => a + b, 0);
      if (totalBalls < this.client.ac.shopping?.pokeballThreshold || 10) {
        await this.handleLowPokeballs(totalBalls);
      }
    }

    // Update battle health if available
    if (inventoryData.health !== undefined) {
      this.battleLogic.updateHealth(inventoryData.health);
    }
  }

  /**
   * Handle low pokeball situation
   */
  private async handleLowPokeballs(currentCount: number): Promise<void> {
    logger.warn(`${this.client.afn}: Low pokeballs detected`, { count: currentCount });

    if (this.client.ac.shopping?.autoBuyPokeballs) {
      const buyAmount = Math.max(20, this.client.ac.shopping.pokeballThreshold * 2);
      
      this.client.addItemToQueue({
        name: 'shop',
        priority: YPriority.MAX,
        args: ['pokeball', String(buyAmount)]
      });

      logger.info(`${this.client.afn}: Auto-buying ${buyAmount} pokeballs`);
    }
  }

  /**
   * Handle errors from PokéMeow
   */
  private async handleError(errorResponse: any): Promise<void> {
    logger.error(`${this.client.afn}: PokéMeow error`, { 
      message: errorResponse.message 
    });

    // Handle specific error types
    if (errorResponse.message?.includes('pokeball')) {
      await this.handleLowPokeballs(0);
    } else if (errorResponse.message?.includes('cooldown')) {
      // Already handled by cooldown manager
    } else if (errorResponse.message?.includes('channel')) {
      // Try switching channel
      this.client.switchChannel();
    }
  }

  /**
   * Start periodic maintenance tasks
   */
  private startPeriodicTasks(): void {
    // Clean up expired cooldowns every 5 minutes
    setInterval(() => {
      this.cooldownManager.cleanupExpiredCooldowns();
    }, 300000);

    // Log statistics every 10 minutes
    this.statsInterval = setInterval(() => {
      this.logStatistics();
    }, 600000);

    // Session time check every hour
    setInterval(() => {
      this.checkSessionTime();
    }, 3600000);

    // Auto-inventory check every 30 minutes
    setInterval(() => {
      if (!this.client.q.captcha && !this.client.q.exit) {
        this.client.addItemToQueue({
          name: 'inventory',
          priority: YPriority.MEDIUM,
          args: []
        });
      }
    }, 1800000);
  }

  /**
   * Log current statistics
   */
  private logStatistics(): void {
    const huntStats = this.huntLogic.getStats();
    const fishStats = this.fishLogic.getStats();
    const battleStats = this.battleLogic.getStats();
    const queueStats = this.client.getQueueStats();

    logger.info(`${this.client.afn}: Session Statistics`, {
      hunt: huntStats,
      fish: fishStats,
      battle: battleStats,
      queue: queueStats,
      uptime: Math.round((Date.now() - this.sessionStartTime) / 60000) + ' minutes'
    });
  }

  /**
   * Check session time and enforce breaks
   */
  private checkSessionTime(): void {
    const sessionDuration = Date.now() - this.sessionStartTime;
    const maxDuration = (this.client.ac.safety?.maxOperationTime || 480) * 60000; // Convert to ms

    if (sessionDuration >= maxDuration) {
      logger.info(`${this.client.afn}: Maximum session time reached, taking break`);
      this.enforceBreak();
    }
  }

  /**
   * Enforce a break period
   */
  private enforceBreak(): void {
    const breakDuration = (this.client.ac.safety?.pauseBetweenSessions || 60) * 60000;
    
    logger.info(`${this.client.afn}: Enforcing ${breakDuration / 60000} minute break`);
    
    // Clear non-essential queue items
    this.client.q.removeItemsByName('hunt');
    this.client.q.removeItemsByName('fish');
    this.client.q.removeItemsByName('battle');

    // Add break command
    this.client.addItemToQueue({
      name: 'break',
      priority: YPriority.MAX,
      args: [String(breakDuration)]
    });

    // Reset session time after break
    setTimeout(() => {
      this.sessionStartTime = Date.now();
      this.resumeOperations();
    }, breakDuration);
  }

  /**
   * Resume operations after break or captcha
   */
  private resumeOperations(): void {
    logger.info(`${this.client.afn}: Resuming operations`);

    // Re-add mode-based commands
    this.client.modes.forEach(mode => {
      switch (mode) {
        case YMode.HUNT:
          this.huntLogic.executeHunt();
          break;
        case YMode.FISH:
          this.fishLogic.executeFish();
          break;
        case YMode.BATTLE:
          this.battleLogic.executeBattle();
          break;
      }
    });
  }

  /**
   * Handle emergency situations
   */
  public handleEmergency(reason: string): void {
    logger.error(`${this.client.afn}: EMERGENCY STOP - ${reason}`);
    
    this.isActive = false;
    this.client.emergencyStop();

    // Stop periodic tasks
    if (this.statsInterval) {
      clearInterval(this.statsInterval);
    }

    // Notify user if enabled
    if (this.client.ac.notifications?.errors) {
      this.notifyUser(`Emergency stop activated for ${this.client.afn}: ${reason}`);
    }
  }

  /**
   * Get comprehensive bot status
   */
  public getStatus(): any {
    return {
      isActive: this.isActive,
      sessionDuration: Math.round((Date.now() - this.sessionStartTime) / 60000),
      client: {
        connected: this.client.isConnected,
        currentChannel: this.client.ccid,
        modes: this.client.modes
      },
      queue: this.client.getQueueStats(),
      statistics: {
        hunt: this.huntLogic.getStats(),
        fish: this.fishLogic.getStats(),
        battle: this.battleLogic.getStats()
      },
      cooldowns: this.cooldownManager.getActiveCooldowns(this.client.user?.id || ''),
      flags: {
        captcha: this.client.q.captcha,
        ongoing: this.client.q.ongoing,
        exit: this.client.q.exit
      }
    };
  }

  /**
   * Send notification to user (placeholder for future implementation)
   */
  private notifyUser(message: string): void {
    // This could be extended to send Discord DM, email, webhook, etc.
    logger.info(`NOTIFICATION: ${message}`);
  }

  /**
   * Shutdown the bot manager gracefully
   */
  public async shutdown(): Promise<void> {
    logger.info(`${this.client.afn}: Shutting down bot manager`);
    
    this.isActive = false;
    
    if (this.statsInterval) {
      clearInterval(this.statsInterval);
    }

    // Final statistics log
    this.logStatistics();
  }
}