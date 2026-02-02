import { UploadLimitExceededError } from "@gune/storage-core";

/**
 * S3 constraints
 */
export const S3_LIMITS = {
	MAX_FILE_SIZE: 5 * 1024 * 1024 * 1024 * 1024, // 5 TB
	MAX_PARTS: 10000,
	MIN_PART_SIZE: 5 * 1024 * 1024, // 5 MB
} as const;

/**
 * Memory presets for buffered chunks calculation
 */
const MEMORY_PRESETS = {
	LOW: { memory: 512, chunks: 2 },
	MEDIUM: { memory: 2048, chunks: 3 },
	HIGH: { memory: 8192, chunks: 5 },
} as const;

/**
 * Calculate optimal part size based on file size to stay within S3 limits
 *
 * @param fileSize - Total file size in bytes
 * @param configuredPartSize - User-configured part size (optional)
 * @param autoOptimize - Whether to automatically optimize part size
 * @returns Optimal part size in bytes
 */
export function calculateOptimalPartSize(fileSize: number, configuredPartSize?: number, autoOptimize: boolean = true): number {
	// If auto-optimization disabled, use configured size or default
	if (!autoOptimize) {
		return configuredPartSize || S3_LIMITS.MIN_PART_SIZE;
	}

	// Calculate part size to stay under 9000 parts (buffer for 10K limit)
	const optimalSize = Math.ceil(fileSize / 9000);

	// Ensure part size is at least 5MB (S3 minimum)
	const partSize = Math.max(S3_LIMITS.MIN_PART_SIZE, optimalSize);

	// If user provided a size and it's larger, use that
	if (configuredPartSize && configuredPartSize > partSize) {
		return configuredPartSize;
	}

	return partSize;
}

/**
 * Validate upload limits against S3 constraints
 *
 * @param fileSize - Total file size in bytes
 * @param partSize - Part size in bytes
 * @throws {UploadLimitExceededError} If limits are exceeded
 */
export function validateUploadLimits(fileSize: number, partSize: number): void {
	// Check file size limit
	if (fileSize > S3_LIMITS.MAX_FILE_SIZE) {
		throw new UploadLimitExceededError(
			`File size ${fileSize} bytes exceeds S3 maximum of ${S3_LIMITS.MAX_FILE_SIZE} bytes (5 TB)`,
			"s3-resumable",
			fileSize,
			S3_LIMITS.MAX_FILE_SIZE,
		);
	}

	// Calculate number of parts needed
	const partsCount = Math.ceil(fileSize / partSize);

	// Check parts limit
	if (partsCount > S3_LIMITS.MAX_PARTS) {
		const suggestedPartSize = Math.ceil(fileSize / 9000);
		throw new UploadLimitExceededError(
			`Upload would require ${partsCount} parts, exceeding S3 maximum of ${S3_LIMITS.MAX_PARTS}. ` +
				`Consider increasing part size to at least ${suggestedPartSize} bytes.`,
			"s3-resumable",
			partsCount,
			S3_LIMITS.MAX_PARTS,
			{ suggestedPartSize },
		);
	}

	// Warn if part size is below minimum (except for single-part files)
	if (partSize < S3_LIMITS.MIN_PART_SIZE && fileSize > S3_LIMITS.MIN_PART_SIZE) {
		throw new UploadLimitExceededError(
			`Part size ${partSize} bytes is below S3 minimum of ${S3_LIMITS.MIN_PART_SIZE} bytes (5 MB)`,
			"s3-resumable",
			partSize,
			S3_LIMITS.MIN_PART_SIZE,
		);
	}
}

/**
 * Calculate optimal number of buffered chunks based on available memory
 *
 * @param availableMemoryBytes - Available memory in bytes
 * @param partSize - Size of each part in bytes
 * @returns Optimal number of buffered chunks
 */
export function calculateOptimalBufferedChunks(availableMemoryBytes: number, _partSize: number): number {
	const availableMemoryMB = availableMemoryBytes / (1024 * 1024);

	// Use presets based on available memory
	if (availableMemoryMB < MEMORY_PRESETS.LOW.memory) {
		return MEMORY_PRESETS.LOW.chunks;
	} else if (availableMemoryMB < MEMORY_PRESETS.MEDIUM.memory) {
		return MEMORY_PRESETS.MEDIUM.chunks;
	} else if (availableMemoryMB < MEMORY_PRESETS.HIGH.memory) {
		return 4;
	} else {
		return MEMORY_PRESETS.HIGH.chunks;
	}
}

/**
 * Get memory preset information
 */
export function getMemoryPresets() {
	return MEMORY_PRESETS;
}

/**
 * Get S3 limits information
 */
export function getS3Limits() {
	return S3_LIMITS;
}
