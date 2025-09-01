import PriorityQueue from 'priority-queue-typescript';
import { YQueueItem } from '../types/queue';
import { COMMAND_PREFIX } from '../data/commands';
import { getRandomCommandAlias } from '../utilities/commands';
import logger from '../logger';

/**
 * Queue for processing items.
 */
export class YQueue extends PriorityQueue<YQueueItem> {
  public ongoing: boolean;
  public captcha: boolean;
  public history: YHistoryQueue;
  public exit: boolean;

  constructor(comparator?: Function) {
    // Use priority-based comparator
    const priorityComparator = (a: YQueueItem, b: YQueueItem) => {
      return b.priority - a.priority; // Higher priority first
    };
    
    super(20, comparator || priorityComparator);
    this.ongoing = false;
    this.captcha = false;
    this.history = new YHistoryQueue(10);
    this.exit = false;
  }

  /**
   * Add item to queue
   * @param item item to add to queue
   * @returns true
   */
  public add(item: YQueueItem): boolean {
    super.add(item);
    logger.debug(`Added item to queue`, { 
      name: item.name, 
      priority: item.priority, 
      queueSize: this.size() 
    });
    return true;
  }

  /**
   * Add item to queue if doesn't already exist.
   * @param item item to add to queue
   * @returns true if item was added, false if it already exists
   */
  public addNotExists(item: YQueueItem): boolean {
    // Check if similar item already exists
    const exists = this.toArray().some(existingItem => 
      existingItem.name === item.name && 
      JSON.stringify(existingItem.args) === JSON.stringify(item.args)
    );

    if (!exists) {
      this.add(item);
      return true;
    }
    
    logger.debug(`Item already exists in queue`, { name: item.name });
    return false;
  }

  /**
   * Poll the next item from the queue.
   * @returns The next item from the queue or null if empty.
   */
  public poll(): YQueueItem | null {
    const item = super.poll();
    if (item) {
      this.history.add(item);
      logger.debug(`Polled item from queue`, { 
        name: item.name, 
        priority: item.priority, 
        remainingSize: this.size() 
      });
    }
    return item;
  }

  /**
   * Get all items from the queue.
   * @returns An array of all items in the queue.
   */
  public getItems(): YQueueItem[] {
    return super.toArray();
  }

  /**
   * Get queue size
   * @returns Number of items in queue
   */
  public size(): number {
    return super.length;
  }

  /**
   * Check if queue is empty
   * @returns True if queue is empty
   */
  public empty(): boolean {
    return super.isEmpty();
  }

  /**
   * Clear all items from queue
   */
  public clear(): void {
    while (!this.empty()) {
      this.poll();
    }
    logger.info('Queue cleared');
  }

  /**
   * Build a command string from a queue item.
   * @param item The queue item to build the command from.
   * @returns The built command string.
   */
  public buildCommand(item: YQueueItem): string {
    const commandName = item.name;
    const args = item.args;

    switch (commandName) {
      case 'hunt':
        return COMMAND_PREFIX + getRandomCommandAlias('hunt');
      
      case 'fish':
        return COMMAND_PREFIX + getRandomCommandAlias('fish');
      
      case 'battle':
        if (args.length > 0) {
          // Battle with specific ID or NPC
          return COMMAND_PREFIX + getRandomCommandAlias('battle') + ' ' + args.join(' ');
        }
        return COMMAND_PREFIX + getRandomCommandAlias('battle');
      
      case 'inventory':
        return COMMAND_PREFIX + getRandomCommandAlias('inventory');
      
      case 'shop':
        if (args.length > 0) {
          return COMMAND_PREFIX + 'shop ' + args.join(' ');
        }
        return COMMAND_PREFIX + 'shop';
      
      case 'swap':
        if (args.length >= 2) {
          return COMMAND_PREFIX + 'swap ' + args.join(' ');
        }
        return COMMAND_PREFIX + 'swap';
      
      case 'explore':
        return COMMAND_PREFIX + 'explore';
      
      case 'checklist':
        return COMMAND_PREFIX + 'checklist';
      
      case 'egg':
        if (args.length > 0) {
          return COMMAND_PREFIX + 'egg ' + args.join(' ');
        }
        return COMMAND_PREFIX + 'egg';
      
      case 'cmd':
        // Custom command
        return args.join(' ');
      
      default:
        logger.warn(`Unknown command type: ${commandName}`);
        return COMMAND_PREFIX + commandName + ' ' + args.join(' ');
    }
  }

  /**
   * Add multiple items with automatic prioritization
   * @param items Array of items to add
   */
  public addMultiple(items: YQueueItem[]): void {
    items.forEach(item => this.add(item));
    logger.debug(`Added ${items.length} items to queue`);
  }

  /**
   * Get items by priority
   * @param priority Priority level to filter by
   * @returns Array of items with specified priority
   */
  public getItemsByPriority(priority: number): YQueueItem[] {
    return this.getItems().filter(item => item.priority === priority);
  }

  /**
   * Remove items by name
   * @param name Item name to remove
   * @returns Number of items removed
   */
  public removeItemsByName(name: string): number {
    const items = this.getItems();
    this.clear();
    
    let removedCount = 0;
    items.forEach(item => {
      if (item.name !== name) {
        this.add(item);
      } else {
        removedCount++;
      }
    });
    
    if (removedCount > 0) {
      logger.debug(`Removed ${removedCount} items of type ${name} from queue`);
    }
    
    return removedCount;
  }

  /**
   * Get queue status summary
   */
  public getStatus(): any {
    return {
      size: this.size(),
      ongoing: this.ongoing,
      captcha: this.captcha,
      exit: this.exit,
      isEmpty: this.empty(),
      nextItem: this.peek(),
      recentHistory: this.history.getRecent(3)
    };
  }
}

/**
 * History queue for storing processed items.
 */
class YHistoryQueue {
  public history: YQueueItem[];
  private maxSize: number;

  constructor(maxSize: number) {
    this.history = [];
    this.maxSize = maxSize;
  }

  public add(item: YQueueItem): void {
    this.history.push({
      ...item,
      timestamp: Date.now() // Add timestamp to history
    } as any);
    
    if (this.history.length > this.maxSize) {
      this.history.shift();
    }
  }

  public getHistory(): YQueueItem[] {
    return this.history;
  }

  public getLatest(): YQueueItem | undefined {
    return this.history[this.history.length - 1];
  }

  /**
   * Get recent items from history
   * @param count Number of recent items to get
   * @returns Array of recent items
   */
  public getRecent(count: number): YQueueItem[] {
    return this.history.slice(-count);
  }

  /**
   * Check if command was recently executed
   * @param commandName Command to check
   * @param timeFrame Time frame in milliseconds
   * @returns True if command was executed recently
   */
  public wasRecentlyExecuted(commandName: string, timeFrame: number = 60000): boolean {
    const now = Date.now();
    return this.history.some(item => {
      const timestamp = (item as any).timestamp || 0;
      return item.name === commandName && (now - timestamp) < timeFrame;
    });
  }

  /**
   * Clear history
   */
  public clear(): void {
    this.history = [];
  }

  /**
   * Get statistics about command usage
   */
  public getStats(): any {
    const stats = {};
    this.history.forEach(item => {
      const name = item.name;
      if (!stats[name]) {
        stats[name] = 0;
      }
      stats[name]++;
    });
    return stats;
  }
}