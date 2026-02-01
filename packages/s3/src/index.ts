import { S3Client, DeleteObjectCommand, HeadObjectCommand, ListObjectsV2Command, GetObjectCommand } from "@aws-sdk/client-s3";
import { Upload } from "@aws-sdk/lib-storage";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import {
	BaseStorageStrategy,
	BaseStorageConfig,
	FilePayload,
	UploadOptions,
	UploadResponse,
	DeleteOptions,
	SignedUrlOptions,
	ListOptions,
	ListResult,
	UploadError,
	DeleteError,
	FileNotFoundError,
	ConfigurationError,
	joinPath,
} from "@gune/storage-core";

/**
 * AWS credentials configuration
 */
export interface AwsCredentials {
	accessKeyId: string;
	secretAccessKey: string;
	sessionToken?: string;
}

/**
 * Configuration for S3 storage strategy
 */
export interface S3StorageConfig extends BaseStorageConfig {
	/** AWS region */
	region: string;
	/** S3 bucket name */
	bucket: string;
	/** AWS credentials */
	credentials: AwsCredentials;
	/** Custom endpoint (for S3-compatible services like DigitalOcean Spaces) */
	endpoint?: string;
	/** Force path style (required for some S3-compatible services) */
	forcePathStyle?: boolean;
	/** CloudFront distribution domain */
	cloudFrontDomain?: string;
	/** Default ACL for uploaded files */
	acl?: "private" | "public-read" | "public-read-write" | "authenticated-read";
	/** Multipart upload part size in bytes (default: 5MB) */
	partSize?: number;
	/** Number of concurrent upload parts (default: 4) */
	queueSize?: number;
}

/**
 * AWS S3 storage strategy
 */
export class S3StorageStrategy extends BaseStorageStrategy<S3StorageConfig> {
	readonly name = "s3";
	private client: S3Client;

	constructor(config: S3StorageConfig) {
		super(config);

		if (!config.region) {
			throw new ConfigurationError("region is required for S3 storage", this.name);
		}

		if (!config.bucket) {
			throw new ConfigurationError("bucket is required for S3 storage", this.name);
		}

		if (!config.credentials) {
			throw new ConfigurationError("credentials are required for S3 storage", this.name);
		}

		// Initialize S3 client
		this.client = new S3Client({
			region: config.region,
			credentials: config.credentials,
			endpoint: config.endpoint,
			forcePathStyle: config.forcePathStyle ?? false,
		});
	}

	/**
	 * Initialize and validate S3 connection
	 */
	override async initialize(): Promise<void> {
		try {
			// Test connection by listing objects with limit 1
			await this.client.send(
				new ListObjectsV2Command({
					Bucket: this.config.bucket,
					MaxKeys: 1,
				}),
			);

			this.info("Initialized S3 storage", {
				region: this.config.region,
				bucket: this.config.bucket,
			});
		} catch (error) {
			throw new ConfigurationError(`Failed to initialize S3 storage: ${(error as Error).message}`, this.name);
		}
	}

