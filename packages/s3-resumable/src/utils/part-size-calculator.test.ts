import { describe, it, expect } from "vitest";
import { calculateOptimalPartSize, validateUploadLimits, calculateOptimalBufferedChunks, S3_LIMITS } from "./part-size-calculator.js";
import { UploadLimitExceededError } from "@gune/storage-core";

describe("Part Size Calculator", () => {
	describe("calculateOptimalPartSize", () => {
		it("should return minimum part size for small files", () => {
			const fileSize = 100 * 1024 * 1024; // 100 MB
			const partSize = calculateOptimalPartSize(fileSize);
			expect(partSize).toBe(S3_LIMITS.MIN_PART_SIZE);
		});

		it("should calculate optimal part size for large files", () => {
			const fileSize = 500 * 1024 * 1024 * 1024; // 500 GB
			const partSize = calculateOptimalPartSize(fileSize);
			// Should be >= minimum part size
			expect(partSize).toBeGreaterThanOrEqual(S3_LIMITS.MIN_PART_SIZE);
			// Should result in <= 9000 parts (leaving buffer below 10K limit)
			const estimatedParts = Math.ceil(fileSize / partSize);
			expect(estimatedParts).toBeLessThanOrEqual(9000);
		});

		it("should handle files near max size", () => {
			const fileSize = 4.5 * 1024 * 1024 * 1024 * 1024; // 4.5 TB
			const partSize = calculateOptimalPartSize(fileSize);
			const estimatedParts = Math.ceil(fileSize / partSize);
			expect(estimatedParts).toBeLessThanOrEqual(S3_LIMITS.MAX_PARTS);
		});

		it("should use custom part size if provided and valid", () => {
			const fileSize = 1024 * 1024 * 1024; // 1 GB
			const customPartSize = 10 * 1024 * 1024; // 10 MB
			const partSize = calculateOptimalPartSize(fileSize, customPartSize);
			expect(partSize).toBe(customPartSize);
		});

		it("should use minimum part size if custom size is too small", () => {
			const fileSize = 1024 * 1024 * 1024; // 1 GB
			const customPartSize = 1 * 1024 * 1024; // 1 MB (below minimum)
			const partSize = calculateOptimalPartSize(fileSize, customPartSize);
			expect(partSize).toBeGreaterThanOrEqual(S3_LIMITS.MIN_PART_SIZE);
		});

		it("should auto-optimize if custom size would exceed part limit", () => {
			const fileSize = 1024 * 1024 * 1024 * 1024; // 1 TB
			const customPartSize = 5 * 1024 * 1024; // 5 MB
			const partsWithCustom = Math.ceil(fileSize / customPartSize);

			if (partsWithCustom > S3_LIMITS.MAX_PARTS) {
				const partSize = calculateOptimalPartSize(fileSize, customPartSize);
				const estimatedParts = Math.ceil(fileSize / partSize);
				expect(estimatedParts).toBeLessThanOrEqual(S3_LIMITS.MAX_PARTS);
			}
		});
	});

	describe("validateUploadLimits", () => {
		it("should pass validation for normal files", () => {
			const fileSize = 1024 * 1024 * 1024; // 1 GB
			const partSize = 10 * 1024 * 1024; // 10 MB
			expect(() => validateUploadLimits(fileSize, partSize)).not.toThrow();
		});

		it("should throw for files exceeding max size", () => {
			const fileSize = 6 * 1024 * 1024 * 1024 * 1024; // 6 TB (over limit)
			const partSize = 100 * 1024 * 1024;

			expect(() => validateUploadLimits(fileSize, partSize)).toThrow(UploadLimitExceededError);
		});

		it("should throw when part size would exceed max parts", () => {
			const fileSize = 1024 * 1024 * 1024 * 1024; // 1 TB
			const partSize = 5 * 1024 * 1024; // 5 MB - would require >10K parts
			const estimatedParts = Math.ceil(fileSize / partSize);

			if (estimatedParts > S3_LIMITS.MAX_PARTS) {
				expect(() => validateUploadLimits(fileSize, partSize)).toThrow(UploadLimitExceededError);
			}
		});

		it("should include context in error message", () => {
			const fileSize = 6 * 1024 * 1024 * 1024 * 1024; // 6 TB
			const partSize = 100 * 1024 * 1024;

			try {
				validateUploadLimits(fileSize, partSize);
				expect.fail("Should have thrown");
			} catch (error) {
				expect(error).toBeInstanceOf(UploadLimitExceededError);
				const err = error as UploadLimitExceededError;
				expect(err.provider).toBe("s3-resumable");
				expect(err.fileSize).toBe(fileSize);
				expect(err.limit).toBe(S3_LIMITS.MAX_FILE_SIZE);
			}
		});
	});

	describe("calculateOptimalBufferedChunks", () => {
		it("should return LOW preset for memory < 512MB", () => {
			const memory = 256 * 1024 * 1024; // 256 MB
			const partSize = 10 * 1024 * 1024; // 10 MB
			const chunks = calculateOptimalBufferedChunks(memory, partSize);
			expect(chunks).toBe(2);
		});

		it("should return MEDIUM preset for memory 512MB-2GB", () => {
			const memory = 1024 * 1024 * 1024; // 1 GB
			const partSize = 10 * 1024 * 1024; // 10 MB
			const chunks = calculateOptimalBufferedChunks(memory, partSize);
			expect(chunks).toBe(3);
		});

		it("should return MEDIUM preset for memory 2GB-8GB", () => {
			const memory = 4 * 1024 * 1024 * 1024; // 4 GB
			const partSize = 10 * 1024 * 1024; // 10 MB
			const chunks = calculateOptimalBufferedChunks(memory, partSize);
			expect(chunks).toBe(4);
		});

		it("should return HIGH preset for memory > 8GB", () => {
			const memory = 16 * 1024 * 1024 * 1024; // 16 GB
			const partSize = 10 * 1024 * 1024; // 10 MB
			const chunks = calculateOptimalBufferedChunks(memory, partSize);
			expect(chunks).toBe(5);
		});

		it("should handle large part sizes", () => {
			const memory = 2 * 1024 * 1024 * 1024; // 2 GB
			const partSize = 100 * 1024 * 1024; // 100 MB
			const chunks = calculateOptimalBufferedChunks(memory, partSize);
			expect(chunks).toBeGreaterThanOrEqual(2);
			// Total buffered memory should not exceed available
			expect(chunks * partSize).toBeLessThanOrEqual(memory * 0.5); // Allow 50% of memory for buffering
		});
	});

	describe("S3_LIMITS constants", () => {
		it("should have correct S3 limits", () => {
			expect(S3_LIMITS.MAX_FILE_SIZE).toBe(5 * 1024 * 1024 * 1024 * 1024); // 5 TB
			expect(S3_LIMITS.MAX_PARTS).toBe(10000);
			expect(S3_LIMITS.MIN_PART_SIZE).toBe(5 * 1024 * 1024); // 5 MB
		});
	});
});
