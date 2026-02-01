import { Inject } from "@nestjs/common";

/**
 * Token prefix for storage injection
 */
export const STORAGE_TOKEN_PREFIX = "STORAGE_STRATEGY";

/**
 * Get storage injection token
 */
export function getStorageToken(name?: string): string {
	return name ? `${STORAGE_TOKEN_PREFIX}_${name}` : STORAGE_TOKEN_PREFIX;
}

/**
 * Decorator to inject storage strategy
 *
 * @example
 * ```typescript
 * constructor(@InjectStorage() private storage: StorageInstance) {}
 * constructor(@InjectStorage('media') private mediaStorage: StorageInstance) {}
 * ```
 */
export function InjectStorage(name?: string): ParameterDecorator {
	return Inject(getStorageToken(name));
}
