import { YQueueItemName } from '../types/queue';
import { POKEMEOW_COOLDOWNS } from '../data/cooldowns';
import logger from '../logger';

export interface CooldownEntry {
  command: YQueueItemName;
  expiresAt: number;
}

export class CooldownManager {
  private cooldowns: Map<string, Map<YQueueItemName, number>> = new Map();

  /**
   * Set a cooldown for a specific user and command
   * @param userId User ID
   * @param command Command name
   * @param duration Duration in milliseconds
   */
  public setCooldown(userId: string, command: YQueueItemName, duration: number): void {
    if (!this.cooldowns.has(userId)) {
      this.cooldowns.set(userId, new Map());
    }

    const userCooldowns = this.cooldowns.get(userId)!;
    const expiresAt = Date.now() + duration;
    userCooldowns.set(command, expiresAt);

    logger.debug('Cooldown set', { 
      userId: userId.substring(0, 8) + '...', 
      command, 
      duration: Math.round(duration / 1000) + 's' 
    });
  }

  /**
   * Check if a command is on cooldown for a user
   * @param userId User ID
   * @param command Command name
   * @returns True if on cooldown
   */
  public isOnCooldown(userId: string, command: YQueueItemName): boolean {
    const userCooldowns = this.cooldowns.get(userId);
    if (!userCooldowns) return false;

    const expiresAt = userCooldowns.get(command);
    if (!expiresAt) return false;

    if (Date.now() >= expiresAt) {
      // Cooldown expired, remove it
      userCooldowns.delete(command);
      return false;
    }

    return true;
  }

  /**
   * Get remaining cooldown time in milliseconds
   * @param userId User ID
   * @param command Command name
   * @returns Remaining time in ms, or 0 if not on cooldown
   */
  public getRemainingCooldown(userId: string, command: YQueueItemName): number {
    const userCooldowns = this.cooldowns.get(userId);
    if (!userCooldowns) return 0;

    const expiresAt = userCooldowns.get(command);
    if (!expiresAt) return 0;

    const remaining = expiresAt - Date.now();
    return Math.max(0, remaining);
  }

  /**
   * Set default cooldown for a command (fallback if not parsed from message)
   * @param userId User ID
   * @param command Command name
   */
  public setDefaultCooldown(userId: string, command: YQueueItemName): void {
    const defaultCooldown = POKEMEOW_COOLDOWNS[command];
    if (defaultCooldown) {
      this.setCooldown(userId, command, defaultCooldown);
    }
  }

  /**
   * Get all active cooldowns for a user
   * @param userId User ID
   * @returns Array of cooldown entries
   */
  public getActiveCooldowns(userId: string): CooldownEntry[] {
    const userCooldowns = this.cooldowns.get(userId);
    if (!userCooldowns) return [];

    const active: CooldownEntry[] = [];
    const now = Date.now();

    for (const [command, expiresAt] of userCooldowns.entries()) {
      if (expiresAt > now) {
        active.push({ command, expiresAt });
      } else {
        // Clean up expired cooldowns
        userCooldowns.delete(command);
      }
    }

    return active;
  }

  /**
   * Clear all cooldowns for a user
   * @param userId User ID
   */
  public clearCooldowns(userId: string): void {
    this.cooldowns.delete(userId);
    logger.debug('Cleared all cooldowns for user', { 
      userId: userId.substring(0, 8) + '...' 
    });
  }

  /**
   * Parse cooldown from PokéMeow message format
   * @param message The cooldown message
   * @returns Duration in milliseconds
   */
  public parseCooldownFromMessage(message: string): number {
    // Common PokéMeow cooldown formats:
    // "Please wait 1m 30s before using this command again."
    // "You can use this command again in 45s."
    // "Cooldown: 2h 15m remaining"
    
    const patterns = [
      /(\d+)h\s*(\d+)m\s*(\d+)s/i, // 1h 30m 45s
      /(\d+)h\s*(\d+)m/i,          // 1h 30m
      /(\d+)m\s*(\d+)s/i,          // 30m 45s
      /(\d+)h/i,                   // 1h
      /(\d+)m/i,                   // 30m
      /(\d+)s/i,                   // 45s
    ];

    for (const pattern of patterns) {
      const match = message.match(pattern);
      if (match) {
        let totalMs = 0;
        
        if (pattern.source.includes('h')) {
          const hours = parseInt(match[1]) || 0;
          const minutes = parseInt(match[2]) || 0;
          const seconds = parseInt(match[3]) || 0;
          totalMs = (hours * 3600 + minutes * 60 + seconds) * 1000;
        } else if (pattern.source.includes('m')) {
          const minutes = parseInt(match[1]) || 0;
          const seconds = parseInt(match[2]) || 0;
          totalMs = (minutes * 60 + seconds) * 1000;
        } else {
          const seconds = parseInt(match[1]) || 0;
          totalMs = seconds * 1000;
        }
        
        return totalMs;
      }
    }

    return 0;
  }

  /**
   * Clean up expired cooldowns for all users
   */
  public cleanupExpiredCooldowns(): void {
    const now = Date.now();
    let cleanedCount = 0;

    for (const [userId, userCooldowns] of this.cooldowns.entries()) {
      const keysToDelete: YQueueItemName[] = [];
      
      for (const [command, expiresAt] of userCooldowns.entries()) {
        if (expiresAt <= now) {
          keysToDelete.push(command);
        }
      }

      for (const key of keysToDelete) {
        userCooldowns.delete(key);
        cleanedCount++;
      }

      // Remove user entry if no cooldowns left
      if (userCooldowns.size === 0) {
        this.cooldowns.delete(userId);
      }
    }

    if (cleanedCount > 0) {
      logger.debug(`Cleaned up ${cleanedCount} expired cooldowns`);
    }
  }
}