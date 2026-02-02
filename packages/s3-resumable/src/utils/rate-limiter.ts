import { EventEmitter } from "events";

/**
 * Token bucket rate limiter for bandwidth throttling
 */
export class RateLimiter extends EventEmitter {
	private tokensAvailable: number;
	private lastRefillTime: number;
	private maxBytesPerSecond: number;
	private enabled: boolean;

	constructor(maxBytesPerSecond?: number) {
		super();
		this.maxBytesPerSecond = maxBytesPerSecond || 0;
		this.enabled = maxBytesPerSecond != null && maxBytesPerSecond > 0;
		this.tokensAvailable = this.maxBytesPerSecond;
		this.lastRefillTime = Date.now();
	}

	/**
	 * Consume tokens for a given number of bytes
	 * Waits if insufficient tokens are available
	 *
	 * @param bytes - Number of bytes to consume
	 * @returns Promise that resolves when tokens are available, with wait time in ms
	 */
	async consume(bytes: number): Promise<number> {
		if (!this.enabled) {
			return 0; // No throttling
		}

		// Refill tokens based on elapsed time
		this.refillTokens();

		// If we have enough tokens, consume immediately
		if (this.tokensAvailable >= bytes) {
			this.tokensAvailable -= bytes;
			return 0;
		}

		// Calculate wait time needed
		const tokensNeeded = bytes - this.tokensAvailable;
		const waitMs = (tokensNeeded / this.maxBytesPerSecond) * 1000;

		// Emit throttled event
		this.emit("throttled", {
			bytesRequested: bytes,
			tokensAvailable: this.tokensAvailable,
			waitMs,
			timestamp: new Date(),
		});

		// Wait for tokens to refill
		await new Promise((resolve) => setTimeout(resolve, waitMs));

		// Refill and consume
		this.refillTokens();
		this.tokensAvailable -= bytes;

		return waitMs;
	}

	/**
	 * Refill tokens based on elapsed time
	 */
	private refillTokens(): void {
		const now = Date.now();
		const elapsedSeconds = (now - this.lastRefillTime) / 1000;

		// Calculate tokens to add
		const tokensToAdd = elapsedSeconds * this.maxBytesPerSecond;

		// Refill up to max capacity
		this.tokensAvailable = Math.min(this.maxBytesPerSecond, this.tokensAvailable + tokensToAdd);

		this.lastRefillTime = now;
	}

	/**
	 * Update the rate limit dynamically
	 *
	 * @param newRate - New maximum bytes per second
	 */
	updateRateLimit(newRate: number): void {
		this.maxBytesPerSecond = newRate;
		this.enabled = newRate > 0;

		// Reset tokens
		this.tokensAvailable = newRate;
		this.lastRefillTime = Date.now();

		this.emit("rateUpdated", {
			newRate,
			timestamp: new Date(),
		});
	}

	/**
	 * Get current rate limit statistics
	 */
	getStats() {
		this.refillTokens(); // Ensure tokens are up to date
		return {
			maxBytesPerSecond: this.maxBytesPerSecond,
			currentTokens: this.tokensAvailable,
			utilization: this.enabled ? ((this.maxBytesPerSecond - this.tokensAvailable) / this.maxBytesPerSecond) * 100 : 0,
			isThrottling: this.tokensAvailable < this.maxBytesPerSecond * 0.1, // Less than 10% available
		};
	}

	/**
	 * Check if rate limiting is enabled
	 */
	isEnabled(): boolean {
		return this.enabled;
	}
}
