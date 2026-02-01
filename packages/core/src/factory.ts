import {
	StorageStrategy,
	BaseStorageConfig,
	FilePayload,
	UploadOptions,
	UploadResponse,
	DeleteOptions,
	SignedUrlOptions,
	ListOptions,
	ListResult,
} from "./types.js";
import { ConfigurationError } from "./errors.js";

/**
 * Storage factory for creating and managing storage strategies
 */
export class StorageFactory {
	private static strategies = new Map<string, StorageStrategy>();
	private static defaultStrategy?: string;

	/**
	 * Register a storage strategy
	 */
	static register(name: string, strategy: StorageStrategy): void {
		if (this.strategies.has(name)) {
			throw new ConfigurationError(`Strategy '${name}' is already registered`, name);
		}

		this.strategies.set(name, strategy);

		// Set as default if it's the first strategy
		if (!this.defaultStrategy) {
			this.defaultStrategy = name;
		}
	}

	/**
	 * Get a registered strategy by name
	 */
	static get(name?: string): StorageStrategy {
		const strategyName = name ?? this.defaultStrategy;

		if (!strategyName) {
			throw new ConfigurationError("No default strategy set. Register a strategy first.", "unknown");
		}

		const strategy = this.strategies.get(strategyName);

		if (!strategy) {
			throw new ConfigurationError(`Strategy '${strategyName}' not found`, strategyName);
		}

		return strategy;
	}

	/**
	 * Check if a strategy is registered
	 */
	static has(name: string): boolean {
		return this.strategies.has(name);
	}

	/**
	 * Set the default strategy
	 */
	static setDefault(name: string): void {
		if (!this.strategies.has(name)) {
			throw new ConfigurationError(`Cannot set default: strategy '${name}' not found`, name);
		}

		this.defaultStrategy = name;
	}

	/**
	 * Get all registered strategy names
	 */
	static list(): string[] {
		return Array.from(this.strategies.keys());
	}

	/**
	 * Unregister a strategy
	 */
	static unregister(name: string): boolean {
		const deleted = this.strategies.delete(name);

		// Clear default if it was deleted
		if (deleted && this.defaultStrategy === name) {
			this.defaultStrategy = this.strategies.keys().next().value;
		}

		return deleted;
	}

	/**
	 * Clear all registered strategies
	 */
	static clear(): void {
		this.strategies.clear();
		this.defaultStrategy = undefined;
	}

	/**
	 * Create a storage instance (convenience method)
	 */
	static create<T extends BaseStorageConfig>(strategy: StorageStrategy<T>, setAsDefault = true): StorageInstance {
		this.register(strategy.name, strategy);

		if (setAsDefault) {
			this.setDefault(strategy.name);
		}

		return new StorageInstance(strategy.name);
	}
}

/**
 * Storage instance that wraps a strategy
 */
export class StorageInstance {
	constructor(private readonly strategyName?: string) {}

	private getStrategy(): StorageStrategy {
		return StorageFactory.get(this.strategyName);
	}

	async uploadFile(file: FilePayload, options?: UploadOptions): Promise<UploadResponse> {
		return this.getStrategy().uploadFile(file, options);
	}

	async uploadMultiple(files: FilePayload[], options?: UploadOptions): Promise<UploadResponse[]> {
		return this.getStrategy().uploadMultiple(files, options);
	}

	async deleteFile(key: string, options?: DeleteOptions): Promise<void> {
		return this.getStrategy().deleteFile(key, options);
	}

	async deleteMultiple(keys: string[], options?: DeleteOptions): Promise<void> {
		return this.getStrategy().deleteMultiple(keys, options);
	}

	async getSignedUrl(key: string, options?: SignedUrlOptions): Promise<string> {
		return this.getStrategy().getSignedUrl(key, options);
	}

	async listFiles(options?: ListOptions): Promise<ListResult> {
		return this.getStrategy().listFiles(options);
	}

	async fileExists(key: string): Promise<boolean> {
		return this.getStrategy().fileExists(key);
	}

	async getMetadata(key: string): Promise<Record<string, unknown>> {
		return this.getStrategy().getMetadata(key);
	}

	on(event: string, listener: (...args: any[]) => void): this {
		this.getStrategy().on(event, listener);
		return this;
	}

	off(event: string, listener: (...args: any[]) => void): this {
		this.getStrategy().off(event, listener);
		return this;
	}
}
