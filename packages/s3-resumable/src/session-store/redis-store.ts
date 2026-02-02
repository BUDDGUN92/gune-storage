import { createClient, RedisClientType } from "redis";
import { SessionStore, ResumableUploadSession } from "@gune/storage-core";
import type { RedisConfig } from "../types.js";

/**
 * Redis session store configuration
 */
export interface RedisSessionStoreConfig extends RedisConfig {
	/** Default TTL in seconds (default: 604800 - 7 days) */
	defaultTtl?: number;
	/** Lock timeout in milliseconds (default: 30000 - 30 seconds) */
	lockTimeout?: number;
	/** Key prefix for session keys (default: 'storage:session:') */
	keyPrefix?: string;
}

/**
 * Redis-based session store implementation
 */
export class RedisSessionStore extends SessionStore {
	private client: RedisClientType;
	private connected: boolean = false;
	private readonly config: Required<RedisSessionStoreConfig>;

	constructor(config: RedisSessionStoreConfig) {
		super();

		// Set defaults
		this.config = {
			host: config.host || "localhost",
			port: config.port || 6379,
			url: config.url || "",
			password: config.password || "",
			database: config.database || 0,
			defaultTtl: config.defaultTtl || 604800, // 7 days
			lockTimeout: config.lockTimeout || 30000, // 30 seconds
			keyPrefix: config.keyPrefix || "storage:session:",
		};

		// Create Redis client
		const connectionConfig: any = {};

		if (this.config.url) {
			connectionConfig.url = this.config.url;
		} else {
			connectionConfig.socket = {
				host: this.config.host,
				port: this.config.port,
			};
		}

		if (this.config.password) {
			connectionConfig.password = this.config.password;
		}

		if (this.config.database) {
			connectionConfig.database = this.config.database;
		}

		this.client = createClient(connectionConfig) as RedisClientType;

		// Setup error handler
		this.client.on("error", (err) => {
			console.error("Redis Client Error:", err);
		});
	}

	/**
	 * Ensure connection to Redis
	 */
	private async ensureConnection(): Promise<void> {
		if (!this.connected) {
			await this.client.connect();
			this.connected = true;
		}
	}

	/**
	 * Get full key with prefix
	 */
	private getKey(sessionId: string): string {
		return `${this.config.keyPrefix}${sessionId}`;
	}

	/**
	 * Get lock key
	 */
	private getLockKey(sessionId: string): string {
		return `${this.config.keyPrefix}lock:${sessionId}`;
	}

	async save(session: ResumableUploadSession): Promise<void> {
		await this.ensureConnection();

		const key = this.getKey(session.sessionId);
		const data = JSON.stringify(session);

		await this.client.set(key, data);
		await this.client.expire(key, this.config.defaultTtl);
	}

	async get(sessionId: string): Promise<ResumableUploadSession | null> {
		await this.ensureConnection();

		const key = this.getKey(sessionId);
		const data = await this.client.get(key);

		if (!data) {
			return null;
		}

		return JSON.parse(data);
	}

	async update(sessionId: string, updates: Partial<ResumableUploadSession>): Promise<void> {
		await this.ensureConnection();

		const key = this.getKey(sessionId);
		const existing = await this.get(sessionId);

		if (!existing) {
			throw new Error(`Session ${sessionId} not found`);
		}

		const updated = {
			...existing,
			...updates,
			updatedAt: new Date(),
		};

		const data = JSON.stringify(updated);
		await this.client.set(key, data);

		// Refresh TTL on update
		await this.client.expire(key, this.config.defaultTtl);
	}

	async delete(sessionId: string): Promise<void> {
		await this.ensureConnection();

		const key = this.getKey(sessionId);
		const lockKey = this.getLockKey(sessionId);

		await this.client.del(key);
		await this.client.del(lockKey);
	}

	async setTTL(sessionId: string, ttlSeconds: number): Promise<void> {
		await this.ensureConnection();

		const key = this.getKey(sessionId);
		await this.client.expire(key, ttlSeconds);
	}

	async listExpired(): Promise<string[]> {
		await this.ensureConnection();

		const expired: string[] = [];
		const pattern = `${this.config.keyPrefix}*`;

		// Scan for all session keys
		let cursor = 0;
		do {
			const result = await this.client.scan(cursor, {
				MATCH: pattern,
				COUNT: 100,
			});

			cursor = result.cursor;

			// Check TTL for each key
			for (const key of result.keys) {
				// Skip lock keys
				if (key.includes(":lock:")) {
					continue;
				}

				const ttl = await this.client.ttl(key);

				// TTL of -2 means key doesn't exist, -1 means no expiration
				if (ttl === -2) {
					const sessionId = key.replace(this.config.keyPrefix, "");
					expired.push(sessionId);
				} else if (ttl === 0) {
					// Expired but not yet removed
					const sessionId = key.replace(this.config.keyPrefix, "");
					expired.push(sessionId);
				}
			}
		} while (cursor !== 0);

		return expired;
	}

	async acquireLock(sessionId: string, timeoutMs: number): Promise<string | null> {
		await this.ensureConnection();

		const lockKey = this.getLockKey(sessionId);
		const lockId = `lock_${sessionId}_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
		const ttlSeconds = Math.ceil(timeoutMs / 1000);

		// Try to acquire lock using SET NX EX
		const result = await this.client.set(lockKey, lockId, {
			NX: true, // Only set if not exists
			EX: ttlSeconds, // Expiration in seconds
		});

		// If SET succeeded, we acquired the lock
		return result === "OK" ? lockId : null;
	}

	async releaseLock(sessionId: string, lockId: string): Promise<void> {
		await this.ensureConnection();

		const lockKey = this.getLockKey(sessionId);

		// Verify ownership before releasing (Lua script for atomicity)
		const script = `
			if redis.call("get", KEYS[1]) == ARGV[1] then
				return redis.call("del", KEYS[1])
			else
				return 0
			end
		`;

		await this.client.eval(script, {
			keys: [lockKey],
			arguments: [lockId],
		});
	}

	/**
	 * Disconnect from Redis
	 */
	async disconnect(): Promise<void> {
		if (this.connected) {
			await this.client.quit();
			this.connected = false;
		}
	}
}
