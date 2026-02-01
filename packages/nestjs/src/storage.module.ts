import { DynamicModule, Module, Provider } from "@nestjs/common";
import { StorageFactory, StorageInstance } from "@gune/storage-core";
import { StorageModuleOptions, StorageModuleAsyncOptions, StorageModuleOptionsFactory } from "./interfaces.js";
import { getStorageToken } from "./decorators.js";

/**
 * NestJS Storage Module
 *
 * @example
 * ```typescript
 * // Synchronous configuration
 * StorageModule.forRoot({
 *   strategy: new S3Strategy({ ... }),
 *   isGlobal: true,
 * })
 *
 * // Async configuration
 * StorageModule.forRootAsync({
 *   imports: [ConfigModule],
 *   useFactory: (config: ConfigService) => ({
 *     strategy: new S3Strategy({
 *       region: config.get('AWS_REGION'),
 *       bucket: config.get('S3_BUCKET'),
 *       credentials: { ... },
 *     }),
 *   }),
 *   inject: [ConfigService],
 * })
 *
 * // Multi-storage configuration
 * StorageModule.forRoot({
 *   name: 'media',
 *   strategy: new S3Strategy({ ... }),
 * })
 * StorageModule.forRoot({
 *   name: 'temp',
 *   strategy: new LocalStrategy({ ... }),
 * })
 * ```
 */
@Module({})
export class StorageModule {
	/**
	 * Configure storage module synchronously
	 */
	static forRoot(options: StorageModuleOptions): DynamicModule {
		const { name, strategy, isGlobal = false } = options;

		// Register strategy in factory
		const strategyName = name ?? strategy.name;
		StorageFactory.register(strategyName, strategy);

		// Set as default if no name specified
		if (!name) {
			StorageFactory.setDefault(strategyName);
		}

		// Create provider
		const storageProvider: Provider = {
			provide: getStorageToken(name),
			useFactory: () => new StorageInstance(strategyName),
		};

		return {
			module: StorageModule,
			global: isGlobal,
			providers: [storageProvider],
			exports: [storageProvider],
		};
	}

	/**
	 * Configure storage module asynchronously
	 */
	static forRootAsync(options: StorageModuleAsyncOptions): DynamicModule {
		const { name, isGlobal = false } = options;

		// Create async providers
		const asyncProviders = this.createAsyncProviders(options);

		// Create storage provider
		const storageProvider: Provider = {
			provide: getStorageToken(name),
			useFactory: (moduleOptions: StorageModuleOptions) => {
				const { strategy } = moduleOptions;
				const strategyName = name ?? strategy.name;

				// Register strategy in factory
				StorageFactory.register(strategyName, strategy);

				// Set as default if no name specified
				if (!name) {
					StorageFactory.setDefault(strategyName);
				}

				return new StorageInstance(strategyName);
			},
			inject: [this.getOptionsToken(name)],
		};

		return {
			module: StorageModule,
			global: isGlobal,
			imports: options.imports ?? [],
			providers: [...asyncProviders, storageProvider],
			exports: [storageProvider],
		};
	}

	/**
	 * Create async providers for the module
	 */
	private static createAsyncProviders(options: StorageModuleAsyncOptions): Provider[] {
		if (options.useFactory) {
			return [
				{
					provide: this.getOptionsToken(options.name),
					useFactory: options.useFactory,
					inject: options.inject ?? [],
				},
			];
		}

		if (options.useExisting) {
			return [
				{
					provide: this.getOptionsToken(options.name),
					useFactory: async (factory: StorageModuleOptionsFactory) => factory.createStorageOptions(),
					inject: [options.useExisting],
				},
			];
		}

		if (options.useClass) {
			return [
				{
					provide: options.useClass,
					useClass: options.useClass,
				},
				{
					provide: this.getOptionsToken(options.name),
					useFactory: async (factory: StorageModuleOptionsFactory) => factory.createStorageOptions(),
					inject: [options.useClass],
				},
			];
		}

		throw new Error("Invalid StorageModule configuration. Must provide useFactory, useClass, or useExisting.");
	}

	/**
	 * Get options token for injection
	 */
	private static getOptionsToken(name?: string): string {
		return name ? `STORAGE_OPTIONS_${name}` : "STORAGE_OPTIONS";
	}
}
