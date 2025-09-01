/**
 * Application configuration settings.
 */
export type YConfig = {
  debug: boolean;
  battle: {
    healthBar: {
      char: string;
      parts: number;
    };
    scriptsDir: string;
    cacheDir: string;
  };
  /** New configuration options */
  timing: {
    baseDelay: number;
    randomVariance: number;
    nightMode: boolean;
  };
  safety: {
    maxFailuresBeforeBreak: number;
    breakDuration: number;
    captchaTimeout: number;
  };
  features: {
    autoShop: boolean;
    autoHeal: boolean;
    smartTiming: boolean;
  };
};

/**
 * Account configuration settings.
 */
export type YAccountConfig = {
  token: string;
  channels: string[];
  mode: {
    mode: 'npc' | 'pvp';
    ids: string[];
    npcLeague: boolean;
    randomId: boolean;
  };
  autoSwitch: {
    _on: boolean;
    /** New: conditions for auto-switching */
    failureThreshold?: number;
    timeInterval?: number;
  };
  autoForfeit: {
    _on: boolean;
    health: number;
    healthPercentage: number;
  };
  /** New configuration sections */
  hunting: {
    enabled: boolean;
    useItems: boolean;
    preferredAreas?: string[];
    stopOnShiny: boolean;
  };
  fishing: {
    enabled: boolean;
    autoUpgradeRod: boolean;
    useLures: boolean;
    preferredSpots?: string[];
  };
  shopping: {
    autoBuyPokeballs: boolean;
    pokeballThreshold: number;
    maxSpendPerSession: number;
    priorityItems: string[];
  };
  safety: {
    maxOperationTime: number; // Max time per session in minutes
    pauseBetweenSessions: number; // Break time in minutes
    emergencyStopHealth: number; // Emergency stop health threshold
  };
  notifications: {
    shinyPokemon: boolean;
    errors: boolean;
    lowHealth: boolean;
    captcha: boolean;
  };
};

/**
 * Runtime statistics for monitoring
 */
export type YRuntimeStats = {
  sessionStartTime: number;
  totalCommands: number;
  successfulCommands: number;
  errors: number;
  captchaCount: number;
  lastActivity: number;
  modesActive: string[];
};

/**
 * Default configuration templates
 */
export const DEFAULT_CONFIG: YConfig = {
  debug: false,
  battle: {
    healthBar: {
      char: '█',
      parts: 10
    },
    scriptsDir: './scripts',
    cacheDir: './cache'
  },
  timing: {
    baseDelay: 30000,
    randomVariance: 5000,
    nightMode: true
  },
  safety: {
    maxFailuresBeforeBreak: 5,
    breakDuration: 300000, // 5 minutes
    captchaTimeout: 1800000 // 30 minutes
  },
  features: {
    autoShop: true,
    autoHeal: true,
    smartTiming: true
  }
};

export const DEFAULT_ACCOUNT_CONFIG: Partial<YAccountConfig> = {
  autoSwitch: {
    _on: true,
    failureThreshold: 5,
    timeInterval: 3600000 // 1 hour
  },
  autoForfeit: {
    _on: true,
    health: 20,
    healthPercentage: 20
  },
  hunting: {
    enabled: true,
    useItems: false,
    stopOnShiny: false
  },
  fishing: {
    enabled: true,
    autoUpgradeRod: true,
    useLures: false
  },
  shopping: {
    autoBuyPokeballs: true,
    pokeballThreshold: 10,
    maxSpendPerSession: 1000,
    priorityItems: ['pokeball', 'greatball']
  },
  safety: {
    maxOperationTime: 480, // 8 hours
    pauseBetweenSessions: 60, // 1 hour break
    emergencyStopHealth: 5
  },
  notifications: {
    shinyPokemon: true,
    errors: true,
    lowHealth: true,
    captcha: true
  }
};