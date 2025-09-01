// messageParser.ts - Mise à jour pour supporter les œufs

import { EGG_PATTERNS } from '../data/eggPatterns';
import { ResponseType } from '../types/responses';

// Ajout dans la méthode parseEmbed du MessageParser
private parseEggResponse(text: string): PokeMeowResponse | null {
  // Egg hold responses
  if (this.matchesPattern(text, EGG_PATTERNS.hold.success)) {
    const eggData = this.extractEggHoldData(text);
    return {
      type: ResponseType.EGG,
      success: true,
      command: 'egg',
      data: eggData
    };
  }

  if (this.matchesPattern(text, EGG_PATTERNS.hold.failure)) {
    return {
      type: ResponseType.EGG,
      success: false,
      command: 'egg',
      message: text,
      cooldown: this.extractCooldown(text)
    };
  }

  // Egg hatch responses
  if (this.matchesPattern(text, EGG_PATTERNS.hatch.success)) {
    const hatchData = this.extractEggHatchData(text);
    return {
      type: ResponseType.EGG,
      success: true,
      command: 'egg',
      data: hatchData
    };
  }

  if (this.matchesPattern(text, EGG_PATTERNS.hatch.failure)) {
    return {
      type: ResponseType.EGG,
      success: false,
      command: 'egg',
      message: text
    };
  }

  // Egg ready notifications
  if (this.matchesPattern(text, EGG_PATTERNS.notifications.eggReady)) {
    const eggId = this.extractEggId(text);
    return {
      type: ResponseType.EGG_READY,
      success: true,
      data: { eggId }
    };
  }

  return null;
}

/**
 * Extract egg hold data from successful response
 */
private extractEggHoldData(text: string): any {
  const data: any = {};

  // Extract egg ID if present
  const eggIdMatch = text.match(/egg\s*#?(\w+)/i);
  if (eggIdMatch) {
    data.eggId = eggIdMatch[1];
  }

  // Extract incubation time
  const timePatterns = EGG_PATTERNS.hold.incubationTime;
  for (const pattern of timePatterns) {
    const match = text.match(new RegExp(pattern, 'i'));
    if (match) {
      let hours = 0, minutes = 0;
      
      if (match.length >= 3) {
        hours = parseInt(match[1]) || 0;
        minutes = parseInt(match[2]) || 0;
      } else if (match.length === 2) {
        if (pattern.includes('hour')) {
          hours = parseInt(match[1]) || 0;
        } else {
          minutes = parseInt(match[1]) || 0;
        }
      }
      
      data.incubationTime = (hours * 3600 + minutes * 60) * 1000; // Convert to milliseconds
      break;
    }
  }

  // Extract incubator type used
  if (text.includes('super incubator')) {
    data.incubatorUsed = 'super';
  } else if (text.includes('normal incubator') || text.includes('incubator')) {
    data.incubatorUsed = 'normal';
  }

  return data;
}

/**
 * Extract egg hatch data from successful response
 */
private extractEggHatchData(text: string): any {
  const data: any = {};

  // Extract hatched Pokemon
  const pokemonMatch = text.match(/hatched.*?(\w+)(?:\s*\(|$)/i) || 
                       text.match(/(\w+).*hatched/i);
  if (pokemonMatch) {
    data.pokemon = pokemonMatch[1];
  }

  // Extract level
  const levelMatch = text.match(/level\s*(\d+)/i);
  if (levelMatch) {
    data.level = parseInt(levelMatch[1]);
  }

  // Check for shiny
  data.shiny = this.matchesPattern(text, EGG_PATTERNS.hatch.shiny);

  // Extract egg ID if present
  const eggIdMatch = text.match(/egg\s*#?(\w+)/i);
  if (eggIdMatch) {
    data.eggId = eggIdMatch[1];
  }

  return data;
}

/**
 * Extract egg ID from notification
 */
private extractEggId(text: string): string | null {
  const match = text.match(/egg\s*#?(\w+)/i);
  return match ? match[1] : null;
}

// botManager.ts - Mise à jour pour intégrer EggLogic

import { EggLogic } from './commands/egg';

export class BotManager {
  private eggLogic: EggLogic;

  constructor(client: YClient) {
    // ... existing code ...
    this.eggLogic = new EggLogic(client);
  }

  /**
   * Route parsed responses to appropriate handlers
   */
  private async routeResponse(response: any): Promise<void> {
    switch (response.type) {
      // ... existing cases ...

      case 'egg':
        if (response.success) {
          // Determine if this is hold or hatch based on data
          if (response.data.eggId && !response.data.pokemon) {
            // This is a hold response
            this.eggLogic.handleEggHoldResponse(response.data);
          } else if (response.data.pokemon) {
            // This is a hatch response
            this.eggLogic.handleEggHatchResponse(response.data);
          }
        }
        break;

      case 'egg_ready':
        if (response.data.eggId) {
          this.eggLogic.handleEggReadyNotification(response.data.eggId);
        }
        break;
    }
  }

  /**
   * Handle inventory updates - mise à jour pour inclure les œufs
   */
  private async handleInventoryUpdate(inventoryData: any): Promise<void> {
    // ... existing code ...

    // Update egg logic with inventory data
    this.eggLogic.updateInventoryData(inventoryData);

    // Auto-buy incubators if needed
    if (this.client.ac.eggs?.enabled && this.client.ac.shopping?.priorityItems?.includes('incubator')) {
      await this.handleLowIncubators(inventoryData);
    }
  }

  /**
   * Handle low incubators situation
   */
  private async handleLowIncubators(inventoryData: any): Promise<void> {
    const normalIncu = inventoryData