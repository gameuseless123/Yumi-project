// types/egg.ts - Types pour le système d'œufs

/**
 * Egg operation result
 */
export interface EggResult {
  success: boolean;
  eggId?: string;
  pokemon?: string;
  level?: number;
  shiny?: boolean;
  incubatorUsed?: 'normal' | 'super';
  incubationTime?: number; // in milliseconds
  message?: string;
}

/**
 * Egg status information
 */
export enum EggStatus {
  AVAILABLE = 'available',
  INCUBATING = 'incubating',
  READY_TO_HATCH = 'ready_to_hatch',
  HATCHED = 'hatched'
}

/**
 * Incubator types
 */
export enum IncubatorType {
  NORMAL = 'normal',
  SUPER = 'super'
}

// data/eggPatterns.ts - Patterns pour reconnaître les réponses d'œufs

export const EGG_PATTERNS = {
  hold: {
    success: [
      'egg.*incubating',
      'placed.*egg.*incubator',
      'incubation.*started',
      'egg.*will hatch in',
      'your egg is now incubating'
    ],
    failure: [
      'no eggs.*available',
      'no.*incubators.*available',
      'all incubators.*busy',
      'need.*incubator',
      'don\'t have.*egg'
    ],
    incubationTime: [
      'will hatch in.*([0-9]+).*hours?.*([0-9]+).*minutes?',
      'will hatch in.*([0-9]+).*minutes?',
      'hatch.*([0-9]+)h.*([0-9]+)m',
      'ready in.*([0-9]+).*hours?'
    ]
  },
  
  hatch: {
    success: [
      'egg.*hatched',
      'congratulations.*hatched',
      'your.*egg.*has hatched',
      'hatched into',
      'emerged from.*egg'
    ],
    failure: [
      'no.*eggs.*ready',
      'egg.*not.*ready',
      'still incubating',
      'wait.*more time'
    ],
    shiny: [
      'shiny',
      '✨',
      'sparkle',
      'golden'
    ]
  },

  notifications: {
    eggReady: [
      'egg.*ready.*hatch',
      'your egg.*ready',
      'incubation.*complete',
      'egg.*finished.*incubating',
      'time to hatch.*egg'
    ]
  }
};

// Mise à jour des cooldowns pour les œufs
export const EGG_COOLDOWNS = {
  hold: 2000,    // 2 seconds between hold commands
  hatch: 1000,   // 1 second between hatch commands
  check: 5000    // 5 seconds between status checks
};

// Mise à jour du buildCommand dans queue.ts pour supporter les œufs
export function buildEggCommand(args: string[]): string {
  const COMMAND_PREFIX = ';';
  
  if (args.length === 0) {
    return COMMAND_PREFIX + 'egg';
  }
  
  const action = args[0].toLowerCase();
  
  switch (action) {
    case 'hold':
      if (args.length > 1) {
        // ;egg hold [incubator_type]
        return COMMAND_PREFIX + 'egg hold ' + args.slice(1).join(' ');
      }
      return COMMAND_PREFIX + 'egg hold';
    
    case 'hatch':
      return COMMAND_PREFIX + 'egg hatch';
    
    case 'check':
    case 'status':
      return COMMAND_PREFIX + 'egg';
    
    default:
      return COMMAND_PREFIX + 'egg ' + args.join(' ');
  }
}