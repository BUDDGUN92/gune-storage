import * as fs from "fs";
import * as path from "path";
import { StorageFactory } from "@gune/storage-core";
import { S3StorageStrategy } from "@gune/storage-s3";

/**
 * Example: Upload file to S3
 *
 * Usage:
 *   node examples/s3-upload.js path/to/file.jpg
 */

async function main() {
	const filePath = process.argv[2];

	if (!filePath) {
		console.error("Usage: node s3-upload.js <file-path>");
		process.exit(1);
	}

	// Configure S3 storage
	const s3Storage = StorageFactory.create(
		new S3StorageStrategy({
			region: process.env.AWS_REGION ?? "us-east-1",
			bucket: process.env.S3_BUCKET!,
			credentials: {
				accessKeyId: process.env.AWS_ACCESS_KEY_ID!,
				secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY!,
			},
		}),
	);

	// Upload file
	console.log(`Uploading ${filePath}...`);

	const result = await s3Storage.uploadFile(
		{
			stream: fs.createReadStream(filePath),
			filename: path.basename(filePath),
			contentType: "application/octet-stream",
			size: fs.statSync(filePath).size,
		},
		{
			folder: "uploads",
			onProgress: (progress) => {
				console.log(`Progress: ${progress.percentage}%`);
			},
		},
	);

	console.log("Upload complete!");
	console.log("URL:", result.url);
	console.log("Key:", result.key);
	console.log("Size:", result.size, "bytes");
}

main().catch(console.error);
