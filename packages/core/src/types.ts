import { Readable } from "stream";
import { EventEmitter } from "events";

/**
 * File payload for upload operations
 */
export interface FilePayload {
	/** Readable stream of file content */
	stream: Readable;
	/** Original filename */
	filename: string;
	/** MIME type of the file */
	contentType: string;
	/** File size in bytes (optional, will be calculated if not provided) */
	size?: number;
}

/**
 * Metadata for uploaded files
 */
export interface FileMetadata {
	/** Cache-Control header */
	cacheControl?: string;
	/** Content-Disposition header */
	contentDisposition?: string;
	/** Custom metadata tags */
	tags?: Record<string, string>;
	/** Custom HTTP headers */
	headers?: Record<string, string>;
}

/**
 * Response from upload operations
 */
export interface UploadResponse {
	/** Unique identifier/key for the file */
	key: string;
	/** Publicly accessible URL */
	url: string;
	/** Storage provider name */
	provider: string;
	/** File size in bytes */
	size: number;
	/** MIME type */
	contentType: string;
	/** Upload timestamp */
	uploadedAt: Date;
	/** Optional metadata */
	metadata?: Record<string, unknown>;
}

/**
 * Upload progress event
 */
export interface UploadProgress {
	/** Bytes uploaded so far */
	loaded: number;
	/** Total bytes to upload */
	total: number;
	/** Progress percentage (0-100) */
	percentage: number;
}

/**
 * Options for upload operations
 */
export interface UploadOptions {
	/** Folder/prefix for organizing files */
	folder?: string;
	/** Additional metadata */
	metadata?: FileMetadata;
	/** Progress callback */
	onProgress?: (progress: UploadProgress) => void;
	/** Abort signal for cancellation */
	signal?: AbortSignal;
}

/**
 * Options for generating signed URLs
 */
export interface SignedUrlOptions {
	/** Expiration time in seconds */
	expiresIn?: number;
	/** Content-Type to enforce */
	contentType?: string;
	/** Content-Disposition header */
	contentDisposition?: string;
}

/**
 * Options for delete operations
 */
export interface DeleteOptions {
	/** Whether to ignore errors if file doesn't exist */
	ignoreNotFound?: boolean;
}

/**
 * Options for listing files
 */
export interface ListOptions {
	/** Folder/prefix to filter by */
	prefix?: string;
	/** Maximum number of results */
	limit?: number;
	/** Continuation token for pagination */
	continuationToken?: string;
}

/**
 * Result from list operations
 */
export interface ListResult {
	/** Array of file keys */
	files: Array<{
		key: string;
		size: number;
		lastModified: Date;
		contentType?: string;
	}>;
	/** Continuation token for next page */
	continuationToken?: string;
	/** Whether there are more results */
	hasMore: boolean;
}

/**
 * Configuration for retry logic
 */
export interface RetryConfig {
	/** Maximum number of retry attempts */
	maxAttempts?: number;
	/** Initial delay in milliseconds */
	initialDelay?: number;
	/** Maximum delay in milliseconds */
	maxDelay?: number;
	/** Backoff multiplier */
	backoffMultiplier?: number;
	/** Whether to retry on specific errors */
	retryableErrors?: Array<string | RegExp>;
}

/**
 * Base configuration for storage strategies
 */
export interface BaseStorageConfig {
	/** Retry configuration */
	retry?: RetryConfig;
	/** Custom logger */
	logger?: StorageLogger;
}

/**
 * Logger interface for storage operations
 */
export interface StorageLogger {
	debug(message: string, context?: Record<string, unknown>): void;
	info(message: string, context?: Record<string, unknown>): void;
	warn(message: string, context?: Record<string, unknown>): void;
	error(message: string, error?: Error, context?: Record<string, unknown>): void;
}

/**
 * Abstract storage strategy interface
 * @template TConfig - Strategy-specific configuration type
 */
export abstract class StorageStrategy<TConfig extends BaseStorageConfig = BaseStorageConfig> {
	/** Strategy name/identifier */
	abstract readonly name: string;

	/** Configuration */
	protected config: TConfig;

	/** Event emitter for progress and errors */
	protected events: EventEmitter;

	constructor(config: TConfig) {
		this.config = config;
		this.events = new EventEmitter();
	}

	/**
	 * Initialize the storage strategy
	 * Override this method for async initialization (e.g., validating credentials)
	 */
	async initialize(): Promise<void> {
		// Default implementation does nothing
	}

	/**
	 * Upload a single file
	 */
	abstract uploadFile(file: FilePayload, options?: UploadOptions): Promise<UploadResponse>;

	/**
	 * Upload multiple files in parallel
	 */
	async uploadMultiple(files: FilePayload[], options?: UploadOptions): Promise<UploadResponse[]> {
		return Promise.all(files.map((file) => this.uploadFile(file, options)));
	}

	/**
	 * Delete a file by key
	 */
	abstract deleteFile(key: string, options?: DeleteOptions): Promise<void>;

	/**
	 * Delete multiple files in parallel
	 */
	async deleteMultiple(keys: string[], options?: DeleteOptions): Promise<void> {
		await Promise.all(keys.map((key) => this.deleteFile(key, options)));
	}

	/**
	 * Generate a signed URL for temporary access
	 * @throws {Error} If not supported by the strategy
	 */
	async getSignedUrl(_key: string, _options?: SignedUrlOptions): Promise<string> {
		throw new Error(`Signed URLs are not supported by ${this.name} strategy`);
	}

	/**
	 * List files in storage
	 * @throws {Error} If not supported by the strategy
	 */
	async listFiles(_options?: ListOptions): Promise<ListResult> {
		throw new Error(`Listing files is not supported by ${this.name} strategy`);
	}

	/**
	 * Check if a file exists
	 */
	async fileExists(key: string): Promise<boolean> {
		try {
			await this.getSignedUrl(key);
			return true;
		} catch {
			return false;
		}
	}

	/**
	 * Get file metadata
	 * @throws {Error} If not supported by the strategy
	 */
	async getMetadata(_key: string): Promise<Record<string, unknown>> {
		throw new Error(`Getting metadata is not supported by ${this.name} strategy`);
	}

	/**
	 * Register event listener
	 */
	on(event: string, listener: (...args: any[]) => void): this {
		this.events.on(event, listener);
		return this;
	}

	/**
	 * Remove event listener
	 */
	off(event: string, listener: (...args: any[]) => void): this {
		this.events.off(event, listener);
		return this;
	}

	/**
	 * Emit event
	 */
	protected emit(event: string, ...args: any[]): boolean {
		return this.events.emit(event, ...args);
	}
}
