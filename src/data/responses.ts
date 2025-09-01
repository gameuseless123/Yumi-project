/**
 * Patterns to match PokéMeow bot responses
 * These patterns help identify different types of responses from the bot
 */
export const POKEMEOW_PATTERNS = {
  hunt: {
    success: [
      'you found',
      'you caught',
      'a wild .+ appeared',
      'congratulations.*caught',
      'successfully caught',
      'you encountered'
    ],
    failure: [
      'the pokémon ran away',
      'pokemon escaped',
      'got away',
      'fled from battle',
      'nothing appeared',
      'no pokemon found'
    ],
    shiny: [
      'shiny',
      '✨',
      'sparkle',
      'golden'
    ]
  },

  fish: {
    success: [
      'you caught',
      'reeled in',
      'fishing was successful',
      'hooked',
      'pulled up'
    ],
    failure: [
      'nothing bit',
      'no fish',
      'line came back empty',
      'didn\'t catch anything',
      'fishing failed'
    ]
  },

  battle: {
    victory: [
      'you won',
      'victory',
      'defeated',
      'you beat',
      'winner',
      'champion'
    ],
    defeat: [
      'you lost',
      'defeat',
      'was defeated',
      'better luck next time',
      'lost the battle'
    ]
  },

  inventory: {
    display: [
      'inventory',
      'your items',
      'pokécoins',
      'pokeballs',
      'items:'
    ]
  },

  shop: {
    purchase: [
      'purchased',
      'bought',
      'transaction successful',
      'you now own'
    ],
    error: [
      'not enough',
      'insufficient',
      'can\'t afford',
      'invalid item'
    ]
  },

  cooldown: {
    general: [
      'wait.*before',
      'cooldown',
      'try again in',
      'please wait',
      'command.*again in',
      'available in',
      'ready in'
    ]
  },

  error: {
    general: [
      'error',
      'something went wrong',
      'try again later',
      'command not found',
      'invalid',
      'failed'
    ],
    noPokeballs: [
      'no pokeballs',
      'need pokeballs',
      'buy some pokeballs',
      'out of pokeballs'
    ],
    noMoney: [
      'not enough coins',
      'insufficient funds',
      'need more money',
      'can\'t afford'
    ]
  },

  captcha: {
    detection: [
      'captcha',
      'verify',
      'human verification',
      'security check',
      'suspicious activity',
      'prove you are human',
      'anti-bot',
      'verification required'
    ]
  },

  rewards: {
    coins: [
      '(\\d+).*pokécoins?',
      '(\\d+).*coins?',
      'earned.*(\\d+)'
    ],
    items: [
      'received.*item',
      'found.*item',
      'obtained.*item'
    ]
  }
};

/**
 * Common PokéMeow bot message formats
 */
export const MESSAGE_FORMATS = {
  hunt: {
    success: "🌿 You found a **{pokemon}** (Level {level})! {shiny}",
    shinySuccess: "🌿✨ You found a **shiny {pokemon}** (Level {level})! ✨",
    failure: "🌿 Nothing appeared... Try again later!",
    cooldown: "⏰ You need to wait **{time}** before hunting again!"
  },

  fish: {
    success: "🎣 You caught a **{pokemon}** (Level {level})! {shiny}",
    shinySuccess: "🎣✨ You caught a **shiny {pokemon}** (Level {level})! ✨",
    failure: "🎣 Nothing bit... Try again later!",
    cooldown: "⏰ You need to wait **{time}** before fishing again!"
  },

  battle: {
    victory: "⚔️ Victory! You defeated **{opponent}** and earned **{xp} XP** and **{coins} coins**!",
    defeat: "⚔️ You were defeated by **{opponent}**... Better luck next time!",
    cooldown: "⏰ You need to wait **{time}** before battling again!"
  }
};

/**
 * Regex patterns for extracting data from messages
 */
export const EXTRACTION_PATTERNS = {
  pokemon: /\*\*([a-zA-Z\s]+)\*\*/,
  level: /level\s*(\d+)/i,
  coins: /(\d+)\s*(?:pokécoins?|coins?)/i,
  xp: /(\d+)\s*(?:xp|exp|experience)/i,
  time: {
    hours: /(\d+)\s*h(?:our)?s?/i,
    minutes: /(\d+)\s*m(?:inute)?s?/i,
    seconds: /(\d+)\s*s(?:econd)?s?/i,
    combined: /(?:(\d+)\s*h(?:our)?s?\s*)?(?:(\d+)\s*m(?:inute)?s?\s*)?(?:(\d+)\s*s(?:econd)?s?)?/i
  },
  shiny: /shiny|✨|sparkle/i,
  items: /\*\*([^*]+)\*\*\s*[x×]\s*(\d+)/g
};

/**
 * Helper function to check if text matches any pattern
 */
export function matchesAnyPattern(text: string, patterns: string[]): boolean {
  const lowerText = text.toLowerCase();
  return patterns.some(pattern => {
    const regex = new RegExp(pattern, 'i');
    return regex.test(lowerText);
  });
}

/**
 * Extract time from cooldown message
 */
export function extractTimeFromMessage(message: string): number {
  const patterns = EXTRACTION_PATTERNS.time;
  const combined = message.match(patterns.combined);
  
  if (combined) {
    const hours = parseInt(combined[1]) || 0;
    const minutes = parseInt(combined[2]) || 0;
    const seconds = parseInt(combined[3]) || 0;
    return (hours * 3600 + minutes * 60 + seconds) * 1000;
  }

  // Try individual patterns
  const hoursMatch = message.match(patterns.hours);
  if (hoursMatch) return parseInt(hoursMatch[1]) * 3600 * 1000;

  const minutesMatch = message.match(patterns.minutes);
  if (minutesMatch) return parseInt(minutesMatch[1]) * 60 * 1000;

  const secondsMatch = message.match(patterns.seconds);
  if (secondsMatch) return parseInt(secondsMatch[1]) * 1000;

  return 0;
}

/**
 * Extract Pokémon name from message
 */
export function extractPokemonName(message: string): string | null {
  const match = message.match(EXTRACTION_PATTERNS.pokemon);
  return match ? match[1].trim() : null;
}

/**
 * Extract level from message
 */
export function extractLevel(message: string): number | null {
  const match = message.match(EXTRACTION_PATTERNS.level);
  return match ? parseInt(match[1]) : null;
}

/**
 * Extract coins from message
 */
export function extractCoins(message: string): number | null {
  const match = message.match(EXTRACTION_PATTERNS.coins);
  return match ? parseInt(match[1]) : null;
}

/**
 * Check if Pokémon is shiny
 */
export function isShiny(message: string): boolean {
  return EXTRACTION_PATTERNS.shiny.test(message);
}