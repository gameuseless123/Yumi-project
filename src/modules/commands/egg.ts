import { YClient } from '../objects/client';
import { YQueueItem, YPriority } from '../types/queue';
import { EggResult, EggStatus } from '../types/responses';
import logger from '../logger';

export interface IncubatedEgg {
  id: string;
  startTime: number;
  expectedHatchTime: number;
  incubatorType: 'normal' | 'super';
  isReady: boolean;
}

export class EggLogic {
  private client: YClient;
  private incubatedEggs: Map<string, IncubatedEgg> = new Map();
  private availableEggs: number = 0;
  private availableIncubators: {
    normal: number;
    super: number;
  } = { normal: 0, super: 0 };
  
  private totalEggsHatched: number = 0;
  private shinyHatches: number = 0;
  private checkInterval: NodeJS.Timeout | null = null;

  constructor(client: YClient) {
    this.client = client;
    this.startEggMonitoring();
  }

  /**
   * Execute egg command - hold or hatch based on context
   */
  public async executeEggCommand(): Promise<void> {
    try {
      // Check if we have eggs ready to hatch first
      const readyEggs = this.getReadyEggs();
      if (readyEggs.length > 0) {
        await this.hatchReadyEggs();
        return;
      }

      // Otherwise try to incubate new eggs
      if (this.canIncubateNewEgg()) {
        await this.incubateNewEgg();
      } else {
        logger.debug(`${this.client.afn}: No eggs to incubate or incubators available`);
      }

    } catch (error) {
      logger.error(`${this.client.afn}: Error in egg logic`, { error });
    }
  }

  /**
   * Handle egg hold command response
   */
  public handleEggHoldResponse(result: EggResult): void {
    if (result.success && result.eggId) {
      const incubatedEgg: IncubatedEgg = {
        id: result.eggId,
        startTime: Date.now(),
        expectedHatchTime: Date.now() + (result.incubationTime || 3600000), // Default 1 hour
        incubatorType: result.incubatorUsed || 'normal',
        isReady: false
      };

      this.incubatedEggs.set(result.eggId, incubatedEgg);
      
      logger.info(`${this.client.afn}: Egg incubation started`, {
        eggId: result.eggId,
        incubator: result.incubatorUsed,
        hatchTime: new Date(incubatedEgg.expectedHatchTime).toLocaleTimeString()
      });

      // Schedule next egg check
      this.scheduleNextEggCheck();

    } else {
      logger.warn(`${this.client.afn}: Egg hold failed`, { 
        reason: result.message 
      });
      
      // Retry later if we have eggs and incubators
      if (result.message?.includes('no eggs')) {
        this.availableEggs = 0;
      } else if (result.message?.includes('incubator')) {
        this.updateIncubatorCount(result);
      }
    }
  }

  /**
   * Handle egg hatch command response
   */
  public handleEggHatchResponse(result: EggResult): void {
    if (result.success && result.eggId) {
      // Remove from incubated eggs
      this.incubatedEggs.delete(result.eggId);
      this.totalEggsHatched++;

      if (result.pokemon) {
        if (result.shiny) {
          this.shinyHatches++;
          logger.info(`${this.client.afn}: SHINY EGG HATCHED!`, {
            pokemon: result.pokemon,
            level: result.level,
            totalShinies: this.shinyHatches
          });

          // Notify if enabled
          if (this.client.ac.notifications?.eggHatch) {
            this.notifyShinyHatch(result.pokemon, result.level || 1);
          }
        } else {
          logger.info(`${this.client.afn}: Egg hatched successfully`, {
            pokemon: result.pokemon,
            level: result.level,
            totalHatched: this.totalEggsHatched
          });
        }
      }

      // Try to incubate another egg immediately
      setTimeout(() => {
        if (this.canIncubateNewEgg()) {
          this.executeEggCommand();
        }
      }, 2000);

    } else {
      logger.warn(`${this.client.afn}: Egg hatch failed`, { 
        eggId: result.eggId,
        reason: result.message 
      });
    }
  }

  /**
   * Handle egg readiness notification from PokéMeow
   */
  public handleEggReadyNotification(eggId: string): void {
    const egg = this.incubatedEggs.get(eggId);
    if (egg) {
      egg.isReady = true;
      logger.info(`${this.client.afn}: Egg is ready to hatch`, { eggId });

      // Immediately queue hatch command
      this.client.addItemToQueue({
        name: 'egg',
        priority: YPriority.EGG,
        args: ['hatch']
      });
    }
  }

  /**
   * Start monitoring egg status
   */
  private startEggMonitoring(): void {
    // Check every 5 minutes for eggs ready to hatch
    this.checkInterval = setInterval(() => {
      this.checkEggStatus();
    }, 300000);

    logger.debug(`${this.client.afn}: Egg monitoring started`);
  }

  /**
   * Check current egg status and handle ready eggs
   */
  private checkEggStatus(): void {
    const now = Date.now();
    const readyEggs: string[] = [];

    for (const [eggId, egg] of this.incubatedEggs.entries()) {
      if (!egg.isReady && now >= egg.expectedHatchTime) {
        egg.isReady = true;
        readyEggs.push(eggId);
      }
    }

    if (readyEggs.length > 0) {
      logger.info(`${this.client.afn}: ${readyEggs.length} eggs are ready to hatch`);
      
      // Queue hatch commands
      readyEggs.forEach(() => {
        this.client.addItemToQueue({
          name: 'egg',
          priority: YPriority.EGG,
          args: ['hatch']
        });
      });
    }
  }

