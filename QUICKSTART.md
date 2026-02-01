# Quick Start Guide

Get started with @gune/storage in 5 minutes.

## Installation

```bash
# Install core and your preferred strategy
npm install @gune/storage-core @gune/storage-s3

# Or for local development
npm install @gune/storage-core @gune/storage-local
```

## Standalone Usage (Framework-agnostic)

### S3 Storage

```typescript
import { StorageFactory } from '@gune/storage-core';
import { S3StorageStrategy } from '@gune/storage-s3';
import * as fs from 'fs';

// Configure storage
const storage = StorageFactory.create(
  new S3StorageStrategy({
    region: process.env.AWS_REGION!,
    bucket: process.env.S3_BUCKET!,
    credentials: {
      accessKeyId: process.env.AWS_ACCESS_KEY_ID!,
      secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY!,
    },
  }),
);

// Upload a file
const result = await storage.uploadFile({
  stream: fs.createReadStream('./photo.jpg'),
  filename: 'photo.jpg',
  contentType: 'image/jpeg',
});

console.log('Uploaded:', result.url);

// Delete a file
await storage.deleteFile(result.key);
```

### Local Storage

```typescript
import { StorageFactory } from '@gune/storage-core';
import { LocalStorageStrategy } from '@gune/storage-local';

const storage = StorageFactory.create(
  new LocalStorageStrategy({
    basePath: './uploads',
    baseUrl: 'http://localhost:3000/uploads',
  }),
);

// Same API as S3!
const result = await storage.uploadFile({
  stream: fs.createReadStream('./photo.jpg'),
  filename: 'photo.jpg',
  contentType: 'image/jpeg',
});
```

## NestJS Usage

### 1. Install Packages

```bash
npm install @gune/storage-core @gune/storage-s3 @gune/storage-nestjs
```

### 2. Configure Module

```typescript
// app.module.ts
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { StorageModule } from '@gune/storage-nestjs';
import { S3StorageStrategy } from '@gune/storage-s3';

@Module({
  imports: [
    ConfigModule.forRoot(),
    StorageModule.forRootAsync({
      imports: [ConfigModule],
      isGlobal: true,
      useFactory: (config: ConfigService) => ({
        strategy: new S3StorageStrategy({
          region: config.get('AWS_REGION')!,
          bucket: config.get('S3_BUCKET')!,
          credentials: {
            accessKeyId: config.get('AWS_ACCESS_KEY_ID')!,
            secretAccessKey: config.get('AWS_SECRET_ACCESS_KEY')!,
          },
        }),
      }),
      inject: [ConfigService],
    }),
  ],
})
export class AppModule {}
```

### 3. Use in Services

```typescript
// file.service.ts
import { Injectable } from '@nestjs/common';
import { InjectStorage } from '@gune/storage-nestjs';
import { StorageInstance } from '@gune/storage-core';
import { Readable } from 'stream';

@Injectable()
export class FileService {
  constructor(
    @InjectStorage() private readonly storage: StorageInstance,
  ) {}

  async uploadFile(file: Express.Multer.File) {
    return await this.storage.uploadFile({
      stream: Readable.from(file.buffer),
      filename: file.originalname,
      contentType: file.mimetype,
      size: file.size,
    });
  }

  async deleteFile(key: string) {
    await this.storage.deleteFile(key);
  }
}
```

### 4. Use in Controllers

```typescript
// file.controller.ts
import { Controller, Post, UseInterceptors, UploadedFile } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { FileService } from './file.service';

@Controller('files')
export class FileController {
  constructor(private readonly fileService: FileService) {}

  @Post('upload')
  @UseInterceptors(FileInterceptor('file'))
  async upload(@UploadedFile() file: Express.Multer.File) {
    const result = await this.fileService.uploadFile(file);
    return { url: result.url, key: result.key };
  }
}
```

## Environment Variables

Create a `.env` file:

```bash
# S3 Configuration
AWS_REGION=us-east-1
S3_BUCKET=my-bucket-name
AWS_ACCESS_KEY_ID=your-access-key
AWS_SECRET_ACCESS_KEY=your-secret-key

# Local Storage Configuration (alternative)
STORAGE_DRIVER=local
STORAGE_PATH=./uploads
STORAGE_URL=http://localhost:3000/uploads

# Cloudinary Configuration (alternative)
CLOUDINARY_CLOUD_NAME=your-cloud-name
CLOUDINARY_API_KEY=your-api-key
CLOUDINARY_API_SECRET=your-api-secret
```

