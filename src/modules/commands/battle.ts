import { YClient } from '../objects/client';
import { YQueueItem, YPriority } from '../types/queue';
import { BattleResult } from '../types/responses';
import logger from '../logger';

export class BattleLogic {
  private client: YClient;
  private consecutiveDefeats: number = 0;
  private totalBattles: number = 0;
  private victories: number = 0;
  private currentHealth: number = 100;
  private isInBattle: boolean = false;

  constructor(client: YClient) {
    this.client = client;
  }

  /**
   * Execute battle command with intelligent opponent selection
   */
  public async executeBattle(): Promise<void> {
    try {
      // Check if we should battle based on health and settings
      if (!this.shouldBattle()) {
        logger.debug(`${this.client.afn}: Skipping battle - conditions not met`);
        this.scheduleBattleCheck();
        return;
      }

      // Select opponent based on configuration and strategy
      const opponent = this.selectOpponent();
      
      // Add battle command to queue
      this.client.addItemToQueue({
        name: 'battle',
        priority: YPriority.BATTLE,
        args: opponent ? [opponent] : []
      });

      this.isInBattle = true;
      logger.info(`${this.client.afn}: Battle queued`, { 
        opponent: opponent || 'random',
        health: this.currentHealth 
      });

    } catch (error) {
      logger.error(`${this.client.afn}: Error in battle logic`, { error });
    }
  }

  /**
   * Handle battle result
   * @param result Battle result data
   */
  public handleBattleResult(result: BattleResult): void {
    this.isInBattle = false;
    this.totalBattles++;

    if (result.victory) {
      this.victories++;
      this.consecutiveDefeats = 0;
      
      logger.info(`${this.client.afn}: Battle won!`, {
        opponent: result.opponent?.name,
        xp: result.xp,
        coins: result.coins,
        winRate: Math.round((this.victories / this.totalBattles) * 100)
      });

      // Update health if provided
      if (result.playerHealth !== undefined) {
        this.currentHealth = result.playerHealth;
      }

    } else {
      this.consecutiveDefeats++;
      
      logger.info(`${this.client.afn}: Battle lost`, {
        opponent: result.opponent?.name,
        consecutiveDefeats: this.consecutiveDefeats
      });

      // Update health
      if (result.playerHealth !== undefined) {
        this.currentHealth = result.playerHealth;
      } else {
        // Estimate health loss
        this.currentHealth = Math.max(0, this.currentHealth - 20);
      }
    }

    // Check if we need healing or should stop battling
    this.checkBattleStrategy();

    // Schedule next battle
    this.scheduleNextBattle();
  }

  /**
   * Check if we should battle based on current conditions
   */
  private shouldBattle(): boolean {
    // Check health threshold
    const minHealth = this.client.ac.autoForfeit.health || 20;
    if (this.currentHealth <= minHealth) {
      logger.debug(`${this.client.afn}: Health too low for battle`, { 
        current: this.currentHealth, 
        minimum: minHealth 
      });
      return false;
    }

    // Check consecutive defeats
    if (this.consecutiveDefeats >= 5) {
      logger.debug(`${this.client.afn}: Too many consecutive defeats`, { 
        defeats: this.consecutiveDefeats 
      });
      return false;
    }

    // Check if auto-forfeit is enabled and conditions met
    if (this.client.ac.autoForfeit._on) {
      const healthPercent = (this.currentHealth / 100) * 100;
      if (healthPercent <= this.client.ac.autoForfeit.healthPercentage) {
        logger.debug(`${this.client.afn}: Health percentage too low`, { 
          currentPercent: healthPercent, 
          threshold: this.client.ac.autoForfeit.healthPercentage 
        });
        return false;
      }
    }

    return true;
  }

  /**
   * Select optimal opponent based on configuration and strategy
   */
  private selectOpponent(): string | null {
    const mode = this.client.ac.mode.mode;
    const ids = this.client.ac.mode.ids;

    if (mode === 'npc') {
      // Battle NPCs
      if (this.client.ac.mode.npcLeague) {
        return 'league'; // Battle gym leaders/elite four
      }
      return null; // Random NPC battle
    }

    if (mode === 'pvp' && ids.length > 0) {
      // Battle specific players
      if (this.client.ac.mode.randomId) {
        // Select random player from list
        const randomId = ids[Math.floor(Math.random() * ids.length)];
        return randomId;
      } else {
        // Battle first player in list
        return ids[0];
      }
    }

    return null; // Default battle
  }

