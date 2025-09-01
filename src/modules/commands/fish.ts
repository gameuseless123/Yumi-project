import { YClient } from '../objects/client';
import { YQueueItem, YPriority } from '../types/queue';
import { FishResult, InventoryData } from '../types/responses';
import logger from '../logger';

export class FishLogic {
  private client: YClient;
  private consecutiveFailures: number = 0;
  private lastSuccessTime: number = 0;
  private totalCatches: number = 0;
  private shinyCount: number = 0;
  private currentRod: 'old' | 'good' | 'super' | null = null;

  constructor(client: YClient) {
    this.client = client;
  }

  /**
   * Execute fish command with optimal strategy
   */
  public async executeFish(): Promise<void> {
    try {
      // Check and upgrade rod if needed
      await this.checkAndUpgradeRod();

      // Use fishing items for better results
      await this.useFishingItems();

      // Add fish command to queue
      this.client.addItemToQueue({
        name: 'fish',
        priority: YPriority.FISH,
        args: []
      });

      logger.info(`${this.client.afn}: Fish command queued with ${this.currentRod || 'default'} rod`);

    } catch (error) {
      logger.error(`${this.client.afn}: Error in fish logic`, { error });
    }
  }

  /**
   * Handle successful fishing result
   * @param result Fish result data
   */
  public handleFishSuccess(result: FishResult): void {
    this.consecutiveFailures = 0;
    this.lastSuccessTime = Date.now();
    this.totalCatches++;

    if (result.shiny) {
      this.shinyCount++;
      logger.info(`${this.client.afn}: SHINY FISH CAUGHT!`, { 
        pokemon: result.pokemon, 
        level: result.level,
        rod: result.rod || this.currentRod,
        totalShinies: this.shinyCount 
      });
    } else {
      logger.info(`${this.client.afn}: Fish caught successfully`, { 
        pokemon: result.pokemon, 
        level: result.level,
        rod: result.rod || this.currentRod,
        totalCatches: this.totalCatches 
      });
    }

    // Schedule next fishing
    this.scheduleNextFish();
  }

  /**
   * Handle failed fishing attempt
   */
  public handleFishFailure(): void {
    this.consecutiveFailures++;
    
    logger.debug(`${this.client.afn}: Fishing failed`, { 
      consecutiveFailures: this.consecutiveFailures,
      currentRod: this.currentRod 
    });

    // If many failures, consider changing strategy
    if (this.consecutiveFailures >= 5) {
      logger.warn(`${this.client.afn}: Multiple fishing failures, checking equipment`);
      this.client.addItemToQueue({
        name: 'inventory',
        priority: YPriority.HIGH,
        args: []
      });
    }

    // Schedule next fishing with adjusted timing
    this.scheduleNextFish(true);
  }

  /**
   * Schedule the next fishing command
   * @param isFailure Whether this is after a failure
   */
  private scheduleNextFish(isFailure: boolean = false): void {
    let delay = 32000; // Base 32 seconds

    // Add extra delay for failures
    if (isFailure) {
      delay += Math.random() * 8000; // Add 0-8 seconds
    }

    // Add delay for consecutive failures
    if (this.consecutiveFailures > 0) {
      delay += this.consecutiveFailures * 3000; // +3s per failure
    }

    // Consider time of day for optimal fishing
    const hour = new Date().getHours();
    if (hour >= 22 || hour <= 6) {
      // Night fishing might be better
      delay *= 0.9; // 10% faster
    }

    setTimeout(() => {
      if (!this.client.q.exit && !this.client.q.captcha) {
        this.executeFish();
      }
    }, delay);
  }

  /**
   * Check current rod and upgrade if possible
   */
  private async checkAndUpgradeRod(): Promise<void> {
    // This would parse inventory to check available rods
    // For now, assume we start with old rod and can upgrade
    
    if (!this.currentRod) {
      this.currentRod = 'old'; // Default starting rod
    }

    // Logic to upgrade rod based on coins and level
    const stats = this.getStats();
    
    if (stats.totalCatches >= 50 && this.currentRod === 'old') {
      logger.info(`${this.client.afn}: Considering upgrade to Good Rod`);
      this.attemptRodUpgrade('good');
    } else if (stats.totalCatches >= 200 && this.currentRod === 'good') {
      logger.info(`${this.client.afn}: Considering upgrade to Super Rod`);
      this.attemptRodUpgrade('super');
    }
  }

