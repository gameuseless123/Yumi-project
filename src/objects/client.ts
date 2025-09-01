import { Client, TextChannel } from 'discord.js-selfbot-v13';
import EventEmitter from 'events';
import { YQueue } from './queue';
import { YAccountConfig, YConfig } from '../types/config';
import { loadAccount, loadConfig } from '../utilities/json';
import logger from '../logger';
import { YQueueItem } from '../types/queue';
import { YMode } from '../types/modes';

export class YClient extends Client {
  /**
   * The event emitter for the client.
   */
  public ee: EventEmitter;
  
  /**
   * The queue for processing items.
   */
  public q: YQueue;
  
  /**
   * The configuration for the application (global).
   */
  public cfg: YConfig;
  
  /**
   * The configuration for the account (per-user).
   */
  public ac: YAccountConfig;
  
  /**
   * The file name of the account configuration.
   */
  public afn: string;
  
  /**
   * Current channel id
   */
  public ccid: string;
  
  /**
   * The bot modes the client can operate in.
   */
  public modes: YMode[];
  
  /**
   * Connection status tracking
   */
  public isConnected: boolean = false;
  public reconnectAttempts: number = 0;
  public maxReconnectAttempts: number = 5;

  /**
   * Create a new YClient instance.
   * @param ee The event emitter for the client.
   * @param afn The file name of the account configuration.
   * @param modes The modes the client can operate in.
   */
  constructor(ee: EventEmitter, afn: string, modes: YMode[]) {
    super();
    this.ee = ee;
    this.q = new YQueue();
    this.afn = afn;
    this.modes = modes;

    // Load configurations
    this.loadConfigurations();

    // Get initial channel
    this.ccid = this.ac.channels[0];

    // Setup Discord event handlers
    this.setupEventHandlers();
  }

  /**
   * Load configurations with error handling
   */
  private loadConfigurations(): void {
    // Load global config
    const cfg = loadConfig();
    if (cfg === null) {
      logger.error(`${this.afn}: Failed to load app config!`);
      throw new Error(`Failed to load app config!`);
    }
    this.cfg = cfg;

    // Load account config
    const ac = loadAccount(this.afn);
    if (ac === null) {
      logger.error(`${this.afn}: Failed to load account config!`);
      throw new Error(`Failed to load account config: ${this.afn}`);
    }
    this.ac = ac;
  }

  /**
   * Setup Discord event handlers
   */
  private setupEventHandlers(): void {
    this.on('ready', () => {
      this.isConnected = true;
      this.reconnectAttempts = 0;
      logger.info(`${this.afn}: Connected to Discord as ${this.user?.tag}`);
    });

    this.on('disconnect', () => {
      this.isConnected = false;
      logger.warn(`${this.afn}: Disconnected from Discord`);
    });

    this.on('error', (error) => {
      logger.error(`${this.afn}: Discord client error`, { error: error.message });
      this.handleConnectionError();
    });

    this.on('warn', (warning) => {
      logger.warn(`${this.afn}: Discord warning`, { warning });
    });

    this.on('rateLimit', (rateLimitData) => {
      logger.warn(`${this.afn}: Rate limited`, { 
        timeout: rateLimitData.timeout,
        limit: rateLimitData.limit,
        method: rateLimitData.method,
        path: rateLimitData.path
      });
    });
  }

  /**
   * Handle connection errors with retry logic
   */
  private handleConnectionError(): void {
    if (this.reconnectAttempts >= this.maxReconnectAttempts) {
      logger.error(`${this.afn}: Max reconnection attempts reached`);
      this.q.exit = true;
      return;
    }

    this.reconnectAttempts++;
    const delay = Math.min(30000, 5000 * this.reconnectAttempts); // Max 30s delay
    
    logger.info(`${this.afn}: Attempting reconnection ${this.reconnectAttempts}/${this.maxReconnectAttempts} in ${delay}ms`);
    
    setTimeout(() => {
      this.login(this.ac.token).catch(error => {
        logger.error(`${this.afn}: Reconnection failed`, { error: error.message });
      });
    }, delay);
  }

  /**
   * Reload the configuration for the account and application.
   */
  public reloadConfig(): void {
    try {
      this.loadConfigurations();
      logger.debug(`${this.afn}: Configuration reloaded successfully`);
    } catch (error) {
      logger.error(`${this.afn}: Failed to reload configuration`, { error });
      throw error;
    }
  }

