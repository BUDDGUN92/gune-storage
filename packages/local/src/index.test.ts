import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { LocalStorageStrategy } from "./index.js";
import { Readable } from "stream";
import { ConfigurationError } from "@gune/storage-core";
import * as fs from "fs/promises";
import * as path from "path";
import { tmpdir } from "os";

describe("LocalStorageStrategy", () => {
	const testBasePath = path.join(tmpdir(), "test-storage", Date.now().toString());
	const mockConfig = {
		basePath: testBasePath,
		baseUrl: "/storage",
	};

	afterEach(async () => {
		// Cleanup test directory
		try {
			await fs.rm(testBasePath, { recursive: true, force: true });
		} catch (error) {
			// Ignore cleanup errors
		}
	});

	describe("Constructor", () => {
		it("should create instance with valid config", () => {
			const strategy = new LocalStorageStrategy(mockConfig);
			expect(strategy.name).toBe("local");
		});

		it("should throw ConfigurationError if basePath is missing", () => {
			expect(() => {
				new LocalStorageStrategy({ ...mockConfig, basePath: "" });
			}).toThrow(ConfigurationError);
		});

		it("should throw ConfigurationError if baseUrl is missing", () => {
			expect(() => {
				new LocalStorageStrategy({ ...mockConfig, baseUrl: "" });
			}).toThrow(ConfigurationError);
		});
	});

	describe("initialize", () => {
		it("should create base directory", async () => {
			const strategy = new LocalStorageStrategy(mockConfig);
			await strategy.initialize();

			const stats = await fs.stat(testBasePath);
			expect(stats.isDirectory()).toBe(true);
		});
	});

	describe("upload", () => {
		let strategy: LocalStorageStrategy;

		beforeEach(async () => {
			strategy = new LocalStorageStrategy(mockConfig);
			await strategy.initialize();
		});

		it("should upload file successfully", async () => {
			const fileContent = Buffer.from("test file content");
			const stream = Readable.from([fileContent]);

			const result = await strategy.uploadFile({
				stream,
				filename: "test.txt",
				contentType: "text/plain",
				size: fileContent.length,
			});

			expect(result).toHaveProperty("key");
			expect(result).toHaveProperty("url");
			expect(result.provider).toBe("local");
			expect(result.size).toBe(fileContent.length);

			// Verify file exists
			const filePath = path.join(testBasePath, result.key);
			const content = await fs.readFile(filePath, "utf-8");
			expect(content).toBe("test file content");
		});

		it("should create nested directories", async () => {
			const fileContent = Buffer.from("test");
			const stream = Readable.from([fileContent]);

			const result = await strategy.uploadFile(
				{
					stream,
					filename: "test.txt",
					contentType: "text/plain",
					size: fileContent.length,
				},
				{ folder: "nested/dir" },
			);

			const filePath = path.join(testBasePath, result.key);
			expect(await fs.stat(filePath)).toBeTruthy();
		});

		it("should construct correct URL", async () => {
			const fileContent = Buffer.from("test");
			const stream = Readable.from([fileContent]);

			const result = await strategy.uploadFile({
				stream,
				filename: "test.txt",
				contentType: "text/plain",
				size: fileContent.length,
			});

			expect(result.url).toContain("/storage/");
			expect(result.url).toContain("test.txt");
		});
	});

	describe("delete", () => {
		let strategy: LocalStorageStrategy;

		beforeEach(async () => {
			strategy = new LocalStorageStrategy(mockConfig);
			await strategy.initialize();
		});

		it("should delete file successfully", async () => {
			// First upload a file
			const fileContent = Buffer.from("test");
			const stream = Readable.from([fileContent]);
			const uploadResult = await strategy.uploadFile({
				stream,
				filename: "delete-test.txt",
				contentType: "text/plain",
				size: fileContent.length,
			});

			// Then delete it
			await strategy.deleteFile(uploadResult.key);

			// Verify file is deleted
			const filePath = path.join(testBasePath, uploadResult.key);
			await expect(fs.stat(filePath)).rejects.toThrow();
		});

		it("should not throw error when deleting non-existent file with ignoreNotFound", async () => {
			await expect(strategy.deleteFile("non-existent.txt", { ignoreNotFound: true })).resolves.toBeUndefined();
		});
	});

	describe("exists", () => {
		let strategy: LocalStorageStrategy;

		beforeEach(async () => {
			strategy = new LocalStorageStrategy(mockConfig);
			await strategy.initialize();
		});

		it("should return true for existing file", async () => {
			const fileContent = Buffer.from("test");
			const stream = Readable.from([fileContent]);
			const result = await strategy.uploadFile({
				stream,
				filename: "exists-test.txt",
				contentType: "text/plain",
				size: fileContent.length,
			});

			const exists = await strategy.fileExists(result.key);
			expect(exists).toBe(true);
		});

		it("should return false for non-existent file", async () => {
			const exists = await strategy.fileExists("non-existent.txt");
			expect(exists).toBe(false);
		});
	});
});
