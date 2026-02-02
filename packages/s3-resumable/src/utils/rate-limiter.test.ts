import { describe, it, expect, beforeEach, vi, afterEach } from "vitest";
import { RateLimiter } from "./rate-limiter.js";

describe("RateLimiter", () => {
	beforeEach(() => {
		vi.useFakeTimers();
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	describe("Constructor", () => {
		it("should initialize with rate limit", () => {
			const limiter = new RateLimiter(1024 * 1024); // 1 MB/s
			expect(limiter).toBeDefined();
		});

		it("should start with full token bucket", () => {
			const maxRate = 1024 * 1024; // 1 MB/s
			const limiter = new RateLimiter(maxRate);
			const stats = limiter.getStats();
			expect(stats.currentTokens).toBe(maxRate);
		});
	});

	describe("consume", () => {
		it("should allow consumption within limit", async () => {
			const limiter = new RateLimiter(1024 * 1024); // 1 MB/s
			const bytes = 512 * 1024; // 512 KB

			const waitMs = await limiter.consume(bytes);
			expect(waitMs).toBe(0); // No wait needed
		});

		it("should throttle when exceeding capacity", async () => {
			const maxRate = 1024 * 1024; // 1 MB/s
			const limiter = new RateLimiter(maxRate);

			// Consume entire bucket
			await limiter.consume(maxRate);

			// Try to consume more - should throttle
			const throttled = vi.fn();
			limiter.on("throttled", throttled);

			const consumePromise = limiter.consume(512 * 1024);

			// Should not resolve immediately
			let resolved = false;
			consumePromise.then(() => {
				resolved = true;
			});

			await vi.advanceTimersByTimeAsync(100);
			expect(resolved).toBe(false);
			expect(throttled).toHaveBeenCalled();
		});

		it("should refill tokens over time", async () => {
			const maxRate = 1024 * 1024; // 1 MB/s
			const limiter = new RateLimiter(maxRate);

			// Consume all tokens
			await limiter.consume(maxRate);

			// Wait 500ms - should refill half
			await vi.advanceTimersByTimeAsync(500);

			const stats = limiter.getStats();
			expect(stats.currentTokens).toBeCloseTo(maxRate * 0.5, -3);
		});

		it("should emit throttled event with correct data", async () => {
			const maxRate = 1024 * 1024; // 1 MB/s
			const limiter = new RateLimiter(maxRate);

			await limiter.consume(maxRate);

			const throttled = vi.fn();
			limiter.on("throttled", throttled);

			limiter.consume(512 * 1024);

			await vi.advanceTimersByTimeAsync(100);

			expect(throttled).toHaveBeenCalledWith(
				expect.objectContaining({
					waitMs: expect.any(Number),
					tokensAvailable: expect.any(Number),
					bytesRequested: 512 * 1024,
					timestamp: expect.any(Date),
				}),
			);
		});
	});

	describe("updateRateLimit", () => {
		it("should update rate limit dynamically", () => {
			const limiter = new RateLimiter(1024 * 1024); // 1 MB/s

			limiter.updateRateLimit(2 * 1024 * 1024); // 2 MB/s

			const stats = limiter.getStats();
			expect(stats.maxBytesPerSecond).toBe(2 * 1024 * 1024);
		});

		it("should adjust current tokens when increasing limit", () => {
			const limiter = new RateLimiter(1024 * 1024); // 1 MB/s

			const statsBefore = limiter.getStats();
			limiter.updateRateLimit(2 * 1024 * 1024); // Double the rate
			const statsAfter = limiter.getStats();

			expect(statsAfter.currentTokens).toBe(2 * 1024 * 1024);
		});

		it("should cap current tokens when decreasing limit", async () => {
			const limiter = new RateLimiter(2 * 1024 * 1024); // 2 MB/s

			limiter.updateRateLimit(1024 * 1024); // Halve the rate

			const stats = limiter.getStats();
			expect(stats.currentTokens).toBeLessThanOrEqual(1024 * 1024);
		});
	});

	describe("getStats", () => {
		it("should return correct statistics", () => {
			const maxRate = 1024 * 1024; // 1 MB/s
			const limiter = new RateLimiter(maxRate);

			const stats = limiter.getStats();

			expect(stats).toEqual({
				maxBytesPerSecond: maxRate,
				currentTokens: maxRate,
				utilization: 0,
				isThrottling: false,
			});
		});

		it("should calculate utilization correctly", async () => {
			const maxRate = 1024 * 1024; // 1 MB/s
			const limiter = new RateLimiter(maxRate);

			await limiter.consume(512 * 1024); // Consume half

			const stats = limiter.getStats();
			expect(stats.utilization).toBeCloseTo(50, 0);
		});

		it("should indicate throttling state", async () => {
			const maxRate = 1024 * 1024; // 1 MB/s
			const limiter = new RateLimiter(maxRate);

			await limiter.consume(maxRate);

			// Try to consume more
			limiter.consume(512 * 1024);

			await vi.advanceTimersByTimeAsync(50);

			const stats = limiter.getStats();
			expect(stats.isThrottling).toBe(true);
		});
	});

	describe("Token refill behavior", () => {
		it("should not exceed max tokens when refilling", async () => {
			const maxRate = 1024 * 1024; // 1 MB/s
			const limiter = new RateLimiter(maxRate);

			// Wait long time without consuming
			await vi.advanceTimersByTimeAsync(5000);

			const stats = limiter.getStats();
			expect(stats.currentTokens).toBeLessThanOrEqual(maxRate);
		});

		it("should handle multiple small consumptions", async () => {
			const maxRate = 1024 * 1024; // 1 MB/s
			const limiter = new RateLimiter(maxRate);

			const bytes = 100 * 1024; // 100 KB chunks

			for (let i = 0; i < 5; i++) {
				await limiter.consume(bytes);
			}

			const stats = limiter.getStats();
			expect(stats.currentTokens).toBeLessThan(maxRate);
		});
	});
});
