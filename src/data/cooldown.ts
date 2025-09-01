import { YQueueItemName } from '../types/queue';

/**
 * Default cooldowns for PokéMeow commands in milliseconds
 * These are fallback values if we can't parse from the message
 */
export const POKEMEOW_COOLDOWNS: Record<YQueueItemName, number> = {
  hunt: 30000,        // 30 seconds
  fish: 30000,        // 30 seconds
  battle: 15000,      // 15 seconds
  swap: 600000,       // 10 minutes
  explore: 300000,    // 5 minutes
  inventory: 5000,    // 5 seconds
  checklist: 10000,   // 10 seconds
  shop: 5000,         // 5 seconds
  cmd: 1000,          // 1 second
  egg: 3600000,       // 1 hour
  exit: 0,            // No cooldown
  break: 0,           // No cooldown
  channel: 5000       // 5 seconds
};

/**
 * Cooldown ranges for randomization (min, max in milliseconds)
 * Helps avoid detection by varying timing
 */
export const COOLDOWN_RANGES: Record<YQueueItemName, [number, number]> = {
  hunt: [28000, 35000],      // 28-35 seconds
  fish: [28000, 35000],      // 28-35 seconds
  battle: [13000, 18000],    // 13-18 seconds
  swap: [580000, 620000],    // 9m40s - 10m20s
  explore: [280000, 320000], // 4m40s - 5m20s
  inventory: [4000, 7000],   // 4-7 seconds
  checklist: [8000, 12000],  // 8-12 seconds
  shop: [4000, 7000],        // 4-7 seconds
  cmd: [800, 1500],          // 0.8-1.5 seconds
  egg: [3540000, 3660000],   // 59-61 minutes
  exit: [0, 0],              // No cooldown
  break: [0, 0],             // No cooldown
  channel: [4000, 7000]      // 4-7 seconds
};

/**
 * Priority-based cooldown multipliers
 * Higher priority commands can have slightly reduced cooldowns
 */
export const PRIORITY_MULTIPLIERS = {
  1: 1.2,  // LOW priority - 20% longer cooldown
  2: 1.0,  // MEDIUM priority - normal cooldown
  3: 0.9,  // HIGH priority - 10% shorter cooldown
  4: 0.8   // MAX priority - 20% shorter cooldown
};

/**
 * Time-based cooldown adjustments
 * Different cooldowns based on time of day to mimic human behavior
 */
export const TIME_BASED_MULTIPLIERS = {
  // Night time (11 PM - 6 AM) - slower commands
  night: {
    start: 23,
    end: 6,
    multiplier: 1.5
  },
  // Peak hours (6 PM - 11 PM) - normal speed
  peak: {
    start: 18,
    end: 23,
    multiplier: 1.0
  },
  // Day time (6 AM - 6 PM) - faster commands
  day: {
    start: 6,
    end: 18,
    multiplier: 0.8
  }
};

/**
 * Get randomized cooldown for a command
 * @param command Command name
 * @param priority Command priority (1-4)
 * @returns Cooldown in milliseconds
 */
export function getRandomizedCooldown(command: YQueueItemName, priority: number = 2): number {
  const range = COOLDOWN_RANGES[command];
  if (!range) return POKEMEOW_COOLDOWNS[command];

  // Get base random cooldown
  const [min, max] = range;
  let cooldown = Math.floor(Math.random() * (max - min + 1)) + min;

  // Apply priority multiplier
  const priorityMult = PRIORITY_MULTIPLIERS[priority] || 1.0;
  cooldown = Math.floor(cooldown * priorityMult);

  // Apply time-based multiplier
  const hour = new Date().getHours();
  let timeMult = 1.0;

  if ((hour >= TIME_BASED_MULTIPLIERS.night.start) || (hour < TIME_BASED_MULTIPLIERS.night.end)) {
    timeMult = TIME_BASED_MULTIPLIERS.night.multiplier;
  } else if (hour >= TIME_BASED_MULTIPLIERS.peak.start && hour < TIME_BASED_MULTIPLIERS.peak.end) {
    timeMult = TIME_BASED_MULTIPLIERS.peak.multiplier;
  } else {
    timeMult = TIME_BASED_MULTIPLIERS.day.multiplier;
  }

  cooldown = Math.floor(cooldown * timeMult);

  return Math.max(1000, cooldown); // Minimum 1 second
}

/**
 * Check if current time is considered "safe" for botting
 * @returns True if it's a good time to be active
 */
export function isSafeTime(): boolean {
  const hour = new Date().getHours();
  
  // Avoid very late night/early morning (2 AM - 5 AM)
  if (hour >= 2 && hour < 5) {
    return false;
  }
  
  return true;
}

/**
 * Get recommended delay before starting operations
 * @returns Delay in milliseconds
 */
export function getStartupDelay(): number {
  if (!isSafeTime()) {
    // Wait until 5 AM
    const now = new Date();
    const fiveAM = new Date();
    fiveAM.setHours(5, 0, 0, 0);
    
    if (now.getHours() >= 2) {
      // If it's after 2 AM today, wait until 5 AM today
      return Math.max(0, fiveAM.getTime() - now.getTime());
    } else {
      // If it's before 2 AM, wait until 5 AM today
      return Math.max(0, fiveAM.getTime() - now.getTime());
    }
  }
  
  // Random startup delay (1-5 minutes) to avoid all bots starting at once
  return Math.floor(Math.random() * 240000) + 60000;
}