import { ModuleMetadata, Type } from "@nestjs/common";
import { StorageStrategy } from "@gune/storage-core";

/**
 * Storage module options
 */
export interface StorageModuleOptions {
	/** Name for this storage instance (for multi-storage support) */
	name?: string;
	/** Storage strategy to use */
	strategy: StorageStrategy;
	/** Whether this is the default/global storage */
	isGlobal?: boolean;
}

/**
 * Options factory for async configuration
 */
export interface StorageModuleOptionsFactory {
	createStorageOptions(): Promise<StorageModuleOptions> | StorageModuleOptions;
}

/**
 * Async storage module options
 */
export interface StorageModuleAsyncOptions extends Pick<ModuleMetadata, "imports"> {
	/** Name for this storage instance */
	name?: string;
	/** Whether this module should be global */
	isGlobal?: boolean;
	/** Factory function to create options */
	useFactory?: (...args: any[]) => Promise<StorageModuleOptions> | StorageModuleOptions;
	/** Dependencies to inject into useFactory */
	inject?: any[];
	/** Use existing options factory class */
	useExisting?: Type<StorageModuleOptionsFactory>;
	/** Use class as options factory */
	useClass?: Type<StorageModuleOptionsFactory>;
}
