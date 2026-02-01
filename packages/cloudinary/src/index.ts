import { v2 as cloudinary, UploadApiResponse } from "cloudinary";
import {
	BaseStorageStrategy,
	BaseStorageConfig,
	FilePayload,
	UploadOptions,
	UploadResponse,
	DeleteOptions,
	UploadError,
	DeleteError,
	FileNotFoundError,
	ConfigurationError,
	normalizeFolder,
} from "@gune/storage-core";

/**
 * Cloudinary transformation options
 */
export interface CloudinaryTransformation {
	width?: number;
	height?: number;
	crop?: "scale" | "fit" | "fill" | "limit" | "pad" | "crop" | "thumb";
	gravity?: "auto" | "face" | "center" | "north" | "south" | "east" | "west";
	quality?: number | "auto" | "auto:best" | "auto:good" | "auto:eco" | "auto:low";
	format?: string;
	effect?: string;
	angle?: number;
	radius?: number | "max";
	overlay?: string;
	[key: string]: any;
}

/**
 * Configuration for Cloudinary storage strategy
 */
export interface CloudinaryStorageConfig extends BaseStorageConfig {
	/** Cloudinary cloud name */
	cloudName: string;
	/** API key */
	apiKey: string;
	/** API secret */
	apiSecret: string;
	/** Upload preset (for unsigned uploads) */
	uploadPreset?: string;
	/** Default resource type */
	resourceType?: "auto" | "image" | "video" | "raw";
	/** Default transformations to apply */
	defaultTransformations?: CloudinaryTransformation[];
	/** Enable secure URLs (HTTPS) */
	secure?: boolean;
	/** Custom folder for uploads */
	defaultFolder?: string;
	/** Generate unique filename */
	uniqueFilename?: boolean;
	/** Overwrite existing files */
	overwrite?: boolean;
	/** Add tags to uploaded files */
	tags?: string[];
}

/**
 * Cloudinary storage strategy
 */
export class CloudinaryStorageStrategy extends BaseStorageStrategy<CloudinaryStorageConfig> {
	readonly name = "cloudinary";

	constructor(config: CloudinaryStorageConfig) {
		super(config);

		if (!config.cloudName) {
			throw new ConfigurationError("cloudName is required for Cloudinary storage", this.name);
		}

		if (!config.apiKey) {
			throw new ConfigurationError("apiKey is required for Cloudinary storage", this.name);
		}

		if (!config.apiSecret) {
			throw new ConfigurationError("apiSecret is required for Cloudinary storage", this.name);
		}

		// Configure Cloudinary
		cloudinary.config({
			cloud_name: config.cloudName,
			api_key: config.apiKey,
			api_secret: config.apiSecret,
			secure: config.secure ?? true,
		});
	}

	/**
	 * Initialize and validate Cloudinary connection
	 */
	override async initialize(): Promise<void> {
		try {
			// Test connection by pinging API
			await cloudinary.api.ping();

			this.info("Initialized Cloudinary storage", {
				cloudName: this.config.cloudName,
			});
		} catch (error) {
			throw new ConfigurationError(`Failed to initialize Cloudinary storage: ${(error as Error).message}`, this.name);
		}
	}