  /**
   * Attempt to upgrade fishing rod
   * @param rodType Rod to upgrade to
   */
  private attemptRodUpgrade(rodType: 'good' | 'super'): void {
    const shopArgs = [];
    
    if (rodType === 'good') {
      shopArgs.push('goodrod');
    } else if (rodType === 'super') {
      shopArgs.push('superrod');
    }

    this.client.addItemToQueue({
      name: 'shop',
      priority: YPriority.MAX,
      args: shopArgs
    });

    // Check if purchase was successful
    setTimeout(() => {
      this.client.addItemToQueue({
        name: 'inventory',
        priority: YPriority.HIGH,
        args: []
      });
    }, 3000);
  }

  /**
   * Use fishing items like lures for better results
   */
  private async useFishingItems(): Promise<void> {
    // Use lures strategically during good fishing periods
    const hour = new Date().getHours();
    const isGoodTime = (hour >= 18 && hour <= 22) || (hour >= 6 && hour <= 8);
    
    if (isGoodTime && this.consecutiveFailures <= 2) {
      // Good time to fish and recent success - consider using lures
      logger.debug(`${this.client.afn}: Good fishing conditions, considering lures`);
      
      // Could add logic to use pokelure, mistylure, or seaflute
      // This would require parsing inventory first
    }
  }

  /**
   * Analyze fishing patterns and optimize timing
   */
  public optimizeFishingTiming(): void {
    const stats = this.getStats();
    const currentHour = new Date().getHours();
    
    // If success rate is low during current hour, suggest time change
    if (stats.estimatedSuccessRate < 40) {
      logger.info(`${this.client.afn}: Low fishing success rate at hour ${currentHour}`);
      
      // Wait for better time
      const betterHours = [6, 7, 8, 18, 19, 20, 21, 22]; // Typically better times
      const nextBetterHour = betterHours.find(h => h > currentHour) || betterHours[0];
      
      if (nextBetterHour !== currentHour) {
        const hoursToWait = nextBetterHour > currentHour ? 
          nextBetterHour - currentHour : 
          24 - currentHour + nextBetterHour;
        
        logger.info(`${this.client.afn}: Waiting ${hoursToWait}h for better fishing time`);
        
        // Add break and resume later
        this.client.addItemToQueue({
          name: 'break',
          priority: YPriority.LOW,
          args: [String(hoursToWait * 3600000)]
        });
      }
    }
  }

  /**
   * Get fishing statistics
   */
  public getStats(): any {
    const successRate = this.consecutiveFailures === 0 ? 100 : 
      Math.max(0, 100 - (this.consecutiveFailures * 8));

    return {
      totalCatches: this.totalCatches,
      shinyCount: this.shinyCount,
      consecutiveFailures: this.consecutiveFailures,
      lastSuccessTime: this.lastSuccessTime,
      currentRod: this.currentRod,
      estimatedSuccessRate: successRate,
      shinyRate: this.totalCatches > 0 ? (this.shinyCount / this.totalCatches * 100) : 0
    };
  }

  /**
   * Update inventory data (called after inventory check)
   * @param inventory Current inventory data
   */
  public updateInventoryData(inventory: InventoryData): void {
    // Update rod information
    if (inventory.rods) {
      if (inventory.rods.superRod) {
        this.currentRod = 'super';
      } else if (inventory.rods.goodRod) {
        this.currentRod = 'good';
      } else if (inventory.rods.oldRod) {
        this.currentRod = 'old';
      }
    }

    logger.debug(`${this.client.afn}: Updated fishing inventory`, {
      currentRod: this.currentRod,
      lures: inventory.lures
    });
  }

  /**
   * Plan fishing session based on available time and resources
   * @param duration Session duration in minutes
   */
  public planFishingSession(duration: number): void {
    const sessionEnd = Date.now() + (duration * 60000);
    const estimatedCommands = Math.floor(duration * 60 / 35); // ~35s per command

    logger.info(`${this.client.afn}: Planning fishing session`, {
      duration: `${duration} minutes`,
      estimatedCommands,
      currentRod: this.currentRod
    });

    // Schedule session end
    setTimeout(() => {
      this.client.addItemToQueue({
        name: 'break',
        priority: YPriority.MAX,
        args: ['fishing_session_complete']
      });
    }, duration * 60000);
  }

  /**
   * Emergency fishing stop (if issues detected)
   */
  public emergencyStop(): void {
    logger.warn(`${this.client.afn}: Emergency fishing stop activated`);
    this.client.q.removeItemsByName('fish');
    this.consecutiveFailures = 0;
  }
}