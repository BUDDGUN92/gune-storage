import { describe, it, expect, beforeEach, vi } from "vitest";
import { MemorySessionStore } from "@gune/storage-core";
import { ResumableUploadSession, SessionStatus } from "@gune/storage-core";

describe("MemorySessionStore", () => {
	let store: MemorySessionStore;

	beforeEach(() => {
		store = new MemorySessionStore();
	});

	const createTestSession = (sessionId: string): ResumableUploadSession => ({
		sessionId,
		uploadId: `upload-${sessionId}`,
		strategyName: "s3-resumable",
		bucket: "test-bucket",
		key: `test/${sessionId}.txt`,
		filename: `${sessionId}.txt`,
		contentType: "text/plain",
		totalSize: 1024 * 1024,
		status: "uploading" as const,
		progress: {
			bytesUploaded: 0,
			bytesTotal: 1024 * 1024,
			percentage: 0,
			partsCompleted: 0,
			partsTotal: 1,
		},
		uploadedParts: [],
		failedParts: [],
		inflightParts: [],
		uncertainParts: [],
		lastVerificationTimestamp: null,
		createdAt: new Date(),
		updatedAt: new Date(),
		expiresAt: new Date(Date.now() + 86400000), // 24 hours
	});

	describe("save and get", () => {
		it("should save and retrieve a session", async () => {
			const session = createTestSession("test-session-1");

			await store.save(session);
			const retrieved = await store.get(session.sessionId);

			expect(retrieved).toEqual(session);
		});

		it("should return null for non-existent session", async () => {
			const retrieved = await store.get("non-existent");
			expect(retrieved).toBeNull();
		});

		it("should overwrite existing session", async () => {
			const session = createTestSession("test-session-1");

			await store.save(session);
			
			const updated = { ...session, status: "completed" as const };
			await store.save(updated);

			const retrieved = await store.get(session.sessionId);
			expect(retrieved?.status).toBe("completed");
		});
	});

	describe("update", () => {
		it("should update existing session", async () => {
			const session: ResumableUploadSession = {
				sessionId: "test-session-1",
				uploadId: "upload-123",
				bucket: "test-bucket",
				key: "test/file.txt",
				totalSize: 1024 * 1024,
				partSize: 5 * 1024 * 1024,
				status: "uploading" as const,
				uploadedParts: [],
				failedParts: [],
				inflightParts: [],
				uncertainParts: [],
				createdAt: new Date(),
				updatedAt: new Date(),
			};

			await store.save(session);
			await store.update(session.sessionId, { status: "completed" as const });

			const retrieved = await store.get(session.sessionId);
			expect(retrieved?.status).toBe("completed" as const);
		});

		it("should do nothing for non-existent session", async () => {
			await expect(
				store.update("non-existent", { status: "completed" as const })
			).resolves.toBeUndefined();
		});

		it("should update multiple fields", async () => {
			const session: ResumableUploadSession = {
				sessionId: "test-session-1",
				uploadId: "upload-123",
				bucket: "test-bucket",
				key: "test/file.txt",
				totalSize: 1024 * 1024,
				partSize: 5 * 1024 * 1024,
				status: "uploading" as const,
				uploadedParts: [],
				failedParts: [],
				inflightParts: [],
				uncertainParts: [],
				createdAt: new Date(),
				updatedAt: new Date(),
			};

			await store.save(session);
			await store.update(session.sessionId, {
				status: "completed" as const,
				uploadedParts: [{ partNumber: 1, etag: "etag-1", size: 1024 }],
			});

			const retrieved = await store.get(session.sessionId);
			expect(retrieved?.status).toBe("completed" as const);
			expect(retrieved?.uploadedParts).toHaveLength(1);
		});
	});

	describe("delete", () => {
		it("should delete a session", async () => {
			const session: ResumableUploadSession = {
				sessionId: "test-session-1",
				uploadId: "upload-123",
				bucket: "test-bucket",
				key: "test/file.txt",
				totalSize: 1024 * 1024,
				partSize: 5 * 1024 * 1024,
				status: "uploading" as const,
				uploadedParts: [],
				failedParts: [],
				inflightParts: [],
				uncertainParts: [],
				createdAt: new Date(),
				updatedAt: new Date(),
			};

			await store.save(session);
			await store.delete(session.sessionId);

			const retrieved = await store.get(session.sessionId);
			expect(retrieved).toBeNull();
		});

		it("should not error when deleting non-existent session", async () => {
			await expect(store.delete("non-existent")).resolves.toBeUndefined();
		});
	});

	describe("setTTL", () => {
		it("should set TTL for session", async () => {
			const session: ResumableUploadSession = {
				sessionId: "test-session-1",
				uploadId: "upload-123",
				bucket: "test-bucket",
				key: "test/file.txt",
				totalSize: 1024 * 1024,
				partSize: 5 * 1024 * 1024,
				status: "uploading" as const,
				uploadedParts: [],
				failedParts: [],
				inflightParts: [],
				uncertainParts: [],
				createdAt: new Date(),
				updatedAt: new Date(),
			};

			await store.save(session);
			await store.setTTL(session.sessionId, 60);

			// Session should still exist
			const retrieved = await store.get(session.sessionId);
			expect(retrieved).toBeDefined();
		});

		it("should expire session after TTL", async () => {
			vi.useFakeTimers();

			const session: ResumableUploadSession = {
				sessionId: "test-session-1",
				uploadId: "upload-123",
				bucket: "test-bucket",
				key: "test/file.txt",
				totalSize: 1024 * 1024,
				partSize: 5 * 1024 * 1024,
				status: "uploading" as const,
				uploadedParts: [],
				failedParts: [],
				inflightParts: [],
				uncertainParts: [],
				createdAt: new Date(),
				updatedAt: new Date(),
			};

			await store.save(session);
			await store.setTTL(session.sessionId, 1); // 1 second

			// Should exist initially
			let retrieved = await store.get(session.sessionId);
			expect(retrieved).toBeDefined();

			// Advance time past TTL
			vi.advanceTimersByTime(1100);

			// Should be removed by cleanup interval
			await vi.advanceTimersByTimeAsync(1000);

			retrieved = await store.get(session.sessionId);
			expect(retrieved).toBeNull();

			vi.useRealTimers();
		});
	});

	describe("listExpired", () => {
		it("should list expired sessions", async () => {
			vi.useFakeTimers();

			const session1: ResumableUploadSession = {
				sessionId: "test-session-1",
				uploadId: "upload-123",
				bucket: "test-bucket",
				key: "test/file1.txt",
				totalSize: 1024 * 1024,
				partSize: 5 * 1024 * 1024,
				status: "uploading" as const,
				uploadedParts: [],
				failedParts: [],
				inflightParts: [],
				uncertainParts: [],
				createdAt: new Date(),
				updatedAt: new Date(),
			};

			const session2: ResumableUploadSession = {
				...session1,
				sessionId: "test-session-2",
				key: "test/file2.txt",
			};

			await store.save(session1);
			await store.save(session2);
			
			await store.setTTL(session1.sessionId, 1); // 1 second
			await store.setTTL(session2.sessionId, 3600); // 1 hour

			// Advance time to expire first session
			vi.advanceTimersByTime(1100);

			const expired = await store.listExpired(10);
			expect(expired).toContain(session1.sessionId);
			expect(expired).not.toContain(session2.sessionId);

			vi.useRealTimers();
		});

		it("should respect limit parameter", async () => {
			vi.useFakeTimers();

			for (let i = 0; i < 5; i++) {
				const session: ResumableUploadSession = {
					sessionId: `test-session-${i}`,
					uploadId: `upload-${i}`,
					bucket: "test-bucket",
					key: `test/file${i}.txt`,
					totalSize: 1024 * 1024,
					partSize: 5 * 1024 * 1024,
					status: "uploading" as const,
					uploadedParts: [],
					failedParts: [],
					inflightParts: [],
					uncertainParts: [],
					createdAt: new Date(),
					updatedAt: new Date(),
				};
				await store.save(session);
				await store.setTTL(session.sessionId, 1);
			}

			vi.advanceTimersByTime(1100);

			const expired = await store.listExpired(3);
			expect(expired.length).toBeLessThanOrEqual(3);

			vi.useRealTimers();
		});
	});

	describe("acquireLock and releaseLock", () => {
		it("should acquire lock successfully", async () => {
			const sessionId = "test-session-1";
			const lockId = await store.acquireLock(sessionId, 30);
			expect(lockId).not.toBeNull();
			expect(typeof lockId).toBe("string");
		});

		it("should not acquire lock twice", async () => {
			const sessionId = "test-session-1";
			const lockId1 = await store.acquireLock(sessionId, 30);
			const lockId2 = await store.acquireLock(sessionId, 30);
			
			expect(lockId1).not.toBeNull();
			expect(lockId2).toBeNull();
		});

		it("should release lock", async () => {
			const sessionId = "test-session-1";
			const lockId = await store.acquireLock(sessionId, 30);
			if (!lockId) throw new Error("Failed to acquire lock");
			await store.releaseLock(sessionId, lockId);
			
			// Should be able to acquire again
			const newLockId = await store.acquireLock(sessionId, 30);
			expect(newLockId).not.toBeNull();
		});

		it("should allow lock after timeout", async () => {
			vi.useFakeTimers();

			const sessionId = "test-session-1";
			await store.acquireLock(sessionId, 1); // 1 ms timeout

			// Advance time past timeout
			vi.advanceTimersByTime(2);
			await vi.advanceTimersByTimeAsync(10000); // Wait for cleanup

			// Should be able to acquire again
			const lockId = await store.acquireLock(sessionId, 30);
			expect(lockId).not.toBeNull();

			vi.useRealTimers();
		});
	});

	describe("cleanup", () => {
		it("should stop cleanup interval on destroy", () => {
			store.destroy();
			// Should not throw
		});
	});
});
