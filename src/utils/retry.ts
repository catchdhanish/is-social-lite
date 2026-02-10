/**
 * Retry a function with exponential backoff
 *
 * @param fn - Async function to retry
 * @param maxRetries - Maximum number of retry attempts (default: 3)
 * @param initialDelay - Initial delay in milliseconds (default: 1000ms)
 * @returns Promise resolving to the function result
 * @throws The last error if all retries are exhausted
 */
export async function retryWithExponentialBackoff<T>(
  fn: () => Promise<T>,
  maxRetries: number = 3,
  initialDelay: number = 1000
): Promise<T> {
  let lastError: Error | null = null;

  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      // Attempt to execute the function
      return await fn();
    } catch (error) {
      lastError = error instanceof Error ? error : new Error('Unknown error');

      // Check if this is a 4xx client error - don't retry these
      if (isClientError(error)) {
        console.error(`Client error (4xx) detected, not retrying: ${lastError.message}`);
        throw lastError;
      }

      // Check if this is a retryable error (5xx server errors, network errors)
      if (!isRetryableError(error)) {
        console.error(`Non-retryable error detected, not retrying: ${lastError.message}`);
        throw lastError;
      }

      // If we have more retries left, wait with exponential backoff
      if (attempt < maxRetries - 1) {
        const delay = initialDelay * Math.pow(2, attempt);
        console.log(`Retry attempt ${attempt + 1}/${maxRetries} after ${delay}ms delay: ${lastError.message}`);
        await new Promise((resolve) => setTimeout(resolve, delay));
        continue;
      }
    }
  }

  // All retries exhausted, throw the last error
  console.error(`All ${maxRetries} retry attempts exhausted`);
  throw new Error(
    `Failed after ${maxRetries} attempts: ${lastError?.message || 'Unknown error'}`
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