  /**
   * Get a text channel by its ID.
   * @param channelId The ID of the channel to retrieve.
   * @returns The text channel, or null if not found.
   */
  public getTextChannel(channelId: string): TextChannel | null {
    try {
      const channel = this.channels.cache.get(channelId) as TextChannel;
      return channel && channel.type === 'GUILD_TEXT' ? channel : null;
    } catch (error) {
      logger.error(`${this.afn}: Error getting text channel`, { channelId, error });
      return null;
    }
  }

  /**
   * Switch to a different channel intelligently.
   */
  public switchChannel(): void {
    if (this.ac.channels.length <= 1) {
      logger.warn(`${this.afn}: Not enough channels configured to switch`);
      return;
    }

    const availableChannels = this.ac.channels.filter((ch) => ch !== this.ccid);
    if (availableChannels.length === 0) {
      logger.warn(`${this.afn}: No available channels to switch to`);
      return;
    }

    // Choose random channel
    const randomChannel = availableChannels[Math.floor(Math.random() * availableChannels.length)];
    
    // Verify the channel exists and is accessible
    const channel = this.getTextChannel(randomChannel);
    if (!channel) {
      logger.error(`${this.afn}: Target channel ${randomChannel} not accessible`);
      return;
    }

    const oldChannel = this.ccid;
    this.ccid = randomChannel;
    
    logger.info(`${this.afn}: Switched from channel ${oldChannel} to ${randomChannel}`);
    
    // Add a small delay before resuming operations in new channel
    this.addItemToQueue({
      name: 'inventory',
      priority: 4, // MAX priority to verify channel works
      args: []
    });
  }

  /**
   * Add an item to the processing queue.
   * @param item The item to add.
   */
  public addItemToQueue(item: YQueueItem): void {
    this.q.add(item);
    logger.debug(`${this.afn}: Added item to queue`, { 
      name: item.name, 
      priority: item.priority,
      queueSize: this.q.size() 
    });
  }

  /**
   * Check if client is ready for operations
   */
  public isReady(): boolean {
    return this.isConnected && this.readyAt !== null && !this.q.captcha;
  }

  /**
   * Safely send a message with error handling
   * @param channelId Channel to send to
   * @param content Message content
   * @returns Promise<boolean> Success status
   */
  public async safeSend(channelId: string, content: string): Promise<boolean> {
    try {
      const channel = this.getTextChannel(channelId);
      if (!channel) {
        logger.error(`${this.afn}: Cannot send message - channel not found`, { channelId });
        return false;
      }

      await channel.send(content);
      logger.debug(`${this.afn}: Message sent successfully`, { channelId, content });
      return true;
    } catch (error) {
      logger.error(`${this.afn}: Failed to send message`, { 
        channelId, 
        content, 
        error: error.message 
      });
      
      // Handle specific errors
      if (error.message.includes('Missing Permissions')) {
        logger.error(`${this.afn}: No permission to send messages in channel ${channelId}`);
      } else if (error.message.includes('Unknown Channel')) {
        logger.error(`${this.afn}: Channel ${channelId} no longer exists`);
        // Remove from available channels
        this.ac.channels = this.ac.channels.filter(ch => ch !== channelId);
        if (this.ccid === channelId && this.ac.channels.length > 0) {
          this.ccid = this.ac.channels[0];
        }
      } else if (error.message.includes('Rate limited')) {
        logger.warn(`${this.afn}: Rate limited - pausing operations`);
        this.q.ongoing = true; // Pause queue processing
        setTimeout(() => {
          this.q.ongoing = false;
        }, 60000); // Resume after 1 minute
      }
      
      return false;
    }
  }

  /**
   * Get queue statistics
   */
  public getQueueStats(): any {
    return {
      size: this.q.size(),
      ongoing: this.q.ongoing,
      captcha: this.q.captcha,
      exit: this.q.exit,
      items: this.q.getItems().map(item => ({ name: item.name, priority: item.priority }))
    };
  }

  /**
   * Emergency stop - clear queue and stop operations
   */
  public emergencyStop(): void {
    logger.warn(`${this.afn}: Emergency stop activated`);
    this.q.clear();
    this.q.exit = true;
    this.q.ongoing = false;
    this.q.captcha = false;
  }

  /**
   * Restart operations after emergency stop or captcha
   */
  public restart(): void {
    logger.info(`${this.afn}: Restarting operations`);
    this.q.exit = false;
    this.q.ongoing = false;
    this.q.captcha = false;
    
    // Add initial inventory check
    this.addItemToQueue({
      name: 'inventory',
      priority: 4, // MAX priority
      args: []
    });
  }