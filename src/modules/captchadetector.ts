import { Message } from 'discord.js-selfbot-v13';
import logger from '../logger';

export class CaptchaDetector {
  private captchaPatterns: string[] = [
    'captcha',
    'verify',
    'human verification',
    'please complete',
    'security check',
    'anti-bot',
    'suspicious activity',
    'automated behavior',
    'verification required',
    'prove you are human'
  ];

  private imageIndicators: string[] = [
    'select all',
    'click on',
    'identify the',
    'choose the',
    'find the'
  ];

  /**
   * Detect if a message contains a captcha
   * @param message Discord message to analyze
   * @returns True if captcha detected
   */
  public detectCaptcha(message: Message): boolean {
    const content = message.content.toLowerCase();
    const embeds = message.embeds;

    // Check message content
    if (this.containsCaptchaKeywords(content)) {
      logger.warn('Captcha detected in message content', { 
        userId: message.author.id,
        channelId: message.channelId 
      });
      return true;
    }

    // Check embeds
    if (embeds && embeds.length > 0) {
      for (const embed of embeds) {
        const embedText = `${embed.title || ''} ${embed.description || ''}`.toLowerCase();
        
        if (this.containsCaptchaKeywords(embedText)) {
          logger.warn('Captcha detected in embed', { 
            title: embed.title,
            userId: message.author.id,
            channelId: message.channelId 
          });
          return true;
        }

        // Check for image captchas
        if (embed.image && this.containsImageCaptchaKeywords(embedText)) {
          logger.warn('Image captcha detected', { 
            imageUrl: embed.image.url,
            userId: message.author.id,
            channelId: message.channelId 
          });
          return true;
        }
      }
    }

    // Check for attachments (images) that might be captchas
    if (message.attachments.size > 0) {
      const hasImageAttachment = Array.from(message.attachments.values())
        .some(att => att.contentType?.startsWith('image/'));
      
      if (hasImageAttachment && this.containsImageCaptchaKeywords(content)) {
        logger.warn('Image captcha detected in attachment', { 
          attachmentCount: message.attachments.size,
          userId: message.author.id,
          channelId: message.channelId 
        });
        return true;
      }
    }

    return false;
  }

  /**
   * Check if text contains captcha keywords
   */
  private containsCaptchaKeywords(text: string): boolean {
    return this.captchaPatterns.some(pattern => text.includes(pattern));
  }

  /**
   * Check if text contains image captcha keywords
   */
  private containsImageCaptchaKeywords(text: string): boolean {
    return this.imageIndicators.some(indicator => text.includes(indicator));
  }

  /**
   * Handle captcha detection - pause operations and notify
   * @param message The message containing the captcha
   * @param client The client instance
   */
  public handleCaptcha(message: Message, client: any): void {
    logger.error('CAPTCHA DETECTED - Operations paused', {
      userId: message.author.id,
      channelId: message.channelId,
      messageId: message.id
    });

    // Set captcha flag
    client.q.captcha = true;

    // Add a task to check captcha status later
    setTimeout(() => {
      client.addItemToQueue({
        name: 'captcha_check',
        priority: 4, // MAX priority
        args: []
      });
    }, 60000); // Check again in 1 minute
  }

  /**
   * Check if captcha might be resolved by sending a test command
   * @param client The client instance
   */
  public async checkCaptchaStatus(client: any): Promise<boolean> {
    try {
      const channel = client.getTextChannel(client.ccid);
      if (!channel) return false;

      // Send a simple command to test
      await channel.send(';inv');
      
      // Wait for response and check if it's still a captcha
      return new Promise((resolve) => {
        const timeout = setTimeout(() => {
          resolve(false); // Assume still captcha if no response
        }, 10000);

        const messageHandler = (msg: Message) => {
          if (msg.author.id === '664508672713424926' && msg.channelId === channel.id) {
            clearTimeout(timeout);
            const isCaptcha = this.detectCaptcha(msg);
            
            if (!isCaptcha) {
              logger.info('Captcha appears to be resolved');
              client.q.captcha = false;
            }
            
            client.off('messageCreate', messageHandler);
            resolve(!isCaptcha);
          }
        };

        client.on('messageCreate', messageHandler);
      });

    } catch (error) {
      logger.error('Error checking captcha status', { error });
      return false;
    }
  }

  /**
   * Get captcha solution strategies
   */
  public getCaptchaSolutions(): string[] {
    return [
      'Manual intervention required',
      'Wait 5-10 minutes and retry',
      'Switch to different account',
      'Change channel and retry',
      'Reduce command frequency',
      'Use different command aliases'
    ];
  }

  /**
   * Auto-resolve simple captchas (if possible)
   * Note: Most captchas require manual intervention
   */
  public async attemptAutoResolve(message: Message, client: any): Promise<boolean> {
    // For now, just return false as most captchas need manual solving
    // In the future, could implement simple text-based captcha solving
    
    logger.warn('Auto-resolve not implemented - manual intervention required');
    return false;
  }
}