import type { S3StorageConfig } from "@gune/storage-s3";
import type { PartRetryConfig, VerificationRetryConfig, ShutdownStrategy } from "@gune/storage-core";

/**
 * Redis connection configuration
 */
export interface RedisConfig {
	/** Redis host */
	host?: string;
	/** Redis port */
	port?: number;
	/** Redis URL (alternative to host/port) */
	url?: string;
	/** Redis password */
	password?: string;
	/** Redis database number */
	database?: number;
}

/**
 * Resumable upload configuration
 */
export interface ResumableConfig {
	/** Redis connection configuration */
	redis: RedisConfig;
	/** Session TTL in seconds (default: 604800 - 7 days) */
	sessionTtl?: number;
	/** Part size in bytes (default: 5MB, auto-optimized if autoOptimizePartSize is true) */
	partSize?: number;
	/** Automatically optimize part size based on file size (default: true) */
	autoOptimizePartSize?: boolean;
	/** Maximum concurrent part uploads (default: 4) */
	maxConcurrentParts?: number;
	/** Chunk buffer size in bytes for in-memory buffering (default: 10MB) */
	chunkBufferSize?: number;
	/** Maximum bytes per second for bandwidth throttling (optional) */
	maxBytesPerSecond?: number;
	/** Verify checksums using SHA256 (default: false) */
	verifyChecksums?: boolean;
	/** Part-specific retry configuration */
	partRetry?: PartRetryConfig;
	/** Maximum buffered chunks for backpressure (default: 3) */
	maxBufferedChunks?: number;
	/** Shutdown strategy (default: 'wait') */
	shutdownStrategy?: ShutdownStrategy;
	/** Verification cache TTL in seconds (default: 300 - 5 minutes) */
	verificationCacheTtl?: number;
	/** Verification retry configuration for replication lag */
	verificationRetry?: VerificationRetryConfig;
	/** Enable automatic cleanup of expired sessions (default: true) */
	enableAutoCleanup?: boolean;
	/** Cleanup interval in milliseconds (default: 3600000 - 1 hour) */
	cleanupInterval?: number;
	/** Run cleanup on startup (default: true) */
	cleanupOnStartup?: boolean;
	/** Lock timeout in milliseconds (default: 30000 - 30 seconds) */
	lockTimeout?: number;
}

/**
 * Configuration for ResumableS3StorageStrategy
 */
export interface ResumableS3Config extends S3StorageConfig {
	/** Resumable upload configuration */
	resumable: ResumableConfig;
}