  /**
   * Check and adjust battle strategy based on performance
   */
  private checkBattleStrategy(): void {
    // If health is low, consider healing
    if (this.currentHealth <= 30) {
      logger.info(`${this.client.afn}: Low health, attempting to heal`);
      this.attemptHealing();
    }

    // If too many defeats, consider switching opponents or taking break
    if (this.consecutiveDefeats >= 3) {
      logger.warn(`${this.client.afn}: Multiple defeats, adjusting strategy`);
      
      if (this.client.ac.mode.mode === 'pvp' && this.client.ac.mode.ids.length > 1) {
        // Switch to different opponent
        this.rotateOpponent();
      } else {
        // Take a break from battling
        this.client.addItemToQueue({
          name: 'break',
          priority: YPriority.HIGH,
          args: ['180000'] // 3 minute break
        });
      }
    }
  }

  /**
   * Attempt to heal Pokemon
   */
  private attemptHealing(): void {
    // Add healing logic - could use items or visit Pokemon Center
    this.client.addItemToQueue({
      name: 'cmd',
      priority: YPriority.MAX,
      args: [';heal'] // Assuming heal command exists
    });

    // Check health after healing
    setTimeout(() => {
      this.client.addItemToQueue({
        name: 'inventory',
        priority: YPriority.HIGH,
        args: []
      });
    }, 3000);
  }

  /**
   * Rotate to different opponent if available
   */
  private rotateOpponent(): void {
    if (this.client.ac.mode.ids.length > 1) {
      // Move current opponent to end of list
      const currentOpponents = [...this.client.ac.mode.ids];
      const newFirst = currentOpponents.splice(1, 1)[0];
      this.client.ac.mode.ids = [newFirst, ...currentOpponents];
      
      logger.info(`${this.client.afn}: Rotated to new opponent`, { 
        newOpponent: newFirst 
      });
    }
  }

  /**
   * Schedule next battle
   */
  private scheduleNextBattle(): void {
    let delay = 18000; // Base 18 seconds

    // Add extra delay for defeats
    if (this.consecutiveDefeats > 0) {
      delay += this.consecutiveDefeats * 5000; // +5s per defeat
    }

    // Add random variance
    delay += Math.random() * 7000; // 0-7 seconds

    setTimeout(() => {
      if (!this.client.q.exit && !this.client.q.captcha && this.shouldBattle()) {
        this.executeBattle();
      } else {
        // Check again later if conditions not met
        this.scheduleBattleCheck();
      }
    }, delay);
  }

  /**
   * Schedule a battle condition check
   */
  private scheduleBattleCheck(): void {
    setTimeout(() => {
      if (!this.client.q.exit && !this.client.q.captcha) {
        this.executeBattle();
      }
    }, 60000); // Check again in 1 minute
  }

  /**
   * Update health from external source (like inventory parsing)
   * @param health New health value
   */
  public updateHealth(health: number): void {
    this.currentHealth = Math.max(0, Math.min(100, health));
    logger.debug(`${this.client.afn}: Health updated`, { health: this.currentHealth });
  }

  /**
   * Get battle statistics
   */
  public getStats(): any {
    const winRate = this.totalBattles > 0 ? (this.victories / this.totalBattles * 100) : 0;

    return {
      totalBattles: this.totalBattles,
      victories: this.victories,
      defeats: this.totalBattles - this.victories,
      winRate: Math.round(winRate),
      consecutiveDefeats: this.consecutiveDefeats,
      currentHealth: this.currentHealth,
      isInBattle: this.isInBattle
    };
  }

  /**
   * Reset battle statistics
   */
  public resetStats(): void {
    this.consecutiveDefeats = 0;
    this.totalBattles = 0;
    this.victories = 0;
    this.currentHealth = 100;
    this.isInBattle = false;
    logger.info(`${this.client.afn}: Battle statistics reset`);
  }
}