  /**
   * Check if we can incubate a new egg
   */
  private canIncubateNewEgg(): boolean {
    if (this.availableEggs <= 0) return false;
    
    const totalIncubating = this.incubatedEggs.size;
    const maxIncubators = this.client.ac.eggs?.maxIncubators || 1;
    
    if (totalIncubating >= maxIncubators) return false;

    // Check if we have available incubators
    return this.availableIncubators.normal > 0 || this.availableIncubators.super > 0;
  }

  /**
   * Incubate a new egg
   */
  private async incubateNewEgg(): Promise<void> {
    const preferredIncubator = this.client.ac.eggs?.preferredIncubator || 'normal';
    
    // Use preferred incubator if available, otherwise use any available
    let incubatorArgs: string[] = [];
    
    if (preferredIncubator === 'super' && this.availableIncubators.super > 0) {
      incubatorArgs = ['hold', 'super'];
    } else if (this.availableIncubators.normal > 0) {
      incubatorArgs = ['hold', 'normal'];
    } else if (this.availableIncubators.super > 0) {
      incubatorArgs = ['hold', 'super'];
    } else {
      incubatorArgs = ['hold']; // Let PokéMeow decide
    }

    this.client.addItemToQueue({
      name: 'egg',
      priority: YPriority.EGG,
      args: incubatorArgs
    });

    logger.info(`${this.client.afn}: Queued egg incubation`, { 
      args: incubatorArgs 
    });
  }

  /**
   * Hatch all ready eggs
   */
  private async hatchReadyEggs(): Promise<void> {
    const readyEggs = this.getReadyEggs();
    
    readyEggs.forEach(egg => {
      this.client.addItemToQueue({
        name: 'egg',
        priority: YPriority.EGG,
        args: ['hatch']
      });
    });

    logger.info(`${this.client.afn}: Queued ${readyEggs.length} egg hatches`);
  }

  /**
   * Get eggs that are ready to hatch
   */
  private getReadyEggs(): IncubatedEgg[] {
    return Array.from(this.incubatedEggs.values()).filter(egg => egg.isReady);
  }

  /**
   * Schedule next egg-related action
   */
  private scheduleNextEggCheck(): void {
    if (!this.client.ac.eggs?.enabled) return;

    // Find the next egg that will be ready
    const nextEgg = Array.from(this.incubatedEggs.values())
      .filter(egg => !egg.isReady)
      .sort((a, b) => a.expectedHatchTime - b.expectedHatchTime)[0];

    if (nextEgg) {
      const timeUntilReady = nextEgg.expectedHatchTime - Date.now();
      
      // Check a bit before expected time
      const checkTime = Math.max(60000, timeUntilReady - 30000); // Check 30s early, min 1 minute
      
      setTimeout(() => {
        if (!this.client.q.exit && !this.client.q.captcha) {
          this.executeEggCommand();
        }
      }, checkTime);

      logger.debug(`${this.client.afn}: Next egg check scheduled in ${Math.round(checkTime / 60000)} minutes`);
    }
  }

  /**
   * Update inventory data related to eggs
   */
  public updateInventoryData(inventoryData: any): void {
    // Update available eggs count
    if (inventoryData.eggItems?.egg !== undefined) {
      this.availableEggs = inventoryData.eggItems.egg;
    }

    // Update incubator counts
    if (inventoryData.eggItems?.nIncu !== undefined) {
      this.availableIncubators.normal = inventoryData.eggItems.nIncu;
    }
    if (inventoryData.eggItems?.sIncu !== undefined) {
      this.availableIncubators.super = inventoryData.eggItems.sIncu;
    }

    logger.debug(`${this.client.afn}: Updated egg inventory`, {
      eggs: this.availableEggs,
      incubators: this.availableIncubators
    });

    // Try to incubate if we have resources and space
    if (this.canIncubateNewEgg()) {
      setTimeout(() => this.executeEggCommand(), 3000);
    }
  }

  /**
   * Update incubator count from response
   */
  private updateIncubatorCount(result: EggResult): void {
    if (result.message?.includes('normal incubator')) {
      this.availableIncubators.normal = 0;
    } else if (result.message?.includes('super incubator')) {
      this.availableIncubators.super = 0;
    }
  }

  /**
   * Get egg statistics
   */
  public getStats(): any {
    const incubatingCount = this.incubatedEggs.size;
    const readyCount = this.getReadyEggs().length;
    
    return {
      totalEggsHatched: this.totalEggsHatched,
      shinyHatches: this.shinyHatches,
      shinyRate: this.totalEggsHatched > 0 ? (this.shinyHatches / this.totalEggsHatched * 100) : 0,
      currentlyIncubating: incubatingCount,
      readyToHatch: readyCount,
      availableEggs: this.availableEggs,
      availableIncubators: this.availableIncubators
    };
  }

  /**
   * Notify about shiny hatch
   */
  private notifyShinyHatch(pokemon: string, level: number): void {
    logger.info(`🌟 NOTIFICATION: Shiny ${pokemon} (Level ${level}) hatched from egg! 🌟`);
    // Could be extended to send Discord DM, webhook, etc.
  }

  /**
   * Emergency stop egg operations
   */
  public emergencyStop(): void {
    if (this.checkInterval) {
      clearInterval(this.checkInterval);
      this.checkInterval = null;
    }
    
    logger.warn(`${this.client.afn}: Egg operations stopped`);
  }

  /**
   * Resume egg operations
   */
  public resume(): void {
    if (!this.checkInterval) {
      this.startEggMonitoring();
      
      // Check current status immediately
      setTimeout(() => this.executeEggCommand(), 1000);
    }
  }
}