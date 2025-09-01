import { Message } from 'discord.js-selfbot-v13';
import { YQueueItemName } from '../types/queue';
import { PokeMeowResponse, ResponseType } from '../types/responses';
import { POKEMEOW_PATTERNS } from '../data/responses';
import logger from '../logger';

export class MessageParser {
  private cooldownManager: any;

  constructor() {
    // Import cooldown manager to parse cooldown times
    import('./cooldownManager').then(module => {
      this.cooldownManager = new module.CooldownManager();
    });
  }

  /**
   * Parse a message from PokéMeow bot
   * @param message Discord message
   * @returns Parsed response or null if not relevant
   */
  public parseMessage(message: Message): PokeMeowResponse | null {
    const content = message.content.toLowerCase();
    const embeds = message.embeds;
    
    // Check embeds first (most PokéMeow responses are embeds)
    if (embeds && embeds.length > 0) {
      return this.parseEmbed(embeds[0]);
    }

    // Check plain text messages
    return this.parseTextMessage(content);
  }

  /**
   * Parse embed message
   */
  private parseEmbed(embed: any): PokeMeowResponse | null {
    const title = embed.title?.toLowerCase() || '';
    const description = embed.description?.toLowerCase() || '';
    const text = title + ' ' + description;

    // Hunt responses
    if (this.matchesPattern(text, POKEMEOW_PATTERNS.hunt.success)) {
      return {
        type: ResponseType.HUNT,
        success: true,
        command: 'hunt',
        data: this.extractHuntData(text)
      };
    }

    if (this.matchesPattern(text, POKEMEOW_PATTERNS.hunt.failure)) {
      return {
        type: ResponseType.HUNT,
        success: false,
        command: 'hunt',
        cooldown: this.extractCooldown(text)
      };
    }

    // Fish responses
    if (this.matchesPattern(text, POKEMEOW_PATTERNS.fish.success)) {
      return {
        type: ResponseType.FISH,
        success: true,
        command: 'fish',
        data: this.extractFishData(text)
      };
    }

    if (this.matchesPattern(text, POKEMEOW_PATTERNS.fish.failure)) {
      return {
        type: ResponseType.FISH,
        success: false,
        command: 'fish',
        cooldown: this.extractCooldown(text)
      };
    }

    // Battle responses
    if (this.matchesPattern(text, POKEMEOW_PATTERNS.battle.victory)) {
      return {
        type: ResponseType.BATTLE,
        success: true,
        command: 'battle',
        data: this.extractBattleData(text)
      };
    }

    if (this.matchesPattern(text, POKEMEOW_PATTERNS.battle.defeat)) {
      return {
        type: ResponseType.BATTLE,
        success: false,
        command: 'battle',
        data: this.extractBattleData(text)
      };
    }

    // Inventory responses
    if (this.matchesPattern(text, POKEMEOW_PATTERNS.inventory.display)) {
      return {
        type: ResponseType.INVENTORY,
        success: true,
        command: 'inventory',
        data: this.extractInventoryData(text)
      };
    }

    // Cooldown messages
    if (this.matchesPattern(text, POKEMEOW_PATTERNS.cooldown.general)) {
      return {
        type: ResponseType.COOLDOWN,
        success: false,
        cooldown: this.extractCooldown(text),
        command: this.guessCommandFromCooldown(text)
      };
    }

    // Error messages
    if (this.matchesPattern(text, POKEMEOW_PATTERNS.error.general)) {
      return {
        type: ResponseType.ERROR,
        success: false,
        message: text
      };
    }

    return null;
  }

  /**
   * Parse plain text message
   */
  private parseTextMessage(content: string): PokeMeowResponse | null {
    // Handle simple text responses
    if (this.matchesPattern(content, POKEMEOW_PATTERNS.cooldown.general)) {
      return {
        type: ResponseType.COOLDOWN,
        success: false,
        cooldown: this.extractCooldown(content),
        command: this.guessCommandFromCooldown(content)
      };
    }

    return null;
  }

  /**
   * Check if text matches any pattern in an array
   */
  private matchesPattern(text: string, patterns: string[]): boolean {
    return patterns.some(pattern => {
      const regex = new RegExp(pattern, 'i');
      return regex.test(text);
    });
  }

