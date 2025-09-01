/**
 * Queue item
 */
export type YQueueItem = {
  name: YQueueItemName;
  priority: YPriority;
  args: string[];
};

/**
 * Queue item names
 */
export type YQueueItemName =
  | 'hunt'
  | 'fish'
  | 'battle'
  | 'swap'
  | 'explore'
  | 'inventory'
  | 'checklist'
  | 'shop'
  | 'cmd'
  | 'egg'
  | 'exit'
  | 'break'
  | 'channel';

/**
 * Priorities
 */
export enum YPriority {
  LOW = 1,
  MEDIUM = 2,
  HIGH = 3,
  MAX = 4,
  HUNT = HIGH,
  FISH = MEDIUM,
  BATTLE = LOW,
  SWAP = HIGH,
  EXPLORE = MEDIUM,
  SHOP = MAX,
  CMD = MAX,
  INVENTORY = MAX,
  CHECKLIST = MAX,
  EGG = MAX,
}