	/**
	 * Execute upload operation
	 */
	protected async executeUpload(file: FilePayload, key: string, options?: UploadOptions): Promise<UploadResponse> {
		try {
			// Determine folder
			const folder = options?.folder ? normalizeFolder(options.folder) : this.config.defaultFolder ? normalizeFolder(this.config.defaultFolder) : undefined;

			// Extract public_id from key (remove extension)
			const publicId = key.replace(/\.[^/.]+$/, "");

			// Prepare upload options
			const uploadOptions: any = {
				resource_type: this.config.resourceType ?? "auto",
				folder,
				public_id: publicId,
				unique_filename: this.config.uniqueFilename ?? false,
				overwrite: this.config.overwrite ?? false,
				tags: [...(this.config.tags ?? []), ...(options?.metadata?.tags ? Object.values(options.metadata.tags) : [])],
				context: options?.metadata?.tags ?? {},
			};

			// Add transformations if provided
			if (this.config.defaultTransformations) {
				uploadOptions.transformation = this.config.defaultTransformations;
			}

			// Upload via stream
			const result = await new Promise<UploadApiResponse>((resolve, reject) => {
				const uploadStream = cloudinary.uploader.upload_stream(uploadOptions, (error, result) => {
					if (error) {
						reject(error);
					} else if (result) {
						resolve(result);
					} else {
						reject(new Error("Upload failed: no result returned"));
					}
				});

				// Track progress
				let bytesUploaded = 0;
				const totalSize = file.size ?? 0;

				file.stream.on("data", (chunk) => {
					bytesUploaded += chunk.length;
					if (totalSize > 0 && options?.onProgress) {
						this.emitProgress(bytesUploaded, totalSize, options.onProgress);
					}
				});

				file.stream.on("error", (error) => {
					reject(error);
				});

				// Pipe to Cloudinary
				file.stream.pipe(uploadStream);
			});

			this.info("File uploaded successfully", {
				publicId: result.public_id,
				size: result.bytes,
			});

			return {
				key: result.public_id,
				url: result.secure_url ?? result.url,
				provider: this.name,
				size: result.bytes,
				contentType: file.contentType,
				uploadedAt: new Date(result.created_at),
				metadata: {
					resourceType: result.resource_type,
					format: result.format,
					width: result.width,
					height: result.height,
					assetId: result.asset_id,
					versionId: result.version?.toString(),
				},
			};
		} catch (error) {
			this.error("Upload failed", error as Error, { key });
			throw new UploadError(`Failed to upload file: ${(error as Error).message}`, this.name, key);
		}
	}

	/**
	 * Execute delete operation
	 */
	protected async executeDelete(key: string, options?: DeleteOptions): Promise<void> {
		try {
			// Try deleting as different resource types
			const resourceTypes = ["image", "video", "raw"];
			let lastError: Error | null = null;

			for (const resourceType of resourceTypes) {
				try {
					const result: any = await cloudinary.uploader.destroy(key, { resource_type: resourceType });

					if (result.result === "ok") {
						this.info("File deleted successfully", { key, resourceType });
						return;
					}

					if (result.result === "not found") {
						lastError = new Error("File not found");
					}
				} catch (error) {
					lastError = error as Error;
				}
			}

			// If we get here, deletion failed for all resource types
			if (options?.ignoreNotFound && lastError?.message.includes("not found")) {
				this.debug("File not found, ignoring", { key });
				return;
			}

			if (lastError?.message.includes("not found")) {
				throw new FileNotFoundError(this.name, key);
			}

			throw lastError ?? new Error("Unknown error during deletion");
		} catch (error) {
			if (error instanceof FileNotFoundError) {
				throw error;
			}

			this.error("Delete failed", error as Error, { key });
			throw new DeleteError(`Failed to delete file: ${(error as Error).message}`, this.name, key);
		}
	}

	/**
	 * Generate URL with transformations
	 */
	getTransformedUrl(publicId: string, transformations: CloudinaryTransformation[]): string {
		return cloudinary.url(publicId, {
			transformation: transformations,
			secure: this.config.secure ?? true,
		});
	}

	/**
	 * Get file metadata
	 */
	override async getMetadata(key: string): Promise<Record<string, unknown>> {
		try {
			const result = await cloudinary.api.resource(key, {
				resource_type: "image",
			});

			return {
				publicId: result.public_id,
				format: result.format,
				resourceType: result.resource_type,
				size: result.bytes,
				width: result.width,
				height: result.height,
				url: result.secure_url ?? result.url,
				createdAt: new Date(result.created_at),
				tags: result.tags,
				context: result.context,
			};
		} catch (error: any) {
			if (error.error?.http_code === 404) {
				throw new FileNotFoundError(this.name, key);
			}
			throw error;
		}
	}

	/**
	 * Check if file exists
	 */
	override async fileExists(key: string): Promise<boolean> {
		try {
			await this.getMetadata(key);
			return true;
		} catch (error) {
			if (error instanceof FileNotFoundError) {
				return false;
			}
			throw error;
		}
	}
}
