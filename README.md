# @gune/storage

Universal storage abstraction with pluggable strategies for Node.js applications.

## Features

- 🔌 **Pluggable Strategies**: S3, Cloudinary, Local storage, or create your own
- 🎯 **Type-Safe**: Full TypeScript support with strict type checking
- 🚀 **Modern**: Built for ES2022+ with async/await, streams, and events
- 🔄 **Retry Logic**: Built-in exponential backoff for transient failures
- 📊 **Progress Tracking**: Real-time upload progress via event emitters
- 🏗️ **Framework Agnostic**: Works with Express, Fastify, NestJS, or standalone
- 🧩 **Modular**: Install only the strategies you need

## Packages

| Package                                           | Description                     | Version                                                       |
| ------------------------------------------------- | ------------------------------- | ------------------------------------------------------------- |
| [@gune/storage-core](./packages/core)             | Core abstractions and utilities | ![npm](https://img.shields.io/npm/v/@gune/storage-core)       |
| [@gune/storage-local](./packages/local)           | Local filesystem storage        | ![npm](https://img.shields.io/npm/v/@gune/storage-local)      |
| [@gune/storage-s3](./packages/s3)                 | AWS S3 and compatible services  | ![npm](https://img.shields.io/npm/v/@gune/storage-s3)         |
| [@gune/storage-cloudinary](./packages/cloudinary) | Cloudinary media platform       | ![npm](https://img.shields.io/npm/v/@gune/storage-cloudinary) |
| [@gune/storage-nestjs](./packages/nestjs)         | NestJS integration module       | ![npm](https://img.shields.io/npm/v/@gune/storage-nestjs)     |

## Quick Start

```bash
npm install @gune/storage-core @gune/storage-s3
```

```typescript
import { StorageFactory } from '@gune/storage-core';
import { S3Strategy } from '@gune/storage-s3';

const storage = StorageFactory.create(new S3Strategy({
  region: 'us-east-1',
  bucket: 'my-bucket',
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID!,
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY!,
  },
}));

const result = await storage.uploadFile({
  stream: fs.createReadStream('./photo.jpg'),
  filename: 'photo.jpg',
  contentType: 'image/jpeg',
});

console.log('Uploaded:', result.url);
```

## Features

1. **@gune/storage-core** - Core abstractions and utilities
   - Location: `packages/core/`
   - Type-safe storage interfaces
   - Retry logic with exponential backoff
   - Event emitters for progress tracking
   - ULID-based file key generation
   - Stream utilities and MIME type detection

2. **@gune/storage-local** - Local filesystem storage
   - Location: `packages/local/`
   - Disk quota management
   - Automatic directory cleanup
   - File listing support
   - Metadata extraction

3. **@gune/storage-s3** - AWS S3 and compatible services
   - Location: `packages/s3/`
   - Multipart upload support
   - Pre-signed URLs
   - CloudFront CDN integration
   - DigitalOcean Spaces support
   - File listing and metadata

4. **@gune/storage-cloudinary** - Cloudinary media platform
   - Location: `packages/cloudinary/`
   - Image/video transformations
   - Auto resource type detection
   - Tag and context metadata
   - Transformation URL generation

5. **@gune/storage-nestjs** - NestJS integration
   - Location: `packages/nestjs/`
   - Dynamic module configuration
   - Dependency injection support
   - Multi-storage management
   - Async configuration with ConfigService

## 🎯 Key Features

### Framework Agnostic
- Core package works with any Node.js framework
- No dependencies on NestJS in core/strategy packages
- Separate NestJS adapter for DI integration

### Type-Safe
- Full TypeScript with strict mode
- Generic types for custom configurations
- Comprehensive type definitions

### Production Ready
- Built-in retry logic
- Error handling with custom error classes
- Progress tracking for large uploads
- Stream-based for memory efficiency

### Extensible
- Easy to create custom strategies
- Plugin architecture
- Multiple strategies simultaneously

## 📁 Directory Structure

```
gune-storage/
├── packages/
│   ├── core/
│   │   ├── src/
│   │   │   ├── types.ts              # Core interfaces
│   │   │   ├── errors.ts             # Error classes
│   │   │   ├── utils.ts              # Utility functions
│   │   │   ├── retry.ts              # Retry logic
│   │   │   ├── factory.ts            # StorageFactory
│   │   │   ├── base-strategy.ts      # Base class
│   │   │   ├── index.ts              # Exports
│   │   │   └── factory.test.ts       # Tests
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   └── README.md
│   │
│   ├── local/
│   │   ├── src/
│   │   │   └── index.ts              # LocalStorageStrategy
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   └── README.md
│   │
│   ├── s3/
│   │   ├── src/
│   │   │   └── index.ts              # S3StorageStrategy
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   └── README.md
│   │
│   ├── cloudinary/
│   │   ├── src/
│   │   │   └── index.ts              # CloudinaryStorageStrategy
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   └── README.md
│   │
│   └── nestjs/
│       ├── src/
│       │   ├── storage.module.ts     # Dynamic module
│       │   ├── decorators.ts         # @InjectStorage()
│       │   ├── interfaces.ts         # Module options
│       │   └── index.ts              # Exports
│       ├── package.json
│       ├── tsconfig.json
│       └── README.md
│
├── examples/
│   ├── s3-upload.ts                  # S3 example
│   ├── custom-strategy.ts            # Custom strategy example
│   └── nestjs-example/
│       ├── app.module.ts             # NestJS setup
│       └── upload.controller.ts      # Controller example
│
├── docs/                             # (Generated by TypeDoc)
├── package.json                      # Root package
├── turbo.json                        # Turborepo config
├── tsconfig.json                     # Shared TS config
├── README.md                         # Main docs
├── QUICKSTART.md                     # Quick start guide
├── MIGRATION.md                      # Migration guide
├── SETUP.md                          # Setup & publishing
├── LICENSE                           # MIT license
└── .gitignore
```

## 🚀 Steps for Publishing

### 1. Install Dependencies

```bash
npm install
```

### 2. Build Packages

```bash
npm run build
```

### 3. Run Tests

```bash
npm run test
```

### 4. Test Locally

Link packages to test in your project:

```bash
cd packages/core
npm link

cd ../../your-project
npm link @gune/storage-core
```

### 5. Publish to npm

```bash
# Login to npm
npm login

# Build and publish
npm run build
npm run release
```

## 📚 Documentation Guide

### For Users
- **QUICKSTART.md** - Get started in 5 minutes
- **README.md** - Complete documentation
- **packages/*/README.md** - Package-specific docs
- **examples/** - Working code examples

### For Maintainers
- **SETUP.md** - Development and publishing guide
- **MIGRATION.md** - Migration from old implementation


## 🧪 Testing Strategy

### Unit Tests
- StorageFactory registration
- Each strategy's upload/delete
- Error handling
- Retry logic

### Integration Tests
- End-to-end upload workflows
- Multi-strategy management
- NestJS module configuration

### Example Test

```typescript
import { describe, it, expect } from 'vitest';
import { StorageFactory } from '@gune/storage-core';

describe('StorageFactory', () => {
  it('should register strategy', () => {
    StorageFactory.register('test', strategy);
    expect(StorageFactory.has('test')).toBe(true);
  });
});
```

## 📊 Package Dependencies

### Core Package
- `ulid` - ULID generation
- `@types/node` - TypeScript types

### S3 Package
- `@aws-sdk/client-s3` - S3 client
- `@aws-sdk/lib-storage` - Multipart uploads
- `@aws-sdk/s3-request-presigner` - Signed URLs

### Cloudinary Package
- `cloudinary` - Cloudinary SDK

### NestJS Package
- `@nestjs/common` - NestJS core
- `@nestjs/core` - NestJS core

## 🎨 Customization Options

### Retry Configuration

```typescript
new S3StorageStrategy({
  retry: {
    maxAttempts: 5,
    initialDelay: 2000,
    maxDelay: 30000,
    backoffMultiplier: 2,
  },
});
```

### Custom Logger

```typescript
new S3StorageStrategy({
  logger: {
    debug: (msg, ctx) => console.debug(msg, ctx),
    info: (msg, ctx) => console.info(msg, ctx),
    warn: (msg, ctx) => console.warn(msg, ctx),
    error: (msg, err, ctx) => console.error(msg, err, ctx),
  },
});
```

### Progress Tracking

```typescript
await storage.uploadFile(file, {
  onProgress: (progress) => {
    console.log(`${progress.percentage}%`);
  },
});
```

## 🔐 Security Considerations

- Never commit credentials to git
- Use environment variables
- Enable pre-signed URLs for private files
- Set proper S3 bucket policies
- Use IAM roles in production

## 🚧 Future Enhancements

Potential features to add:
- [ ] Azure Blob Storage strategy
- [ ] Google Cloud Storage strategy
- [ ] FTP/SFTP strategy
- [ ] Resumable uploads
- [ ] Image optimization middleware
- [ ] Virus scanning integration
- [ ] Rate limiting
- [ ] Usage analytics

## 📞 Support

- GitHub Issues: https://github.com/BUDDGUN92/gune-storage/issues
- Documentation: See README.md files
- Examples: See examples/ directory

## License

MIT © BUDDGUN92
