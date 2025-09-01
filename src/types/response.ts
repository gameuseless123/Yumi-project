import { YQueueItemName } from './queue';

/**
 * Types of responses from PokéMeow
 */
export enum ResponseType {
  HUNT = 'hunt',
  FISH = 'fish',
  BATTLE = 'battle',
  INVENTORY = 'inventory',
  SHOP = 'shop',
  COOLDOWN = 'cooldown',
  ERROR = 'error',
  CAPTCHA = 'captcha',
  SUCCESS = 'success'
}

/**
 * Parsed response from PokéMeow
 */
export interface PokeMeowResponse {
  type: ResponseType;
  success: boolean;
  command?: YQueueItemName;
  cooldown?: number; // in milliseconds
  message?: string;
  data?: any;
}

/**
 * Hunt result data
 */
export interface HuntResult {
  pokemon?: string;
  level?: number;
  shiny?: boolean;
  coins?: number;
  items?: string[];
  rarity?: 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary' | 'mythical';
}

/**
 * Fish result data
 */
export interface FishResult {
  pokemon?: string;
  level?: number;
  shiny?: boolean;
  coins?: number;
  items?: string[];
  rod?: 'old' | 'good' | 'super';
}

/**
 * Battle result data
 */
export interface BattleResult {
  victory: boolean;
  xp?: number;
  coins?: number;
  items?: string[];
  opponent?: {
    name: string;
    level: number;
  };
  playerHealth?: number;
  opponentHealth?: number;
}

/**
 * Inventory data structure
 */
export interface InventoryData {
  currencies: {
    pokecoin: number;
    fishcoin: number;
    votecoin?: number;
  };
  pokeballs: {
    pokeball?: number;
    greatball?: number;
    ultraball?: number;
    masterball?: number;
    premierball?: number;
    duskball?: number;
  };
  items: {
    [key: string]: number;
  };
  rods?: {
    oldRod: boolean;
    goodRod: boolean;
    superRod: boolean;
  };
  lures?: {
    pokelure?: number;
    mistylure?: number;
    seaflute?: number;
  };
}

/**
 * Error types from PokéMeow
 */
export enum ErrorType {
  COOLDOWN = 'cooldown',
  NO_POKEBALLS = 'no_pokeballs',
  NO_MONEY = 'no_money',
  INVALID_COMMAND = 'invalid_command',
  CHANNEL_ERROR = 'channel_error',
  RATE_LIMIT = 'rate_limit',
  BOT_OFFLINE = 'bot_offline',
  UNKNOWN = 'unknown'
}