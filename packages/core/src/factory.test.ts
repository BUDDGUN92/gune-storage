import { describe, it, expect, beforeEach } from "vitest";
import { StorageFactory, StorageInstance } from "../src/factory.js";
import { StorageStrategy, FilePayload, UploadOptions, UploadResponse } from "../src/types.js";

// Mock strategy for testing
class MockStrategy extends StorageStrategy {
	name = "mock";

	constructor() {
		super({});
	}

	async uploadFile(file: FilePayload, options?: UploadOptions): Promise<UploadResponse> {
		return {
			key: `mock/${file.filename}`,
			url: `https://mock.storage/${file.filename}`,
			provider: this.name,
			size: file.size ?? 0,
			contentType: file.contentType,
			uploadedAt: new Date(),
		};
	}

	async deleteFile(key: string): Promise<void> {
		// Mock implementation
	}
}

describe("StorageFactory", () => {
	beforeEach(() => {
		StorageFactory.clear();
	});

	it("should register a strategy", () => {
		const strategy = new MockStrategy();
		StorageFactory.register("test", strategy);

		expect(StorageFactory.has("test")).toBe(true);
		expect(StorageFactory.list()).toContain("test");
	});

	it("should set first registered strategy as default", () => {
		const strategy = new MockStrategy();
		StorageFactory.register("test", strategy);

		const retrieved = StorageFactory.get();
		expect(retrieved).toBe(strategy);
	});

	it("should throw when registering duplicate strategy", () => {
		const strategy = new MockStrategy();
		StorageFactory.register("test", strategy);

		expect(() => {
			StorageFactory.register("test", strategy);
		}).toThrow();
	});

	it("should unregister a strategy", () => {
		const strategy = new MockStrategy();
		StorageFactory.register("test", strategy);

		const result = StorageFactory.unregister("test");
		expect(result).toBe(true);
		expect(StorageFactory.has("test")).toBe(false);
	});

	it("should create a storage instance", () => {
		const strategy = new MockStrategy();
		const storage = StorageFactory.create(strategy);

		expect(storage).toBeInstanceOf(StorageInstance);
	});
});

describe("StorageInstance", () => {
	beforeEach(() => {
		StorageFactory.clear();
	});

	it("should upload file using underlying strategy", async () => {
		const strategy = new MockStrategy();
		const storage = StorageFactory.create(strategy);

		const result = await storage.uploadFile({
			stream: null as any,
			filename: "test.jpg",
			contentType: "image/jpeg",
			size: 1024,
		});

		expect(result.key).toBe("mock/test.jpg");
		expect(result.provider).toBe("mock");
	});
});