  /**
   * Extract cooldown duration from message
   */
  private extractCooldown(text: string): number {
    if (this.cooldownManager) {
      return this.cooldownManager.parseCooldownFromMessage(text);
    }

    // Fallback parsing
    const patterns = [
      /(\d+)\s*h(?:our)?s?\s*(\d+)\s*m(?:inute)?s?\s*(\d+)\s*s(?:econd)?s?/i,
      /(\d+)\s*h(?:our)?s?\s*(\d+)\s*m(?:inute)?s?/i,
      /(\d+)\s*m(?:inute)?s?\s*(\d+)\s*s(?:econd)?s?/i,
      /(\d+)\s*h(?:our)?s?/i,
      /(\d+)\s*m(?:inute)?s?/i,
      /(\d+)\s*s(?:econd)?s?/i,
    ];

    for (const pattern of patterns) {
      const match = text.match(pattern);
      if (match) {
        let totalMs = 0;
        
        if (match.length === 4) { // h m s
          totalMs = (parseInt(match[1]) * 3600 + parseInt(match[2]) * 60 + parseInt(match[3])) * 1000;
        } else if (match.length === 3) { // h m or m s
          if (pattern.source.includes('h')) {
            totalMs = (parseInt(match[1]) * 3600 + parseInt(match[2]) * 60) * 1000;
          } else {
            totalMs = (parseInt(match[1]) * 60 + parseInt(match[2])) * 1000;
          }
        } else if (match.length === 2) { // single unit
          if (pattern.source.includes('h')) {
            totalMs = parseInt(match[1]) * 3600 * 1000;
          } else if (pattern.source.includes('m')) {
            totalMs = parseInt(match[1]) * 60 * 1000;
          } else {
            totalMs = parseInt(match[1]) * 1000;
          }
        }
        
        return totalMs;
      }
    }

    return 0;
  }

  /**
   * Extract hunt result data
   */
  private extractHuntData(text: string): any {
    const data: any = {};

    // Extract caught Pokémon
    const pokemonMatch = text.match(/caught (?:a |an )?(\w+)/i);
    if (pokemonMatch) {
      data.pokemon = pokemonMatch[1];
    }

    // Extract level
    const levelMatch = text.match(/level (\d+)/i);
    if (levelMatch) {
      data.level = parseInt(levelMatch[1]);
    }

    // Extract shiny status
    data.shiny = text.includes('shiny') || text.includes('✨');

    // Extract rewards (coins, items, etc.)
    const coinMatch = text.match /(\d+)\s*(?:pokecoins?|coins?)/i);
    if (coinMatch) {
      data.coins = parseInt(coinMatch[1]);
    }

    return data;
  }

  /**
   * Extract fish result data
   */
  private extractFishData(text: string): any {
    const data: any = {};

    // Similar to hunt data extraction
    const pokemonMatch = text.match(/caught (?:a |an )?(\w+)/i);
    if (pokemonMatch) {
      data.pokemon = pokemonMatch[1];
    }

    const levelMatch = text.match(/level (\d+)/i);
    if (levelMatch) {
      data.level = parseInt(levelMatch[1]);
    }

    data.shiny = text.includes('shiny') || text.includes('✨');

    return data;
  }

  /**
   * Extract battle result data
   */
  private extractBattleData(text: string): any {
    const data: any = {};

    // Extract XP gained
    const xpMatch = text.match(/(\d+)\s*(?:xp|exp|experience)/i);
    if (xpMatch) {
      data.xp = parseInt(xpMatch[1]);
    }

    // Extract coins earned
    const coinMatch = text.match(/(\d+)\s*(?:pokecoins?|coins?)/i);
    if (coinMatch) {
      data.coins = parseInt(coinMatch[1]);
    }

    return data;
  }

  /**
   * Extract inventory data
   */
  private extractInventoryData(text: string): any {
    const data: any = {
      pokeballs: {},
      items: {},
      currencies: {}
    };

    // Parse pokeballs
    const pokeballMatches = text.matchAll(/(\w+(?:\s+ball)?)\s*[:\-]\s*(\d+)/gi);
    for (const match of pokeballMatches) {
      const item = match[1].toLowerCase().replace(/\s+/g, '');
      const count = parseInt(match[2]);
      
      if (item.includes('ball')) {
        data.pokeballs[item] = count;
      } else {
        data.items[item] = count;
      }
    }

    // Parse currencies
    const coinMatch = text.match(/(\d+)\s*(?:pokecoins?|coins?)/i);
    if (coinMatch) {
      data.currencies.pokecoin = parseInt(coinMatch[1]);
    }

    return data;
  }

  /**
   * Guess which command caused a cooldown based on message content
   */
  private guessCommandFromCooldown(text: string): YQueueItemName | undefined {
    if (text.includes('hunt') || text.includes('catch')) return 'hunt';
    if (text.includes('fish')) return 'fish';
    if (text.includes('battle') || text.includes('fight')) return 'battle';
    if (text.includes('inventory') || text.includes('bag')) return 'inventory';
    
    return undefined;
  }
}