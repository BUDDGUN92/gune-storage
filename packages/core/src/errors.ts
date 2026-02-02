/**
 * Base error class for storage operations
 */
export class StorageError extends Error {
	constructor(message: string, public readonly code: string, public readonly provider: string, public readonly context?: Record<string, unknown>) {
		super(message);
		this.name = "StorageError";
		Error.captureStackTrace(this, this.constructor);
	}
}

/**
 * Error thrown when upload fails
 */
export class UploadError extends StorageError {
	constructor(message: string, provider: string, public readonly key?: string, context?: Record<string, unknown>) {
		super(message, "UPLOAD_ERROR", provider, context);
		this.name = "UploadError";
	}
}

/**
 * Error thrown when delete fails
 */
export class DeleteError extends StorageError {
	constructor(message: string, provider: string, public readonly key: string, context?: Record<string, unknown>) {
		super(message, "DELETE_ERROR", provider, context);
		this.name = "DeleteError";
	}
}

/**
 * Error thrown when file not found
 */
export class FileNotFoundError extends StorageError {
	constructor(provider: string, public readonly key: string) {
		super(`File not found: ${key}`, "FILE_NOT_FOUND", provider, { key });
		this.name = "FileNotFoundError";
	}
}

/**
 * Error thrown when configuration is invalid
 */
export class ConfigurationError extends StorageError {
	constructor(message: string, provider: string, context?: Record<string, unknown>) {
		super(message, "CONFIGURATION_ERROR", provider, context);
		this.name = "ConfigurationError";
	}
}

/**
 * Error thrown when operation is not supported
 */
export class UnsupportedOperationError extends StorageError {
	constructor(operation: string, provider: string) {
		super(`Operation '${operation}' is not supported by ${provider}`, "UNSUPPORTED_OPERATION", provider, { operation });
		this.name = "UnsupportedOperationError";
	}
}

/**
 * Error thrown when upload exceeds provider limits
 */
export class UploadLimitExceededError extends StorageError {
	constructor(message: string, provider: string, public readonly fileSize: number, public readonly limit: number, context?: Record<string, unknown>) {
		super(message, "UPLOAD_LIMIT_EXCEEDED", provider, { ...context, fileSize, limit });
		this.name = "UploadLimitExceededError";
	}
}

/**
 * Check if an error is retryable
 */
export function isRetryableError(error: unknown): boolean {
	if (error instanceof StorageError) {
		return ["NETWORK_ERROR", "TIMEOUT", "SERVICE_UNAVAILABLE"].includes(error.code);
	}

	if (error instanceof Error) {
		const retryablePatterns = [/network/i, /timeout/i, /ECONNREFUSED/i, /ENOTFOUND/i, /ETIMEDOUT/i, /socket hang up/i, /503/, /429/];

		return retryablePatterns.some((pattern) => pattern.test(error.message));
	}

	return false;
}
