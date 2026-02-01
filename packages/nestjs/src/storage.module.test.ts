import { describe, it, expect } from "vitest";
import { StorageModule } from "./storage.module.js";

// Mock strategy factory
let mockCounter = 0;
function createMockStrategy() {
	const name = `mock-test-${++mockCounter}`;
	return {
		name,
		async initialize() {},
		async uploadFile() {
			return {
				key: "test-key",
				url: "https://example.com/test-key",
				provider: name,
				size: 100,
				contentType: "text/plain",
				uploadedAt: new Date(),
			};
		},
		async deleteFile() {},
		async fileExists() {
			return true;
		},
		async getFileUrl() {
			return "https://example.com/test-key";
		},
	};
}

describe("StorageModule", () => {
	describe("forRoot", () => {
		it("should create module with default configuration", () => {
			const moduleMetadata = StorageModule.forRoot({
				strategy: createMockStrategy(),
			});

			expect(moduleMetadata).toBeDefined();
			expect(moduleMetadata.module).toBe(StorageModule);
			expect(moduleMetadata.providers).toBeDefined();
			expect(moduleMetadata.exports).toBeDefined();
		});

		it("should create module with named storage", () => {
			const moduleMetadata = StorageModule.forRoot({
				name: "custom",
				strategy: createMockStrategy(),
			});

			expect(moduleMetadata).toBeDefined();
			expect(moduleMetadata.module).toBe(StorageModule);
		});

		it("should create global module when isGlobal is true", () => {
			const moduleMetadata = StorageModule.forRoot({
				strategy: createMockStrategy(),
				isGlobal: true,
			});

			expect(moduleMetadata.global).toBe(true);
		});

		it("should not be global by default", () => {
			const moduleMetadata = StorageModule.forRoot({
				strategy: createMockStrategy(),
			});

			expect(moduleMetadata.global).toBe(false);
		});
	});

	describe("forRootAsync", () => {
		it("should create module with useFactory", () => {
			const moduleMetadata = StorageModule.forRootAsync({
				useFactory: () => ({
					strategy: createMockStrategy(),
				}),
			});

			expect(moduleMetadata).toBeDefined();
			expect(moduleMetadata.module).toBe(StorageModule);
		});

		it("should create global module when isGlobal is true", () => {
			const moduleMetadata = StorageModule.forRootAsync({
				useFactory: () => ({
					strategy: createMockStrategy(),
				}),
				isGlobal: true,
			});

			expect(moduleMetadata.global).toBe(true);
		});
	});
});
