/**
 * Retry a function with exponential backoff
 *
 * @param fn - Async function to retry
 * @param maxRetries - Maximum number of retry attempts (default: 3)
 * @param initialDelay - Initial delay in milliseconds (default: 1000ms)
 * @param context - Optional context for logging (e.g., model name, endpoint)
 * @returns Promise resolving to the function result
 * @throws The last error if all retries are exhausted
 */
export async function retryWithExponentialBackoff<T>(
  fn: () => Promise<T>,
  maxRetries: number = 3,
  initialDelay: number = 1000,
  context?: { model?: string; endpoint?: string }
): Promise<T> {
  let lastError: Error | null = null;
  const contextInfo = context
    ? `[${context.model || 'unknown'}${context.endpoint ? ` @ ${context.endpoint}` : ''}]`
    : '';

  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      // Attempt to execute the function
      return await fn();
    } catch (error) {
      lastError = error instanceof Error ? error : new Error('Unknown error');

      // Extract rate limit info if available
      const rateLimitInfo = extractRateLimitInfo(error);

      // Check if this is a 4xx client error - don't retry these
      if (isClientError(error)) {
        console.error(
          `Client error (4xx) detected ${contextInfo}, not retrying: ${lastError.message}`
        );
        throw lastError;
      }

      // Check if this is a retryable error (5xx server errors, network errors, rate limits)
      if (!isRetryableError(error)) {
        console.error(
          `Non-retryable error detected ${contextInfo}, not retrying: ${lastError.message}`
        );
        throw lastError;
      }

      // Log rate limit errors with details
      if (rateLimitInfo.isRateLimit) {
        console.warn(
          `Rate limit error ${contextInfo} - Attempt ${attempt + 1}/${maxRetries}`,
          rateLimitInfo.details
        );
      }

      // If we have more retries left, wait with exponential backoff
      if (attempt < maxRetries - 1) {
        const delay = initialDelay * Math.pow(2, attempt);
        console.log(
          `Retry attempt ${attempt + 1}/${maxRetries} after ${delay}ms delay ${contextInfo}: ${lastError.message}`
        );
        await new Promise((resolve) => setTimeout(resolve, delay));
        continue;
      }
    }
  }

  // All retries exhausted, throw user-friendly error
  console.error(`All ${maxRetries} retry attempts exhausted ${contextInfo}`);

  // Check if this was a rate limit error - provide user-friendly message
  if (lastError && extractRateLimitInfo(lastError).isRateLimit) {
    throw new Error(
      'AI service is busy, please try again in a moment. If this persists, you may have exceeded your rate limit.'
    );
  }

  // Generic user-friendly error for other cases
  throw new Error(
    `AI service is temporarily unavailable, please try again in a moment. (Failed after ${maxRetries} attempts)`
  );
}

/**
 * Check if an error is a client error (4xx) that should not be retried
 *
 * @param error - The error to check
 * @returns true if this is a client error (4xx), false otherwise
 */
function isClientError(error: unknown): boolean {
  // Check for API errors with 4xx status (except 429 rate limit)
  if (error && typeof error === 'object' && 'status' in error) {
    const status = (error as { status?: number }).status;
    if (status && status >= 400 && status < 500 && status !== 429) {
      return true;
    }
  }

  // Check for fetch Response errors
  if (error instanceof Error && error.message.includes('HTTP')) {
    const statusMatch = error.message.match(/HTTP (\d{3})/);
    if (statusMatch && statusMatch[1]) {
      const status = parseInt(statusMatch[1], 10);
      if (status >= 400 && status < 500 && status !== 429) {
        return true;
      }
    }
  }

  return false;
}

/**
 * Extract rate limit information from an error
 *
 * @param error - The error to extract rate limit info from
 * @returns Object containing rate limit detection status and details
 */
function extractRateLimitInfo(error: unknown): {
  isRateLimit: boolean;
  details?: {
    limit?: string;
    remaining?: string;
    reset?: string;
    message?: string;
  };
} {
  // Check for 429 status code
  if (error && typeof error === 'object' && 'status' in error) {
    const status = (error as { status?: number }).status;
    if (status === 429) {
      return {
        isRateLimit: true,
        details: {
          message: error instanceof Error ? error.message : 'Rate limit exceeded',
        },
      };
    }
  }

  // Check for rate limit keywords in error message
  if (error instanceof Error) {
    const message = error.message.toLowerCase();
    if (message.includes('quota') || message.includes('rate limit')) {
      // Try to extract OpenRouter-specific rate limit info from error message
      // OpenRouter format: "Rate limit exceeded: limit_rpd/..." or similar
      const rateLimitMatch = message.match(/rate limit exceeded:?\s*([^\n]+)/i);
      const limitInfo = rateLimitMatch?.[1] || undefined;

      return {
        isRateLimit: true,
        details: {
          message: limitInfo || error.message,
        },
      };
    }
  }

  return { isRateLimit: false };
}

/**
 * Check if an error is retryable (5xx server errors, network errors, rate limits)
 *
 * @param error - The error to check
 * @returns true if this error should be retried, false otherwise
 */
function isRetryableError(error: unknown): boolean {
  // API errors with 5xx status or 429 rate limit
  if (error && typeof error === 'object') {
    // Check status code
    if ('status' in error) {
      const status = (error as { status?: number }).status;
      if (status && (status >= 500 || status === 429)) {
        return true;
      }
    }

    // Check for rate limit keywords in error message
    if (error instanceof Error) {
      const message = error.message.toLowerCase();
      if (message.includes('quota') || message.includes('rate limit')) {
        return true;
      }
    }
  }

  // Network errors (ECONNREFUSED, ETIMEDOUT, etc.)
  if (error instanceof Error) {
    const message = error.message.toLowerCase();
    if (
      message.includes('network') ||
      message.includes('econnrefused') ||
      message.includes('etimedout') ||
      message.includes('enotfound') ||
      message.includes('timeout') ||
      message.includes('fetch failed')
    ) {
      return true;
    }
  }

  // Check for fetch Response errors with 5xx status
  if (error instanceof Error && error.message.includes('HTTP')) {
    const statusMatch = error.message.match(/HTTP (\d{3})/);
    if (statusMatch && statusMatch[1]) {
      const status = parseInt(statusMatch[1], 10);
      if (status >= 500 || status === 429) {
        return true;
      }
    }
  }

  return false;
}
