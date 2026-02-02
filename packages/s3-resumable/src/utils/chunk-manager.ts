import { Readable } from "stream";
import { EventEmitter } from "events";
import { writeFile, unlink } from "fs/promises";
import { tmpdir } from "os";
import { join } from "path";

/**
 * Chunk data container
 */
interface Chunk {
	data: Buffer;
	isFile: boolean;
	filePath?: string;
}

/**
 * Backpressure-aware stream chunk manager
 */
export class ChunkManager extends EventEmitter {
	private buffer: Chunk[] = [];
	private stream: Readable | null = null;
	private paused: boolean = false;
	private ended: boolean = false;
	private readonly maxBufferedChunks: number;
	private readonly chunkBufferSize: number;
	private tempFiles: string[] = [];
	private bytesRead: number = 0;

	constructor(
		_chunkSize: number,
		maxBufferedChunks: number = 3,
		chunkBufferSize: number = 10 * 1024 * 1024, // 10 MB
	) {
		super();
		this.maxBufferedChunks = maxBufferedChunks;
		this.chunkBufferSize = chunkBufferSize;
	}

	/**
	 * Initialize with a readable stream
	 */
	setStream(stream: Readable): void {
		this.stream = stream;
		this.setupStreamHandlers();
	}

	/**
	 * Setup stream event handlers
	 */
	private setupStreamHandlers(): void {
		if (!this.stream) return;

		this.stream.on("data", (chunk: Buffer) => {
			this.handleData(chunk);
		});

		this.stream.on("end", () => {
			this.ended = true;
			this.emit("end");
		});

		this.stream.on("error", (error: Error) => {
			this.emit("error", error);
		});
	}

	/**
	 * Handle incoming data from stream
	 */
	private handleData(chunk: Buffer): void {
		// Check if we need to pause due to backpressure
		if (this.buffer.length >= this.maxBufferedChunks) {
			this.pauseStream();
		}

		// Decide whether to buffer in memory or write to file
		const useFile = chunk.length > this.chunkBufferSize;

		if (useFile) {
			// Write to temporary file
			this.bufferToFile(chunk);
		} else {
			// Buffer in memory
			this.buffer.push({
				data: chunk,
				isFile: false,
			});
		}

		this.bytesRead += chunk.length;
	}

	/**
	 * Buffer chunk to temporary file
	 */
	private async bufferToFile(chunk: Buffer): Promise<void> {
		const filePath = join(tmpdir(), `chunk-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`);

		try {
			await writeFile(filePath, chunk);
			this.tempFiles.push(filePath);
			this.buffer.push({
				data: Buffer.alloc(0), // Placeholder
				isFile: true,
				filePath,
			});
		} catch (error) {
			this.emit("error", error);
		}
	}

	/**
	 * Read next chunk from buffer
	 */
	async readChunk(): Promise<Buffer | null> {
		// Resume stream if we have capacity
		if (this.buffer.length < this.maxBufferedChunks && this.paused) {
			this.resumeStream();
		}

		// Wait for chunk if buffer is empty and stream not ended
		if (this.buffer.length === 0) {
			if (this.ended) {
				return null;
			}

			// Wait for data
			await new Promise<void>((resolve) => {
				const checkData = () => {
					if (this.buffer.length > 0 || this.ended) {
						this.stream?.off("data", checkData);
						resolve();
					}
				};
				this.stream?.on("data", checkData);
			});

			if (this.buffer.length === 0) {
				return null;
			}
		}

		// Get chunk from buffer
		const chunk = this.buffer.shift()!;

		// Resume stream if buffer has space
		if (this.buffer.length < this.maxBufferedChunks && this.paused) {
			this.resumeStream();
		}

		// Return data (read from file if needed)
		if (chunk.isFile && chunk.filePath) {
			const fs = await import("fs/promises");
			const data = await fs.readFile(chunk.filePath);
			// Clean up temp file
			await this.cleanupTempFile(chunk.filePath);
			return data;
		}

		return chunk.data;
	}

	/**
	 * Pause the stream
	 */
	pauseStream(): void {
		if (this.stream && !this.paused) {
			this.stream.pause();
			this.paused = true;
			this.emit("backpressure", {
				action: "pause",
				bufferedChunks: this.buffer.length,
				maxBufferedChunks: this.maxBufferedChunks,
				timestamp: new Date(),
			});
		}
	}

	/**
	 * Resume the stream
	 */
	resumeStream(): void {
		if (this.stream && this.paused) {
			this.stream.resume();
			this.paused = false;
			this.emit("backpressure", {
				action: "resume",
				bufferedChunks: this.buffer.length,
				maxBufferedChunks: this.maxBufferedChunks,
				timestamp: new Date(),
			});
		}
	}

	/**
	 * Pause externally (for graceful shutdown)
	 */
	pause(): void {
		this.pauseStream();
	}

	/**
	 * Resume externally (after graceful shutdown)
	 */
	resume(): void {
		this.resumeStream();
	}

	/**
	 * Clean up temporary file
	 */
	private async cleanupTempFile(filePath: string): Promise<void> {
		try {
			await unlink(filePath);
			this.tempFiles = this.tempFiles.filter((f) => f !== filePath);
		} catch (error) {
			// Ignore errors during cleanup
		}
	}

	/**
	 * Clean up all resources
	 */
	async cleanup(): Promise<void> {
		// Clean up all temp files
		await Promise.all(this.tempFiles.map((filePath) => this.cleanupTempFile(filePath)));

		this.buffer = [];
		this.stream = null;
		this.removeAllListeners();
	}

	/**
	 * Get current statistics
	 */
	getStats() {
		return {
			bufferedChunks: this.buffer.length,
			maxBufferedChunks: this.maxBufferedChunks,
			paused: this.paused,
			ended: this.ended,
			bytesRead: this.bytesRead,
			tempFiles: this.tempFiles.length,
		};
	}
}
