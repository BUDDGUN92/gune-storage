import { S3Client, ListPartsCommand, ListPartsCommandInput } from "@aws-sdk/client-s3";
import { EventEmitter } from "events";
import type { ResumableUploadSession } from "@gune/storage-core";

/**
 * Verification cache entry
 */
interface VerificationCacheEntry {
	parts: Map<number, string>; // partNumber -> ETag
	timestamp: number;
}

/**
 * Verification result
 */
export interface VerificationResult {
	verified: boolean;
	partsAdded: number;
	partsMissing: number;
	fromCache: boolean;
	isPartial: boolean;
	replicationRetries: number;
}

/**
 * S3 state verifier with caching and partial verification
 */
export class S3Verifier extends EventEmitter {
	private cache: Map<string, VerificationCacheEntry> = new Map();

	constructor() {
		super();
	}

	/**
	 * Verify session parts against S3 state
	 * Uses caching and partial verification optimization
	 */
	async verifySessionParts(
		session: ResumableUploadSession,
		s3Client: S3Client,
		bucket: string,
		cacheTtlSeconds: number = 300,
		verificationRetry: { maxAttempts?: number; initialDelay?: number } = {},
	): Promise<VerificationResult> {
		const maxAttempts = verificationRetry.maxAttempts || 3;
		const initialDelay = verificationRetry.initialDelay || 2000;

		// Check cache first
		const cached = this.getCachedVerification(session.sessionId, cacheTtlSeconds);
		if (cached) {
			return this.applyCachedVerification(session, cached);
		}

		// Determine if we should do partial verification
		const usePartialVerification = session.uncertainParts.length > 0 && session.uncertainParts.length < 100;

		// Perform S3 ListParts with retry for replication lag
		let attempt = 0;
		let s3Parts: Map<number, string> | null = null;

		while (attempt < maxAttempts && !s3Parts) {
			try {
				if (usePartialVerification) {
					s3Parts = await this.listPartsPartial(s3Client, bucket, session.key, session.uploadId, session.uncertainParts);
				} else {
					s3Parts = await this.listPartsFull(s3Client, bucket, session.key, session.uploadId);
				}
			} catch (error) {
				attempt++;
				if (attempt < maxAttempts) {
					// Wait before retry (exponential backoff for replication lag)
					await new Promise((resolve) => setTimeout(resolve, initialDelay * Math.pow(2, attempt - 1)));
				} else {
					throw error;
				}
			}
		}

		if (!s3Parts) {
			throw new Error("Failed to verify S3 parts after retries");
		}

		// Cache the verification result
		this.cacheVerification(session.sessionId, s3Parts);

		// Reconcile session state with S3 state
		return this.reconcileSessionState(session, s3Parts, false, usePartialVerification, attempt);
	}

	/**
	 * Get cached verification if valid
	 */
	private getCachedVerification(sessionId: string, ttlSeconds: number): Map<number, string> | null {
		const cached = this.cache.get(sessionId);

		if (!cached) {
			return null;
		}

		const now = Date.now();
		const age = (now - cached.timestamp) / 1000;

		if (age > ttlSeconds) {
			// Cache expired
			this.cache.delete(sessionId);
			return null;
		}

		this.emit("verification_cached", {
			sessionId,
			cacheAge: age,
			timestamp: new Date(),
		});

		return cached.parts;
	}

	/**
	 * Cache verification result
	 */
	private cacheVerification(sessionId: string, parts: Map<number, string>): void {
		this.cache.set(sessionId, {
			parts,
			timestamp: Date.now(),
		});
	}

	/**
	 * List all parts (full verification)
	 */
	private async listPartsFull(s3Client: S3Client, bucket: string, key: string, uploadId: string): Promise<Map<number, string>> {
		const parts = new Map<number, string>();
		let partNumberMarker: string | undefined;

		do {
			const input: ListPartsCommandInput = {
				Bucket: bucket,
				Key: key,
				UploadId: uploadId,
				PartNumberMarker: partNumberMarker,
			};

			const response = await s3Client.send(new ListPartsCommand(input));

			if (response.Parts) {
				for (const part of response.Parts) {
					if (part.PartNumber && part.ETag) {
						parts.set(part.PartNumber, part.ETag);
					}
				}
			}

			partNumberMarker = response.NextPartNumberMarker;
		} while (partNumberMarker);

		return parts;
	}

