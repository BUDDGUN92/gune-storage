import { describe, it, expect, beforeEach, vi } from "vitest";
import { S3StorageStrategy } from "./index.js";
import { Readable } from "stream";
import { ConfigurationError } from "@gune/storage-core";

// Mock AWS SDK
vi.mock("@aws-sdk/client-s3", () => ({
	S3Client: vi.fn().mockImplementation(() => ({
		send: vi.fn().mockResolvedValue({ Contents: [] }),
	})),
	ListObjectsV2Command: vi.fn(),
	DeleteObjectCommand: vi.fn(),
	HeadObjectCommand: vi.fn(),
	GetObjectCommand: vi.fn(),
}));

vi.mock("@aws-sdk/lib-storage", () => ({
	Upload: vi.fn().mockImplementation(() => ({
		on: vi.fn().mockReturnThis(),
		done: vi.fn().mockResolvedValue({
			Key: "test/file.jpg",
			ETag: '"abc123"',
		}),
	})),
}));

vi.mock("@aws-sdk/s3-request-presigner", () => ({
	getSignedUrl: vi.fn().mockResolvedValue("https://s3.amazonaws.com/bucket/file.jpg?signature=abc"),
}));

describe("S3StorageStrategy", () => {
	const mockConfig = {
		region: "us-east-1",
		bucket: "test-bucket",
		credentials: {
			accessKeyId: "test-key",
			secretAccessKey: "test-secret",
		},
	};

	describe("Constructor", () => {
		it("should create instance with valid config", () => {
			const strategy = new S3StorageStrategy(mockConfig);
			expect(strategy.name).toBe("s3");
		});

		it("should throw ConfigurationError if region is missing", () => {
			expect(() => {
				new S3StorageStrategy({ ...mockConfig, region: "" });
			}).toThrow(ConfigurationError);
		});

		it("should throw ConfigurationError if bucket is missing", () => {
			expect(() => {
				new S3StorageStrategy({ ...mockConfig, bucket: "" });
			}).toThrow(ConfigurationError);
		});

		it("should throw ConfigurationError if credentials are missing", () => {
			expect(() => {
				new S3StorageStrategy({ ...mockConfig, credentials: null as any });
			}).toThrow(ConfigurationError);
		});
	});

	describe("initialize", () => {
		it("should initialize successfully", async () => {
			const strategy = new S3StorageStrategy(mockConfig);
			await expect(strategy.initialize()).resolves.toBeUndefined();
		});
	});

	describe("upload", () => {
		let strategy: S3StorageStrategy;

		beforeEach(() => {
			strategy = new S3StorageStrategy(mockConfig);
			vi.clearAllMocks();
		});

		it("should have uploadFile method", () => {
			expect(typeof strategy.uploadFile).toBe("function");
		});

		it("should have correct provider name", () => {
			expect(strategy.name).toBe("s3");
		});

		it("should support custom endpoint for S3-compatible services", () => {
			const strategy = new S3StorageStrategy({
				...mockConfig,
				endpoint: "https://nyc3.digitaloceanspaces.com",
				forcePathStyle: true,
			});

			expect(strategy).toBeDefined();
		});
	});

	describe("Configuration", () => {
		it("should accept ACL configuration", () => {
			const strategy = new S3StorageStrategy({
				...mockConfig,
				acl: "public-read",
			});

			expect(strategy).toBeDefined();
		});

		it("should accept multipart upload configuration", () => {
			const strategy = new S3StorageStrategy({
				...mockConfig,
				partSize: 10 * 1024 * 1024, // 10MB
				queueSize: 8,
			});

			expect(strategy).toBeDefined();
		});

		it("should accept CloudFront configuration", () => {
			const strategy = new S3StorageStrategy({
				...mockConfig,
				cloudFrontDomain: "d1234567890.cloudfront.net",
			});

			expect(strategy).toBeDefined();
		});
	});
});
