import { ulid } from "ulid";
import { Readable, PassThrough } from "stream";
import * as crypto from "crypto";
import * as path from "path";

/**
 * Generate a unique file key using ULID
 */
export function generateFileKey(filename: string, prefix?: string): string {
	const id = ulid();
	const ext = path.extname(filename);
	const basename = path.basename(filename, ext);
	const sanitized = sanitizeFilename(basename);

	const key = `${id}-${sanitized}${ext}`;
	return prefix ? `${prefix}/${key}` : key;
}

/**
 * Sanitize filename for safe storage
 */
export function sanitizeFilename(filename: string): string {
	return filename
		.replace(/[^a-zA-Z0-9.-]/g, "_")
		.replace(/_{2,}/g, "_")
		.replace(/^_|_$/g, "")
		.substring(0, 100);
}

/**
 * Extract storage key from URL
 */
export function extractKeyFromUrl(url: string): string {
	try {
		const parsed = new URL(url);
		// Remove leading slash
		return parsed.pathname.slice(1);
	} catch {
		// If not a valid URL, assume it's already a key
		return url.replace(/^\//, "");
	}
}

/**
 * Calculate stream size
 */
export async function calculateStreamSize(stream: Readable): Promise<number> {
	let size = 0;

	return new Promise((resolve, reject) => {
		stream.on("data", (chunk) => {
			size += chunk.length;
		});

		stream.on("end", () => { resolve(size); });
		stream.on("error", reject);
	});
}

/**
 * Clone a readable stream
 */
export function cloneStream(stream: Readable): Readable {
	const passThrough = new PassThrough();
	stream.pipe(passThrough);
	return passThrough;
}

/**
 * Detect MIME type from file buffer
 */
export function detectMimeType(buffer: Buffer): string | null {
	// PNG
	if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) {
		return "image/png";
	}

	// JPEG
	if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
		return "image/jpeg";
	}

	// GIF
	if (buffer[0] === 0x47 && buffer[1] === 0x49 && buffer[2] === 0x46) {
		return "image/gif";
	}

	// WebP
	if (buffer[8] === 0x57 && buffer[9] === 0x45 && buffer[10] === 0x42 && buffer[11] === 0x50) {
		return "image/webp";
	}

	// PDF
	if (buffer[0] === 0x25 && buffer[1] === 0x50 && buffer[2] === 0x44 && buffer[3] === 0x46) {
		return "application/pdf";
	}

	// ZIP
	if (buffer[0] === 0x50 && buffer[1] === 0x4b) {
		return "application/zip";
	}

	return null;
}

/**
 * Generate ETag for file content
 */
export function generateETag(content: Buffer | string): string {
	return crypto.createHash("md5").update(content).digest("hex");
}

/**
 * Format bytes to human-readable string
 */
export function formatBytes(bytes: number): string {
	if (bytes === 0) return "0 Bytes";

	const k = 1024;
	const sizes = ["Bytes", "KB", "MB", "GB", "TB"];
	const i = Math.floor(Math.log(bytes) / Math.log(k));

	return `${parseFloat((bytes / Math.pow(k, i)).toFixed(2))} ${sizes[i]}`;
}

/**
 * Parse content-range header
 */
export function parseContentRange(header: string): {
	start: number;
	end: number;
	total: number;
} | null {
	const match = /bytes (\d+)-(\d+)\/(\d+)/.exec(header);

	if (!match) {
		return null;
	}

	return {
		start: parseInt(match[1]!, 10),
		end: parseInt(match[2]!, 10),
		total: parseInt(match[3]!, 10),
	};
}

/**
 * Sleep utility for retry delays
 */
export function sleep(ms: number): Promise<void> {
	return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Normalize folder path
 */
export function normalizeFolder(folder?: string): string {
	if (!folder) return "";

	return folder.replace(/^\/+|\/+$/g, "").replace(/\/+/g, "/");
}

/**
 * Join path segments
 */
export function joinPath(...segments: string[]): string {
	return segments.filter(Boolean).join("/").replace(/\/+/g, "/");
}
