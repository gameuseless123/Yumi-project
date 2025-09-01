/**
 * Utility functions for managing delays and timing
 */

/**
 * Sleep for a specified duration
 * @param ms Duration in milliseconds
 * @returns Promise that resolves after the delay
 */
export function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Generate a random delay within a range
 * @param min Minimum delay in milliseconds
 * @param max Maximum delay in milliseconds
 * @returns Random delay in the specified range
 */
export function randomDelay(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

/**
 * Human-like delay that varies based on time and previous actions
 * @param baseDelay Base delay in milliseconds
 * @param variance Maximum variance to add/subtract
 * @returns Humanized delay
 */
export function humanizedDelay(baseDelay: number, variance: number = 5000): number {
  // Add random variance
  const randomVariance = (Math.random() - 0.5) * 2 * variance;
  
  // Add time-based adjustments
  const hour = new Date().getHours();
  let timeMultiplier = 1.0;
  
  if (hour >= 2 && hour <= 6) {
    // Very early morning - slower
    timeMultiplier = 1.5;
  } else if (hour >= 23 || hour <= 1) {
    // Late night - slightly slower
    timeMultiplier = 1.2;
  } else if (hour >= 12 && hour <= 14) {
    // Lunch time - normal
    timeMultiplier = 1.0;
  } else if (hour >= 18 && hour <= 22) {
    // Evening gaming hours - slightly faster
    timeMultiplier = 0.9;
  }

  const finalDelay = Math.floor((baseDelay + randomVariance) * timeMultiplier);
  return Math.max(1000, finalDelay); // Minimum 1 second
}

/**
 * Exponential backoff for retry scenarios
 * @param attempt Current attempt number (0-based)
 * @param baseDelay Base delay in milliseconds
 * @param maxDelay Maximum delay cap
 * @returns Backoff delay
 */
export function exponentialBackoff(attempt: number, baseDelay: number = 1000, maxDelay: number = 60000): number {
  const delay = baseDelay * Math.pow(2, attempt);
  return Math.min(delay, maxDelay);
}

/**
 * Jittered delay to avoid thundering herd problems
 * @param baseDelay Base delay
 * @param jitterPercent Percentage of jitter to add (0-100)
 * @returns Jittered delay
 */
export function jitteredDelay(baseDelay: number, jitterPercent: number = 20): number {
  const jitter = baseDelay * (jitterPercent / 100);
  const randomJitter = (Math.random() - 0.5) * 2 * jitter;
  return Math.floor(baseDelay + randomJitter);
}

/**
 * Check if current time is within business hours
 * @returns True if within reasonable active hours
 */
export function isBusinessHours(): boolean {
  const hour = new Date().getHours();
  return hour >= 6 && hour <= 23;
}

/**
 * Get delay until next business hour
 * @returns Delay in milliseconds until 6 AM
 */
export function delayUntilBusinessHours(): number {
  const now = new Date();
  const hour = now.getHours();
  
  if (isBusinessHours()) {
    return 0;
  }
  
  // Calculate time until 6 AM
  const tomorrow6AM = new Date();
  if (hour < 6) {
    // Today at 6 AM
    tomorrow6AM.setHours(6, 0, 0, 0);
  } else {
    // Tomorrow at 6 AM
    tomorrow6AM.setDate(tomorrow6AM.getDate() + 1);
    tomorrow6AM.setHours(6, 0, 0, 0);
  }
  
  return tomorrow6AM.getTime() - now.getTime();
}

/**
 * Rate limiting utility
 */
export class RateLimiter {
  private requests: number[] = [];
  private maxRequests: number;
  private timeWindow: number;

  constructor(maxRequests: number, timeWindowMs: number) {
    this.maxRequests = maxRequests;
    this.timeWindow = timeWindowMs;
  }

  /**
   * Check if a request can be made
   * @returns True if request is allowed
   */
  public canMakeRequest(): boolean {
    const now = Date.now();
    
    // Remove old requests outside the time window
    this.requests = this.requests.filter(time => now - time < this.timeWindow);
    
    return this.requests.length < this.maxRequests;
  }

  /**
   * Record a request
   */
  public recordRequest(): void {
    this.requests.push(Date.now());
  }

  /**
   * Get time until next request is allowed
   * @returns Delay in milliseconds, or 0 if can make request now
   */
  public getDelayUntilNextRequest(): number {
    if (this.canMakeRequest()) {
      return 0;
    }

    const oldestRequest = Math.min(...this.requests);
    const timeUntilExpire = this.timeWindow - (Date.now() - oldestRequest);
    return Math.max(0, timeUntilExpire);
  }
}