	/**
	 * List specific parts (partial verification)
	 */
	private async listPartsPartial(s3Client: S3Client, bucket: string, key: string, uploadId: string, uncertainParts: number[]): Promise<Map<number, string>> {
		const parts = new Map<number, string>();

		// Get range of uncertain parts
		const minPart = Math.min(...uncertainParts);
		const maxPart = Math.max(...uncertainParts);

		// List parts starting from min uncertain part
		const partNumberMarker: string | undefined = minPart > 1 ? String(minPart - 1) : undefined;

		const input: ListPartsCommandInput = {
			Bucket: bucket,
			Key: key,
			UploadId: uploadId,
			PartNumberMarker: partNumberMarker,
		};

		const response = await s3Client.send(new ListPartsCommand(input));

		if (response.Parts) {
			for (const part of response.Parts) {
				if (part.PartNumber && part.ETag && part.PartNumber >= minPart && part.PartNumber <= maxPart) {
					parts.set(part.PartNumber, part.ETag);
				}
			}
		}

		this.emit("verification_partial", {
			uncertainPartsCount: uncertainParts.length,
			verifiedRange: `${minPart}-${maxPart}`,
			timestamp: new Date(),
		});

		return parts;
	}

	/**
	 * Apply cached verification
	 */
	private applyCachedVerification(session: ResumableUploadSession, s3Parts: Map<number, string>): VerificationResult {
		return this.reconcileSessionState(session, s3Parts, true, false, 0);
	}

	/**
	 * Reconcile session state with S3 state
	 */
	private reconcileSessionState(
		session: ResumableUploadSession,
		s3Parts: Map<number, string>,
		fromCache: boolean,
		isPartial: boolean,
		replicationRetries: number,
	): VerificationResult {
		let partsAdded = 0;
		let partsMissing = 0;

		// Create set of uploaded part numbers for quick lookup
		const uploadedPartNumbers = new Set(session.uploadedParts.map((p) => p.partNumber));

		// Check parts in S3 but not in session (add to uploadedParts)
		for (const [partNumber, etag] of s3Parts) {
			if (!uploadedPartNumbers.has(partNumber)) {
				session.uploadedParts.push({
					partNumber,
					etag,
					size: 0, // Unknown from ListParts
					uploadedAt: new Date(),
				});
				partsAdded++;
			}
		}

		// Check uncertain parts
		for (const partNumber of session.uncertainParts) {
			if (s3Parts.has(partNumber)) {
				// Part found in S3, move to uploaded
				if (!uploadedPartNumbers.has(partNumber)) {
					session.uploadedParts.push({
						partNumber,
						etag: s3Parts.get(partNumber)!,
						size: 0,
						uploadedAt: new Date(),
					});
					partsAdded++;
				}
			} else {
				// Part not found, mark for retry
				session.failedParts.push({
					partNumber,
					error: "Part not found in S3 after verification",
					attemptCount: 0,
					lastAttemptAt: new Date(),
				});
				partsMissing++;
			}
		}

		// Clear uncertain parts
		session.uncertainParts = [];

		// Check in-flight parts with uncertain status
		for (const inflightPart of session.inflightParts) {
			if (inflightPart.status === "uncertain") {
				if (s3Parts.has(inflightPart.partNumber)) {
					// Move to uploaded
					if (!uploadedPartNumbers.has(inflightPart.partNumber)) {
						session.uploadedParts.push({
							partNumber: inflightPart.partNumber,
							etag: s3Parts.get(inflightPart.partNumber)!,
							size: 0,
							uploadedAt: new Date(),
						});
						partsAdded++;
					}
				} else {
					// Mark for retry
					session.failedParts.push({
						partNumber: inflightPart.partNumber,
						error: "Part not found in S3 after verification",
						attemptCount: 0,
						lastAttemptAt: new Date(),
					});
					partsMissing++;
				}
			}
		}

		// Remove uncertain parts from inflight
		session.inflightParts = session.inflightParts.filter((p) => p.status !== "uncertain");

		// Update progress
		const uploadedBytes = session.uploadedParts.reduce((sum, part) => sum + part.size, 0);
		session.progress = {
			loaded: uploadedBytes,
			total: session.totalSize,
			percentage: Math.round((uploadedBytes / session.totalSize) * 100),
		};

		return {
			verified: true,
			partsAdded,
			partsMissing,
			fromCache,
			isPartial,
			replicationRetries,
		};
	}

	/**
	 * Clear verification cache for a session
	 */
	clearCache(sessionId: string): void {
		this.cache.delete(sessionId);
	}

	/**
	 * Clear all verification cache
	 */
	clearAllCache(): void {
		this.cache.clear();
	}

	/**
	 * Get cache statistics
	 */
	getCacheStats() {
		return {
			cacheSize: this.cache.size,
			oldestEntry: this.getOldestCacheEntry(),
			newestEntry: this.getNewestCacheEntry(),
		};
	}

	private getOldestCacheEntry(): number | null {
		let oldest: number | null = null;
		for (const entry of this.cache.values()) {
			if (oldest === null || entry.timestamp < oldest) {
				oldest = entry.timestamp;
			}
		}
		return oldest;
	}

	private getNewestCacheEntry(): number | null {
		let newest: number | null = null;
		for (const entry of this.cache.values()) {
			if (newest === null || entry.timestamp > newest) {
				newest = entry.timestamp;
			}
		}
		return newest;
	}
}
