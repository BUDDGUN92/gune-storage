import { RetryConfig } from "./types.js";
import { isRetryableError } from "./errors.js";
import { sleep } from "./utils.js";

/**
 * Default retry configuration
 */
export const DEFAULT_RETRY_CONFIG: Required<RetryConfig> = {
	maxAttempts: 3,
	initialDelay: 1000,
	maxDelay: 10000,
	backoffMultiplier: 2,
	retryableErrors: [],
};

/**
 * Execute a function with retry logic
 */
export async function withRetry<T>(fn: () => Promise<T>, config: RetryConfig = {}): Promise<T> {
	const { maxAttempts, initialDelay, maxDelay, backoffMultiplier, retryableErrors } = { ...DEFAULT_RETRY_CONFIG, ...config };

	let lastError: unknown;
	let delay = initialDelay;

	for (let attempt = 1; attempt <= maxAttempts; attempt++) {
		try {
			return await fn();
		} catch (error) {
			lastError = error;

			// Don't retry on last attempt
			if (attempt === maxAttempts) {
				break;
			}

			// Check if error is retryable
			if (!shouldRetry(error, retryableErrors)) {
				throw error;
			}

			// Wait before retrying
			await sleep(delay);

			// Exponential backoff
			delay = Math.min(delay * backoffMultiplier, maxDelay);
		}
	}

	throw lastError;
}

/**
 * Check if an error should be retried
 */
function shouldRetry(error: unknown, customPatterns: Array<string | RegExp>): boolean {
	// Check built-in retryable errors
	if (isRetryableError(error)) {
		return true;
	}

	// Check custom patterns
	if (error instanceof Error && customPatterns.length > 0) {
		return customPatterns.some((pattern) => {
			if (typeof pattern === "string") {
				return error.message.includes(pattern);
			}
			return pattern.test(error.message);
		});
	}

	return false;
}

/**
 * Retry decorator for class methods
 */
export function Retry(config: RetryConfig = {}) {
	return function (_target: any, _propertyKey: string, descriptor: PropertyDescriptor) {
		const originalMethod = descriptor.value;

		descriptor.value = async function (...args: any[]) {
			return withRetry(() => originalMethod.apply(this, args), config);
		};

		return descriptor;
	};
}
