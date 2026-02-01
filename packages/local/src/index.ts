import * as fs from "fs/promises";
import * as fsSync from "fs";
import * as path from "path";
import { pipeline } from "stream/promises";
import {
	BaseStorageStrategy,
	BaseStorageConfig,
	FilePayload,
	UploadOptions,
	UploadResponse,
	DeleteOptions,
	ListOptions,
	ListResult,
	UploadError,
	DeleteError,
	FileNotFoundError,
	ConfigurationError,
	joinPath,
} from "@gune/storage-core";

/**
 * Configuration for local storage strategy
 */
export interface LocalStorageConfig extends BaseStorageConfig {
	/** Base directory for file storage */
	basePath: string;
	/** Base URL for accessing files (e.g., '/storage' or 'https://example.com/storage') */
	baseUrl: string;
	/** Enable disk quota checking */
	enableQuotaCheck?: boolean;
	/** Maximum storage size in bytes */
	maxStorageSize?: number;
	/** File permissions (default: 0o644) */
	fileMode?: number;
	/** Directory permissions (default: 0o755) */
	dirMode?: number;
}

/**
 * Local filesystem storage strategy
 */
export class LocalStorageStrategy extends BaseStorageStrategy<LocalStorageConfig> {
	readonly name = "local";

	constructor(config: LocalStorageConfig) {
		super(config);

		if (!config.basePath) {
			throw new ConfigurationError("basePath is required for local storage", this.name);
		}

		if (!config.baseUrl) {
			throw new ConfigurationError("baseUrl is required for local storage", this.name);
		}
	}

	/**
	 * Initialize storage (create base directory)
	 */
	override async initialize(): Promise<void> {
		try {
			await fs.mkdir(this.config.basePath, {
				recursive: true,
				mode: this.config.dirMode ?? 0o755,
			});
			this.info("Initialized local storage", { basePath: this.config.basePath });
		} catch (error) {
			throw new ConfigurationError(`Failed to initialize local storage: ${(error as Error).message}`, this.name);
		}
	}

	/**
	 * Execute upload operation
	 */
	protected async executeUpload(file: FilePayload, key: string, options?: UploadOptions): Promise<UploadResponse> {
		const filePath = path.join(this.config.basePath, key);
		const dirPath = path.dirname(filePath);

		try {
			// Check disk quota if enabled
			if (this.config.enableQuotaCheck && this.config.maxStorageSize) {
				await this.checkQuota(file.size);
			}

			// Create directory structure
			await fs.mkdir(dirPath, {
				recursive: true,
				mode: this.config.dirMode ?? 0o755,
			});

			// Write file with progress tracking
			let bytesWritten = 0;
			const totalSize = file.size ?? 0;

			const writeStream = fsSync.createWriteStream(filePath, {
				mode: this.config.fileMode ?? 0o644,
			});

			// Track progress
			file.stream.on("data", (chunk: Buffer) => {
				bytesWritten += chunk.length;
				if (totalSize > 0 && options?.onProgress) {
					this.emitProgress(bytesWritten, totalSize, options.onProgress);
				}
			});

			// Pipe stream to file
			await pipeline(file.stream, writeStream);

			// Get file stats
			const stats = await fs.stat(filePath);

			// Construct public URL
			const url = this.constructUrl(key);

			this.info("File uploaded successfully", { key, size: stats.size });

			return {
				key,
				url,
				provider: this.name,
				size: stats.size,
				contentType: file.contentType,
				uploadedAt: new Date(),
				metadata: {
					path: filePath,
				},
			};
		} catch (error) {
			this.error("Upload failed", error as Error, { key });
			throw new UploadError(`Failed to upload file: ${(error as Error).message}`, this.name, key);
		}
	}

	/**
	 * Execute delete operation
	 */
	protected async executeDelete(key: string, options?: DeleteOptions): Promise<void> {
		const filePath = path.join(this.config.basePath, key);

		try {
			await fs.unlink(filePath);
			this.info("File deleted successfully", { key });

			// Try to remove empty parent directories
			await this.cleanupEmptyDirs(path.dirname(filePath));
		} catch (error: any) {
			if (error.code === "ENOENT" && options?.ignoreNotFound) {
				this.debug("File not found, ignoring", { key });
				return;
			}

			if (error.code === "ENOENT") {
				throw new FileNotFoundError(this.name, key);
			}

			this.error("Delete failed", error, { key });
			throw new DeleteError(`Failed to delete file: ${error.message}`, this.name, key);
		}
	}

