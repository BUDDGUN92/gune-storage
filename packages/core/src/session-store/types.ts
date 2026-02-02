import type { UploadProgress } from "../types.js";

/**
 * Session status enum for resumable uploads
 */
export type SessionStatus = "initiated" | "uploading" | "partially_failed" | "completed" | "aborted" | "expired" | "shutting_down";

/**
 * Status of an individual part during upload
 */
export type PartStatus = "uploading" | "uncertain";

/**
 * Successfully uploaded part information
 */
export interface UploadedPart {
	/** Part number (1-indexed) */
	partNumber: number;
	/** ETag from storage provider */
	etag: string;
	/** Size of the part in bytes */
	size: number;
	/** Upload timestamp */
	uploadedAt: Date;
	/** Optional checksum (e.g., SHA256) */
	checksum?: string;
}

/**
 * Failed part information for retry tracking
 */
export interface FailedPart {
	/** Part number (1-indexed) */
	partNumber: number;
	/** Error message */
	error: string;
	/** Number of retry attempts made */
	attemptCount: number;
	/** Last attempt timestamp */
	lastAttemptAt: Date;
}

/**
 * In-flight part tracking
 */
export interface InflightPart {
	/** Part number (1-indexed) */
	partNumber: number;
	/** Current status */
	status: PartStatus;
	/** When upload started */
	startedAt: Date;
}

/**
 * Resumable upload session state
 */
export interface ResumableUploadSession {
	/** Unique session identifier */
	sessionId: string;
	/** Provider-specific upload ID (e.g., S3 multipart upload ID) */
	uploadId: string;
	/** Storage strategy name */
	strategyName: string;
	/** Provider-specific bucket/container name */
	bucket: string;
	/** Final file key/path */
	key: string;
	/** Original filename */
	filename: string;
	/** Content type */
	contentType: string;
	/** Total file size in bytes */
	totalSize: number;
	/** Current session status */
	status: SessionStatus;
	/** Upload progress */
	progress: UploadProgress;
	/** Successfully uploaded parts */
	uploadedParts: UploadedPart[];
	/** Failed parts awaiting retry */
	failedParts: FailedPart[];
	/** Currently uploading parts */
	inflightParts: InflightPart[];
	/** Parts with uncertain state (e.g., during shutdown) */
	uncertainParts: number[];
	/** Last S3 verification timestamp */
	lastVerificationTimestamp: number | null;
	/** Session creation timestamp */
	createdAt: Date;
	/** Last update timestamp */
	updatedAt: Date;
	/** Session expiration timestamp */
	expiresAt: Date;
	/** Additional metadata */
	metadata?: Record<string, unknown>;
}

/**
 * Abstract session store interface for persisting resumable upload state
 */
export abstract class SessionStore {
	/**
	 * Save a new session
	 */
	abstract save(session: ResumableUploadSession): Promise<void>;

	/**
	 * Get a session by ID
	 */
	abstract get(sessionId: string): Promise<ResumableUploadSession | null>;

	/**
	 * Update an existing session
	 */
	abstract update(sessionId: string, updates: Partial<ResumableUploadSession>): Promise<void>;

	/**
	 * Delete a session
	 */
	abstract delete(sessionId: string): Promise<void>;

	/**
	 * Set or update TTL for a session
	 */
	abstract setTTL(sessionId: string, ttlSeconds: number): Promise<void>;

	/**
	 * List expired sessions
	 * @param limit - Maximum number of sessions to return (optional)
	 */
	abstract listExpired(limit?: number): Promise<string[]>;

	/**
	 * Acquire a distributed lock for a session
	 * @returns Lock ID if successful, null if lock couldn't be acquired
	 */
	abstract acquireLock(sessionId: string, timeoutMs: number): Promise<string | null>;

	/**
	 * Release a distributed lock
	 */
	abstract releaseLock(sessionId: string, lockId: string): Promise<void>;
}
