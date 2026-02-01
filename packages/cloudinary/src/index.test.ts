import { describe, it, expect, beforeEach, vi } from "vitest";
import { CloudinaryStorageStrategy } from "./index.js";
import { Readable } from "stream";
import { ConfigurationError } from "@gune/storage-core";

// Mock cloudinary module
vi.mock("cloudinary", () => ({
	v2: {
		config: vi.fn(),
		api: {
			ping: vi.fn().mockResolvedValue({}),
		},
		uploader: {
			upload_stream: vi.fn((options, callback) => {
				// Simulate successful upload
				setTimeout(() => {
					callback(null, {
						public_id: "test/file",
						secure_url: "https://res.cloudinary.com/demo/image/upload/test/file.jpg",
						bytes: 1024,
						format: "jpg",
					});
				}, 10);
				return {
					on: vi.fn(),
					write: vi.fn(),
					end: vi.fn(),
				};
			}),
			destroy: vi.fn().mockResolvedValue({ result: "ok" }),
		},
	},
}));

describe("CloudinaryStorageStrategy", () => {
	const mockConfig = {
		cloudName: "test-cloud",
		apiKey: "test-key",
		apiSecret: "test-secret",
	};

	describe("Constructor", () => {
		it("should create instance with valid config", () => {
			const strategy = new CloudinaryStorageStrategy(mockConfig);
			expect(strategy.name).toBe("cloudinary");
		});

		it("should throw ConfigurationError if cloudName is missing", () => {
			expect(() => {
				new CloudinaryStorageStrategy({ ...mockConfig, cloudName: "" });
			}).toThrow(ConfigurationError);
		});

		it("should throw ConfigurationError if apiKey is missing", () => {
			expect(() => {
				new CloudinaryStorageStrategy({ ...mockConfig, apiKey: "" });
			}).toThrow(ConfigurationError);
		});

		it("should throw ConfigurationError if apiSecret is missing", () => {
			expect(() => {
				new CloudinaryStorageStrategy({ ...mockConfig, apiSecret: "" });
			}).toThrow(ConfigurationError);
		});
	});

	describe("initialize", () => {
		it("should initialize successfully", async () => {
			const strategy = new CloudinaryStorageStrategy(mockConfig);
			await expect(strategy.initialize()).resolves.toBeUndefined();
		});
	});

	describe("upload", () => {
		let strategy: CloudinaryStorageStrategy;

		beforeEach(() => {
			strategy = new CloudinaryStorageStrategy(mockConfig);
		});

		it("should have uploadFile method", () => {
			expect(typeof strategy.uploadFile).toBe("function");
		});

		it("should have correct provider name", () => {
			expect(strategy.name).toBe("cloudinary");
		});
	});
});