## Advanced Features

### Progress Tracking

```typescript
await storage.uploadFile(
  { stream, filename, contentType },
  {
    onProgress: (progress) => {
      console.log(`${progress.percentage}% complete`);
    },
  },
);
```

### Pre-signed URLs (S3)

```typescript
// Generate temporary download URL
const url = await storage.getSignedUrl(fileKey, {
  expiresIn: 3600, // 1 hour
});
```

### Multiple Files

```typescript
const files = [
  { stream: stream1, filename: 'file1.jpg', contentType: 'image/jpeg' },
  { stream: stream2, filename: 'file2.jpg', contentType: 'image/jpeg' },
];

const results = await storage.uploadMultiple(files, {
  folder: 'batch-upload',
});
```

### File Organization

```typescript
// Upload to specific folder
await storage.uploadFile(
  { stream, filename, contentType },
  { folder: 'user-123/profile' },
);
// Results in: user-123/profile/01HN123ABC-filename.jpg
```

## Next Steps

- Read the [Full Documentation](./README.md)
- Check out [Examples](./examples/)
- See [Migration Guide](./MIGRATION.md) if upgrading
- Learn about [Custom Strategies](./examples/custom-strategy.ts)

## Available Strategies

| Package                    | Provider                    | Install                                |
| -------------------------- | --------------------------- | -------------------------------------- |
| `@gune/storage-local`      | Local Filesystem            | `npm install @gune/storage-local`      |
| `@gune/storage-s3`         | AWS S3, DigitalOcean Spaces | `npm install @gune/storage-s3`         |
| `@gune/storage-cloudinary` | Cloudinary                  | `npm install @gune/storage-cloudinary` |

## Common Recipes

### Switch Between Local and S3 Based on Environment

```typescript
import { LocalStorageStrategy } from '@gune/storage-local';
import { S3StorageStrategy } from '@gune/storage-s3';

const strategy = process.env.NODE_ENV === 'production'
  ? new S3StorageStrategy({ ... })
  : new LocalStorageStrategy({ ... });

const storage = StorageFactory.create(strategy);
```

### Multiple Storage Backends (NestJS)

```typescript
@Module({
  imports: [
    // Default storage
    StorageModule.forRoot({
      strategy: new S3StorageStrategy({ ... }),
    }),
    // Temporary storage
    StorageModule.forRoot({
      name: 'temp',
      strategy: new LocalStorageStrategy({ ... }),
    }),
  ],
})
export class AppModule {}

// Usage
constructor(
  @InjectStorage() private storage: StorageInstance,
  @InjectStorage('temp') private tempStorage: StorageInstance,
) {}
```

### Custom Strategy

```typescript
import { BaseStorageStrategy } from '@gune/storage-core';

class MyStrategy extends BaseStorageStrategy {
  readonly name = 'my-custom-storage';

  protected async executeUpload(file, key, options) {
    // Your custom upload logic
    return {
      key,
      url: `https://my-cdn.com/${key}`,
      provider: this.name,
      size: file.size ?? 0,
      contentType: file.contentType,
      uploadedAt: new Date(),
    };
  }

  protected async executeDelete(key, options) {
    // Your custom delete logic
  }
}

const storage = StorageFactory.create(new MyStrategy(config));
```

## Troubleshooting

### "Cannot find module @gune/storage-core"

Make sure you installed the package:
```bash
npm install @gune/storage-core
```

### TypeScript Errors

Ensure you have TypeScript >= 5.0:
```bash
npm install -D typescript@latest
```

### S3 Upload Fails

Check your AWS credentials and bucket permissions:
```bash
aws s3 ls s3://your-bucket-name
```

### Local Storage Path Issues

Ensure the directory exists or set `basePath` to an absolute path:
```typescript
import * as path from 'path';

new LocalStorageStrategy({
  basePath: path.join(process.cwd(), 'uploads'),
  baseUrl: '/uploads',
});
```

## Support

- 📖 [Full Documentation](./README.md)
- 🐛 [Report Issues](https://github.com/BUDDGUN92/gune-storage/issues)
- 💬 [Discussions](https://github.com/BUDDGUN92/gune-storage/discussions)
- 📧 Email: your-email@example.com

## License

MIT © BUDDGUN92
