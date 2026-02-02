import { SessionStore, ResumableUploadSession } from "./types.js";

/**
 * In-memory session store implementation for testing and development
 * NOT suitable for production use (data lost on restart, no distribution)
 */
export class MemorySessionStore extends SessionStore {
	private sessions: Map<string, ResumableUploadSession> = new Map();
	private locks: Map<string, { lockId: string; expiresAt: number }> = new Map();
	private lockCleanupInterval: NodeJS.Timeout;

	constructor() {
		super();
		// Clean up expired locks every 10 seconds
		this.lockCleanupInterval = setInterval(() => this.cleanupExpiredLocks(), 10000);
	}

	async save(session: ResumableUploadSession): Promise<void> {
		this.sessions.set(session.sessionId, { ...session });
	}

	async get(sessionId: string): Promise<ResumableUploadSession | null> {
		const session = this.sessions.get(sessionId);
		if (!session) {
			return null;
		}

		// Check expiration
		if (new Date() > session.expiresAt) {
			this.sessions.delete(sessionId);
			return null;
		}

		return { ...session };
	}

	async update(sessionId: string, updates: Partial<ResumableUploadSession>): Promise<void> {
		const session = this.sessions.get(sessionId);
		if (!session) {
			// Silently ignore updates to non-existent sessions
			return;
		}

		const updated = {
			...session,
			...updates,
			updatedAt: new Date(),
		};

		this.sessions.set(sessionId, updated);
	}

	async delete(sessionId: string): Promise<void> {
		this.sessions.delete(sessionId);
		this.locks.delete(sessionId);
	}

	async setTTL(sessionId: string, ttlSeconds: number): Promise<void> {
		const session = this.sessions.get(sessionId);
		if (!session) {
			// Silently ignore TTL for non-existent sessions
			return;
		}

		session.expiresAt = new Date(Date.now() + ttlSeconds * 1000);
		this.sessions.set(sessionId, session);
	}

	async listExpired(limit?: number): Promise<string[]> {
		const now = new Date();
		const expired: string[] = [];

		for (const [sessionId, session] of this.sessions.entries()) {
			if (now > session.expiresAt) {
				expired.push(sessionId);
				if (limit && expired.length >= limit) {
					break;
				}
			}
		}

		return expired;
	}

	async acquireLock(sessionId: string, timeoutMs: number): Promise<string | null> {
		const now = Date.now();
		const existingLock = this.locks.get(sessionId);

		// Check if lock exists and is still valid
		if (existingLock && existingLock.expiresAt > now) {
			return null; // Lock already held
		}

		// Acquire lock
		const lockId = `lock_${sessionId}_${now}_${Math.random().toString(36).substr(2, 9)}`;
		this.locks.set(sessionId, {
			lockId,
			expiresAt: now + timeoutMs,
		});

		return lockId;
	}

	async releaseLock(sessionId: string, lockId: string): Promise<void> {
		const existingLock = this.locks.get(sessionId);

		// Only release if lock ID matches (ownership verification)
		if (existingLock && existingLock.lockId === lockId) {
			this.locks.delete(sessionId);
		}
	}

	/**
	 * Clean up expired locks
	 */
	private cleanupExpiredLocks(): void {
		const now = Date.now();
		for (const [sessionId, lock] of this.locks.entries()) {
			if (lock.expiresAt <= now) {
				this.locks.delete(sessionId);
			}
		}
	}

	/**
	 * Clean up and stop background tasks
	 */
	destroy(): void {
		clearInterval(this.lockCleanupInterval);
		this.sessions.clear();
		this.locks.clear();
	}
}