	/**
	 * Execute upload operation
	 */
	protected async executeUpload(file: FilePayload, key: string, options?: UploadOptions): Promise<UploadResponse> {
		try {
			// Prepare metadata
			const metadata: Record<string, string> = {};
			if (options?.metadata?.tags) {
				Object.entries(options.metadata.tags).forEach(([k, v]) => {
					metadata[k] = v;
				});
			}

			// Create multipart upload
			const upload = new Upload({
				client: this.client,
				params: {
					Bucket: this.config.bucket,
					Key: key,
					Body: file.stream,
					ContentType: file.contentType,
					CacheControl: options?.metadata?.cacheControl,
					ContentDisposition: options?.metadata?.contentDisposition,
					Metadata: Object.keys(metadata).length > 0 ? metadata : undefined,
					ACL: this.config.acl,
				},
				partSize: this.config.partSize ?? 5 * 1024 * 1024, // 5MB
				queueSize: this.config.queueSize ?? 4,
			});

			// Track progress
			upload.on("httpUploadProgress", (progress) => {
				if (progress.loaded && progress.total) {
					this.emitProgress(progress.loaded, progress.total, options?.onProgress);
				}
			});

			// Execute upload
			const result = await upload.done();

			// Get file size from S3
			const headResult = await this.client.send(
				new HeadObjectCommand({
					Bucket: this.config.bucket,
					Key: key,
				}),
			);

			// Construct URL
			const url = this.constructUrl(key);

			this.info("File uploaded successfully", {
				key,
				size: headResult.ContentLength,
			});

			return {
				key,
				url,
				provider: this.name,
				size: headResult.ContentLength ?? file.size ?? 0,
				contentType: file.contentType,
				uploadedAt: new Date(),
				metadata: {
					etag: result.ETag,
					versionId: result.VersionId,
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
			await this.client.send(
				new DeleteObjectCommand({
					Bucket: this.config.bucket,
					Key: key,
				}),
			);

			this.info("File deleted successfully", { key });
		} catch (error: any) {
			if (error.name === "NoSuchKey" && options?.ignoreNotFound) {
				this.debug("File not found, ignoring", { key });
				return;
			}

			if (error.name === "NoSuchKey") {
				throw new FileNotFoundError(this.name, key);
			}

			this.error("Delete failed", error, { key });
			throw new DeleteError(`Failed to delete file: ${error.message}`, this.name, key);
		}
	}

	/**
	 * Generate signed URL for temporary access
	 */
	override async getSignedUrl(key: string, options?: SignedUrlOptions): Promise<string> {
		try {
			const command = new GetObjectCommand({
				Bucket: this.config.bucket,
				Key: key,
				ResponseContentType: options?.contentType,
				ResponseContentDisposition: options?.contentDisposition,
			});

			const signedUrl = await getSignedUrl(this.client, command, {
				expiresIn: options?.expiresIn ?? 3600, // Default: 1 hour
			});

			return signedUrl;
		} catch (error) {
			throw new UploadError(`Failed to generate signed URL: ${(error as Error).message}`, this.name, key);
		}
	}

	/**
	 * List files in bucket
	 */
	override async listFiles(options?: ListOptions): Promise<ListResult> {
		try {
			const prefix = options?.prefix ? joinPath(options.prefix) : undefined;
			const limit = options?.limit ?? 1000;

			const command = new ListObjectsV2Command({
				Bucket: this.config.bucket,
				Prefix: prefix,
				MaxKeys: limit,
				ContinuationToken: options?.continuationToken,
			});

			const response = await this.client.send(command);

			const files = (response.Contents ?? []).map((obj) => ({
				key: obj.Key!,
				size: obj.Size!,
				lastModified: obj.LastModified!,
				contentType: undefined, // Not available in list response
			}));

			return {
				files,
				continuationToken: response.NextContinuationToken,
				hasMore: response.IsTruncated ?? false,
			};
		} catch (error) {
			throw new UploadError(`Failed to list files: ${(error as Error).message}`, this.name, undefined);
		}
	}

	/**
	 * Check if file exists
	 */
	override async fileExists(key: string): Promise<boolean> {
		try {
			await this.client.send(
				new HeadObjectCommand({
					Bucket: this.config.bucket,
					Key: key,
				}),
			);
			return true;
		} catch (error: any) {
			if (error.name === "NoSuchKey" || error.name === "NotFound") {
				return false;
			}
			throw error;
		}
	}

	/**
	 * Get file metadata
	 */
	override async getMetadata(key: string): Promise<Record<string, unknown>> {
		try {
			const result = await this.client.send(
				new HeadObjectCommand({
					Bucket: this.config.bucket,
					Key: key,
				}),
			);

			return {
				size: result.ContentLength,
				contentType: result.ContentType,
				lastModified: result.LastModified,
				etag: result.ETag,
				versionId: result.VersionId,
				metadata: result.Metadata,
				cacheControl: result.CacheControl,
				contentDisposition: result.ContentDisposition,
			};
		} catch (error: any) {
			if (error.name === "NoSuchKey" || error.name === "NotFound") {
				throw new FileNotFoundError(this.name, key);
			}
			throw error;
		}
	}

	/**
	 * Construct public URL for a file
	 */
	private constructUrl(key: string): string {
		// Use CloudFront domain if configured
		if (this.config.cloudFrontDomain) {
			const domain = this.config.cloudFrontDomain.replace(/\/$/, "");
			return `https://${domain}/${key}`;
		}

		// Use custom endpoint if configured (e.g., DigitalOcean Spaces)
		if (this.config.endpoint) {
			const endpoint = this.config.endpoint.replace(/^https?:\/\//, "").replace(/\/$/, "");
			return `https://${this.config.bucket}.${endpoint}/${key}`;
		}

		// Standard S3 URL
		return `https://${this.config.bucket}.s3.${this.config.region}.amazonaws.com/${key}`;
	}
}
