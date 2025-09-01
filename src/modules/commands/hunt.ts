import { YClient } from '../objects/client';
import { YQueueItem, YPriority } from '../types/queue';
import { HuntResult } from '../types/responses';
import { InventoryData } from '../types/responses';
import logger from '../logger';

export class HuntLogic {
  private client: YClient;
  private consecutiveFailures: number = 0;
  private lastSuccessTime: number = 0;
  private totalCatches: number = 0;
  private shinyCount: number = 0;

  constructor(client: YClient) {
    this.client = client;
  }

  /**
   * Execute hunt command with intelligent logic
   */
  public async executeHunt(): Promise<void> {
    try {
      // Check if we have pokeballs
      if (!(await this.hasPokeballs())) {
        logger.warn(`${this.client.afn}: No pokeballs available for hunting`);
        await this.handleNoPokeballs();
        return;
      }

      // Use optimal hunting items if available
      await this.useHuntingItems();

      // Add hunt command to queue
      this.client.addItemToQueue({
        name: 'hunt',
        priority: YPriority.HUNT,
        args: []
      });

      logger.info(`${this.client.afn}: Hunt command queued`);

    } catch (error) {
      logger.error(`${this.client.afn}: Error in hunt logic`, { error });
    }
  }

  /**
   * Handle successful hunt result
   * @param result Hunt result data
   */
  public handleHuntSuccess(result: HuntResult): void {
    this.consecutiveFailures = 0;
    this.lastSuccessTime = Date.now();
    this.totalCatches++;

    if (result.shiny) {
      this.shinyCount++;
      logger.info(`${this.client.afn}: SHINY CAUGHT! 🌟`, { 
        pokemon: result.pokemon, 
        level: result.level,
        totalShinies: this.shinyCount 
      });
    } else {
      logger.info(`${this.client.afn}: Hunt successful`, { 
        pokemon: result.pokemon, 
        level: result.level,
        totalCatches: this.totalCatches 
      });
    }

    // Schedule next hunt
    this.scheduleNextHunt();
  }

  /**
   * Handle failed hunt
   */
  public handleHuntFailure(): void {
    this.consecutiveFailures++;
    
    logger.debug(`${this.client.afn}: Hunt failed`, { 
      consecutiveFailures: this.consecutiveFailures 
    });

    // If too many consecutive failures, check inventory or change strategy
    if (this.consecutiveFailures >= 5) {
      logger.warn(`${this.client.afn}: Multiple hunt failures, checking status`);
      this.client.addItemToQueue({
        name: 'inventory',
        priority: YPriority.HIGH,
        args: []
      });
    }

    // Schedule next hunt with slightly longer delay
    this.scheduleNextHunt(true);
  }

  /**
   * Schedule the next hunt command
   * @param isFailure Whether this is scheduling after a failure
   */
  private scheduleNextHunt(isFailure: boolean = false): void {
    let delay = 35000; // Base 35 seconds

    // Add extra delay if recent failure
    if (isFailure) {
      delay += Math.random() * 10000; // Add 0-10 seconds
    }

    // Add extra delay for consecutive failures
    if (this.consecutiveFailures > 0) {
      delay += this.consecutiveFailures * 5000; // +5s per failure
    }

    setTimeout(() => {
      if (!this.client.q.exit && !this.client.q.captcha) {
        this.executeHunt();
      }
    }, delay);
  }

  /**
   * Check if user has pokeballs
   */
  private async hasPokeballs(): Promise<boolean> {
    // This would need to be implemented with inventory parsing
    // For now, assume true and let the command fail naturally
    return true;
  }

  /**
   * Handle no pokeballs situation
   */
  private async handleNoPokeballs(): Promise<void> {
    logger.info(`${this.client.afn}: Attempting to buy pokeballs`);
    
    // Add shop command to buy pokeballs
    this.client.addItemToQueue({
      name: 'shop',
      priority: YPriority.MAX,
      args: ['pokeball', '10'] // Buy 10 pokeballs
    });

    // Check inventory after purchase
    setTimeout(() => {
      this.client.addItemToQueue({
        name: 'inventory',
        priority: YPriority.HIGH,
        args: []
      });
    }, 5000);
  }

  /**
   * Use hunting items for better catch rates
   */
  private async useHuntingItems(): Promise<void> {
    // This could be expanded to use items like honey, incense, etc.
    // Based on inventory data and hunting success rates
    
    const hour = new Date().getHours();
    
    // Use special items during peak hours for better results
    if (hour >= 18 && hour <= 22) {
      // Peak gaming hours - consider using premium items
      if (this.consecutiveFailures >= 3) {
        logger.debug(`${this.client.afn}: Considering special items due to failures`);
        // Could add item usage logic here
      }
    }
  }

  /**
   * Get hunt statistics
   */
  public getStats(): any {
    const uptime = Date.now() - (this.lastSuccessTime || Date.now());
    const successRate = this.consecutiveFailures === 0 ? 100 : 
      Math.max(0, 100 - (this.consecutiveFailures * 10));

    return {
      totalCatches: this.totalCatches,
      shinyCount: this.shinyCount,
      consecutiveFailures: this.consecutiveFailures,
      lastSuccessTime: this.lastSuccessTime,
      estimatedSuccessRate: successRate,
      uptimeMinutes: Math.floor(uptime / 60000)
    };
  }

  /**
   * Adjust hunting strategy based on performance
   */
  public adjustStrategy(): void {
    const stats = this.getStats();
    
    if (stats.consecutiveFailures >= 10) {
      logger.warn(`${this.client.afn}: High failure rate, switching channel`);
      this.client.addItemToQueue({
        name: 'channel',
        priority: YPriority.HIGH,
        args: []
      });
    }
    
    if (stats.estimatedSuccessRate < 50) {
      logger.warn(`${this.client.afn}: Low success rate, taking break`);
      this.client.addItemToQueue({
        name: 'break',
        priority: YPriority.MAX,
        args: ['300000'] // 5 minute break
      });
    }
  }

  /**
   * Reset statistics
   */
  public resetStats(): void {
    this.consecutiveFailures = 0;
    this.lastSuccessTime = Date.now();
    this.totalCatches = 0;
    this.shinyCount = 0;
    logger.info(`${this.client.afn}: Hunt statistics reset`);
  }
}