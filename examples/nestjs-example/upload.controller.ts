import { Controller, Post, UseInterceptors } from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { InjectStorage } from "@gune/storage-nestjs";
import { StorageInstance } from "@gune/storage-core";
import { Readable } from "stream";

@Controller("upload")
export class UploadController {
	constructor(@InjectStorage() private readonly storage: StorageInstance, @InjectStorage("temp") private readonly tempStorage: StorageInstance) {}

	@Post("permanent")
	@UseInterceptors(FileInterceptor("file"))
	async uploadPermanent(@UploadedFile() file: Express.Multer.File) {
		const result = await this.storage.uploadFile({
			stream: Readable.from(file.buffer),
			filename: file.originalname,
			contentType: file.mimetype,
			size: file.size,
		});

		return {
			message: "File uploaded successfully",
			url: result.url,
			key: result.key,
		};
	}

	@Post("temporary")
	@UseInterceptors(FileInterceptor("file"))
	async uploadTemporary(@UploadedFile() file: Express.Multer.File) {
		const result = await this.tempStorage.uploadFile({
			stream: Readable.from(file.buffer),
			filename: file.originalname,
			contentType: file.mimetype,
			size: file.size,
		});

		return {
			message: "File uploaded to temporary storage",
			url: result.url,
			key: result.key,
		};
	}
}
