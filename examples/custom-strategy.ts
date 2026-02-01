import { Readable } from "stream";
import { BaseStorageStrategy, BaseStorageConfig, FilePayload, UploadOptions, UploadResponse, DeleteOptions, generateFileKey } from "@gune/storage-core";

/**
 * Custom storage strategy configuration
 */
export interface CustomStorageConfig extends BaseStorageConfig {
	apiEndpoint: string;
	apiKey: string;
}

/**
 * Example: Custom HTTP-based storage strategy
 *
 * This demonstrates how to create your own storage strategy
 * for any custom backend or API.
 */
export class CustomHttpStorageStrategy extends BaseStorageStrategy<CustomStorageConfig> {
	readonly name = "custom-http";

	/**
	 * Execute upload operation
	 */
	protected async executeUpload(file: FilePayload, key: string, options?: UploadOptions): Promise<UploadResponse> {
		const { apiEndpoint, apiKey } = this.config;

		try {
			// Convert stream to buffer for HTTP upload
			const chunks: Buffer[] = [];
			for await (const chunk of file.stream) {
				chunks.push(Buffer.from(chunk));
			}
			const buffer = Buffer.concat(chunks);

			// Upload to your custom API
			const response = await fetch(`${apiEndpoint}/upload`, {
				method: "POST",
				headers: {
					Authorization: `Bearer ${apiKey}`,
					"Content-Type": file.contentType,
					"X-File-Name": file.filename,
				},
				body: buffer,
			});

			if (!response.ok) {
				throw new Error(`Upload failed: ${response.statusText}`);
			}

			const data = (await response.json()) as any;

			this.info("File uploaded successfully", { key, size: buffer.length });

			return {
				key: data.id,
				url: data.url,
				provider: this.name,
				size: buffer.length,
				contentType: file.contentType,
				uploadedAt: new Date(),
				metadata: data.metadata,
			};
		} catch (error) {
			this.error("Upload failed", error as Error, { key });
			throw error;
		}
	}

	/**
	 * Execute delete operation
	 */
	protected async executeDelete(key: string, options?: DeleteOptions): Promise<void> {
		const { apiEndpoint, apiKey } = this.config;

		try {
			const response = await fetch(`${apiEndpoint}/files/${key}`, {
				method: "DELETE",
				headers: {
					Authorization: `Bearer ${apiKey}`,
				},
			});

			if (!response.ok && response.status !== 404) {
				throw new Error(`Delete failed: ${response.statusText}`);
			}

			this.info("File deleted successfully", { key });
		} catch (error) {
			this.error("Delete failed", error as Error, { key });
			throw error;
		}
	}
}

// Usage example
async function main() {
	const { StorageFactory } = await import("@gune/storage-core");

	const storage = StorageFactory.create(
		new CustomHttpStorageStrategy({
			apiEndpoint: "https://api.example.com",
			apiKey: process.env.API_KEY!,
		}),
	);

	// Upload file
	const result = await storage.uploadFile({
		stream: Readable.from(Buffer.from("Hello, World!")),
		filename: "test.txt",
		contentType: "text/plain",
	});

	console.log("Uploaded:", result.url);
}
