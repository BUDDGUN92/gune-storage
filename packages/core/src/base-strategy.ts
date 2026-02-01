import { StorageStrategy, BaseStorageConfig, FilePayload, UploadOptions, UploadResponse, DeleteOptions, UploadProgress } from "./types.js";
import { withRetry } from "./retry.js";
import { generateFileKey, normalizeFolder } from "./utils.js";

/**
 * Base class for storage strategies with common functionality
 */
export abstract class BaseStorageStrategy<TConfig extends BaseStorageConfig = BaseStorageConfig> extends StorageStrategy<TConfig> {
	/**
	 * Upload file with automatic retry and progress tracking
	 */
	async uploadFile(file: FilePayload, options?: UploadOptions): Promise<UploadResponse> {
		// Generate unique key
		const folder = options?.folder ? normalizeFolder(options.folder) : "";
		const key = generateFileKey(file.filename, folder);

		// Setup abort handling
		const abortPromise = options?.signal
			? new Promise<never>((_, reject) => {
					options.signal!.addEventListener("abort", () => {
						reject(new Error("Upload aborted"));
					});
			  })
			: null;

		// Execute upload with retry
		const uploadPromise = withRetry(() => this.executeUpload(file, key, options), this.config.retry);

		// Race between upload and abort
		const result = abortPromise ? await Promise.race([uploadPromise, abortPromise]) : await uploadPromise;

		return result;
	}

	/**
	 * Delete file with automatic retry
	 */
	async deleteFile(key: string, options?: DeleteOptions): Promise<void> {
		return withRetry(() => this.executeDelete(key, options), this.config.retry);
	}

	/**
	 * Execute the actual upload operation (to be implemented by subclasses)
	 */
	protected abstract executeUpload(file: FilePayload, key: string, options?: UploadOptions): Promise<UploadResponse>;

	/**
	 * Execute the actual delete operation (to be implemented by subclasses)
	 */
	protected abstract executeDelete(key: string, options?: DeleteOptions): Promise<void>;

	/**
	 * Emit upload progress
	 */
	protected emitProgress(loaded: number, total: number, callback?: (progress: UploadProgress) => void): void {
		const progress: UploadProgress = {
			loaded,
			total,
			percentage: Math.round((loaded / total) * 100),
		};

		this.emit("progress", progress);

		if (callback) {
			callback(progress);
		}
	}

	/**
	 * Log debug message
	 */
	protected debug(message: string, context?: Record<string, unknown>): void {
		this.config.logger?.debug(`[${this.name}] ${message}`, context);
	}

	/**
	 * Log info message
	 */
	protected info(message: string, context?: Record<string, unknown>): void {
		this.config.logger?.info(`[${this.name}] ${message}`, context);
	}

	/**
	 * Log warning message
	 */
	protected warn(message: string, context?: Record<string, unknown>): void {
		this.config.logger?.warn(`[${this.name}] ${message}`, context);
	}

	/**
	 * Log error message
	 */
	protected error(message: string, error?: Error, context?: Record<string, unknown>): void {
		this.config.logger?.error(`[${this.name}] ${message}`, error, context);
	}
}
