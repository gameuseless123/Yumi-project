import { YClient } from '../objects/client';
import logger from '../logger';
import { YPriority } from '../types/queue';
import { CooldownManager } from './cooldownManager';
import { MessageParser } from './messageParser';
import { CaptchaDetector } from './captchaDetector';

export async function loadStartup(cl: YClient) {
  const cooldownManager = new CooldownManager();
  const messageParser = new MessageParser();
  const captchaDetector = new CaptchaDetector();

  // Setup message handler BEFORE ready event
  cl.on('messageCreate', async (message) => {
    // Only process messages from PokéMeow bot in our channels
    if (!cl.ac.channels.includes(message.channelId)) return;
    if (message.author.id !== '664508672713424926') return; // PokéMeow bot ID
    
    // Parse the message
    const parseResult = messageParser.parseMessage(message);
    
    if (parseResult) {
      logger.info(`${cl.afn}: Parsed response`, { 
        type: parseResult.type, 
        success: parseResult.success,
        cooldown: parseResult.cooldown
      });

      // Update cooldowns
      if (parseResult.cooldown) {
        cooldownManager.setCooldown(cl.user!.id, parseResult.command!, parseResult.cooldown);
      }

      // Check for captcha
      if (captchaDetector.detectCaptcha(message)) {
        logger.warn(`${cl.afn}: CAPTCHA DETECTED! Pausing operations.`);
        cl.q.captcha = true;
        // TODO: Handle captcha - could notify user or pause operations
        return;
      }

      // Reset ongoing state to allow next command
      cl.q.ongoing = false;
    }
  });

  cl.on('ready', async () => {
    logger.info(`${cl.afn}: Logged in as ${cl.user?.tag}`, { modes: cl.modes });

    // Get first channel
    const cId = cl.ccid;
    const channel = cl.getTextChannel(cId);

    if (!channel) {
      logger.error(`${cl.afn}: Channel not found!`, { channelId: cId });
      return;
    }

    // Add initial inventory check
    cl.addItemToQueue({
      name: 'inventory',
      priority: YPriority.INVENTORY,
      args: [],
    });

    // Main processing loop - NON-BLOCKING
    const processQueue = async () => {
      while (!cl.q.exit) {
        try {
          // Check if captcha is active
          if (cl.q.captcha) {
            logger.debug(`${cl.afn}: Captcha active, waiting...`);
            await sleep(5000);
            continue;
          }

          // Check if another command is ongoing
          if (cl.q.ongoing) {
            await sleep(1000);
            continue;
          }

          // Check if queue is empty
          if (cl.q.empty()) {
            await sleep(2000);
            continue;
          }

          // Get next item
          const item = cl.q.poll();
          if (!item) continue;

          // Check cooldown for this command
          const userId = cl.user!.id;
          if (cooldownManager.isOnCooldown(userId, item.name)) {
            const remaining = cooldownManager.getRemainingCooldown(userId, item.name);
            logger.debug(`${cl.afn}: Command ${item.name} on cooldown for ${remaining}ms`);
            
            // Re-add to queue with delay
            setTimeout(() => {
              cl.addItemToQueue(item);
            }, remaining);
            continue;
          }

          logger.info(`${cl.afn}: Processing command`, {
            name: item.name,
            args: item.args,
            priority: item.priority
          });

          // Handle special commands
          if (item.name === 'exit') {
            logger.info(`${cl.afn}: Exiting main loop`);
            cl.q.exit = true;
            break;
          }

          if (item.name === 'channel') {
            cl.switchChannel();
            continue;
          }

          // Build and send command
          const command = cl.q.buildCommand(item);
          const currentChannel = cl.getTextChannel(cl.ccid);
          
          if (currentChannel) {
            await currentChannel.send(command);
            cl.q.ongoing = true;

            // Set a timeout in case we don't get a response
            setTimeout(() => {
              if (cl.q.ongoing) {
                logger.warn(`${cl.afn}: Command timeout for ${item.name}`);
                cl.q.ongoing = false;
              }
            }, 30000); // 30 second timeout

            logger.debug(`${cl.afn}: Sent command: ${command}`);
          } else {
            logger.error(`${cl.afn}: Current channel not found`, { channelId: cl.ccid });
          }

        } catch (error) {
          logger.error(`${cl.afn}: Error in main loop`, { error });
          cl.q.ongoing = false;
          await sleep(5000); // Wait before retrying
        }

        // Small delay between iterations
        await sleep(1000);
      }
    };

    // Start the processing loop
    processQueue().catch(error => {
      logger.error(`${cl.afn}: Fatal error in processing loop`, { error });
    });
  });

  // Handle client errors
  cl.on('error', (error) => {
    logger.error(`${cl.afn}: Client error`, { error });
  });

  cl.on('disconnect', () => {
    logger.warn(`${cl.afn}: Client disconnected`);
  });

  cl.on('reconnecting', () => {
    logger.info(`${cl.afn}: Client reconnecting...`);
  });
}

/**
 * Sleep utility function
 */
function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}