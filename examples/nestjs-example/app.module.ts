import { Module } from "@nestjs/common";
import { ConfigModule, ConfigService } from "@nestjs/config";
import { StorageModule } from "@gune/storage-nestjs";
import { S3StorageStrategy } from "@gune/storage-s3";
import { LocalStorageStrategy } from "@gune/storage-local";
import { UploadController } from "./upload.controller";

@Module({
	imports: [
		ConfigModule.forRoot(),

		// Configure default storage (S3)
		StorageModule.forRootAsync({
			imports: [ConfigModule],
			isGlobal: true,
			useFactory: (config: ConfigService) => ({
				strategy: new S3StorageStrategy({
					region: config.getOrThrow("AWS_REGION"),
					bucket: config.getOrThrow("S3_BUCKET"),
					credentials: {
						accessKeyId: config.getOrThrow("AWS_ACCESS_KEY_ID"),
						secretAccessKey: config.getOrThrow("AWS_SECRET_ACCESS_KEY"),
					},
				}),
			}),
			inject: [ConfigService],
		}),

		// Configure named storage for temporary files
		StorageModule.forRoot({
			name: "temp",
			strategy: new LocalStorageStrategy({
				basePath: "./temp-storage",
				baseUrl: "/temp",
			}),
		}),
	],
	controllers: [UploadController],
})
export class AppModule {}