	/**
	 * List files in storage
	 */
	override async listFiles(options?: ListOptions): Promise<ListResult> {
		const prefix = options?.prefix ? joinPath(options.prefix) : "";
		const searchPath = path.join(this.config.basePath, prefix);
		const limit = options?.limit ?? 1000;

		try {
			const files: ListResult["files"] = [];
			await this.scanDirectory(searchPath, this.config.basePath, files, limit);

			return {
				files: files.slice(0, limit),
				hasMore: files.length > limit,
			};
		} catch (error) {
			this.error("List files failed", error as Error, { prefix });
			throw new UploadError(`Failed to list files: ${(error as Error).message}`, this.name, undefined);
		}
	}

	/**
	 * Check if file exists
	 */
	override async fileExists(key: string): Promise<boolean> {
		const filePath = path.join(this.config.basePath, key);

		try {
			await fs.access(filePath, fsSync.constants.F_OK);
			return true;
		} catch {
			return false;
		}
	}

	/**
	 * Get file metadata
	 */
	override async getMetadata(key: string): Promise<Record<string, unknown>> {
		const filePath = path.join(this.config.basePath, key);

		try {
			const stats = await fs.stat(filePath);

			return {
				size: stats.size,
				createdAt: stats.birthtime,
				modifiedAt: stats.mtime,
				accessedAt: stats.atime,
				mode: stats.mode,
				isFile: stats.isFile(),
				isDirectory: stats.isDirectory(),
			};
		} catch (error: any) {
			if (error.code === "ENOENT") {
				throw new FileNotFoundError(this.name, key);
			}
			throw error;
		}
	}

	/**
	 * Construct public URL for a file
	 */
	private constructUrl(key: string): string {
		const baseUrl = this.config.baseUrl.replace(/\/$/, "");
		const normalizedKey = key.replace(/^\//, "");
		return `${baseUrl}/${normalizedKey}`;
	}

	/**
	 * Check disk quota
	 */
	private async checkQuota(additionalSize?: number): Promise<void> {
		if (!this.config.maxStorageSize) return;

		try {
			const currentSize = await this.calculateTotalSize(this.config.basePath);
			const requiredSize = currentSize + (additionalSize ?? 0);

			if (requiredSize > this.config.maxStorageSize) {
				throw new Error(`Quota exceeded: ${requiredSize} bytes (max: ${this.config.maxStorageSize})`);
			}
		} catch (error) {
			this.warn("Quota check failed", { error: (error as Error).message });
		}
	}

	/**
	 * Calculate total size of directory
	 */
	private async calculateTotalSize(dirPath: string): Promise<number> {
		let totalSize = 0;

		try {
			const entries = await fs.readdir(dirPath, { withFileTypes: true });

			for (const entry of entries) {
				const entryPath = path.join(dirPath, entry.name);

				if (entry.isDirectory()) {
					totalSize += await this.calculateTotalSize(entryPath);
				} else if (entry.isFile()) {
					const stats = await fs.stat(entryPath);
					totalSize += stats.size;
				}
			}
		} catch {
			// Ignore errors
		}

		return totalSize;
	}

	/**
	 * Recursively scan directory for files
	 */
	private async scanDirectory(dirPath: string, basePath: string, files: ListResult["files"], limit: number): Promise<void> {
		if (files.length >= limit) return;

		try {
			const entries = await fs.readdir(dirPath, { withFileTypes: true });

			for (const entry of entries) {
				if (files.length >= limit) break;

				const entryPath = path.join(dirPath, entry.name);

				if (entry.isDirectory()) {
					await this.scanDirectory(entryPath, basePath, files, limit);
				} else if (entry.isFile()) {
					const stats = await fs.stat(entryPath);
					const relativePath = path.relative(basePath, entryPath);

					files.push({
						key: relativePath.replace(/\\/g, "/"),
						size: stats.size,
						lastModified: stats.mtime,
					});
				}
			}
		} catch {
			// Ignore errors for inaccessible directories
		}
	}

	/**
	 * Remove empty parent directories
	 */
	private async cleanupEmptyDirs(dirPath: string): Promise<void> {
		// Don't remove base directory
		if (dirPath === this.config.basePath) return;

		try {
			const entries = await fs.readdir(dirPath);

			// Only remove if directory is empty
			if (entries.length === 0) {
				await fs.rmdir(dirPath);
				// Recursively check parent
				await this.cleanupEmptyDirs(path.dirname(dirPath));
			}
		} catch {
			// Ignore errors
		}
	}
}
