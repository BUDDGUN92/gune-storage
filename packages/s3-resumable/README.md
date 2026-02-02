# @gune/storage-s3-resumable

Resumable S3 upload strategy with Redis session persistence for `@gune/storage`.

> **Note:** This package is currently under development. Full documentation will be available soon.

## Features

- ✅ Resumable multipart uploads to S3
- ✅ Redis-based session persistence
- ✅ Automatic part size optimization
- ✅ Bandwidth throttling
- ✅ Stream backpressure handling
- ✅ Graceful shutdown support
- ✅ S3 state verification with caching
- ✅ Distributed locking for multi-instance coordination
- ✅ Comprehensive monitoring and metrics

## Installation

```bash
npm install @gune/storage-s3-resumable @gune/storage-s3 @gune/storage-core redis
```

## Quick Start

```typescript
import { ResumableS3StorageStrategy } from '@gune/storage-s3-resumable';

const storage = new ResumableS3StorageStrategy({
  region: 'us-east-1',
  bucket: 'my-bucket',
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID!,
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY!,
  },
  resumable: {
    redis: {
      host: 'localhost',
      port: 6379,
    },
  },
});

// Initiate resumable upload
const session = await storage.initiateResumableUpload(file, options);

// Upload parts...
// Complete upload...
```

## Documentation

Full documentation coming soon.

## License

MIT
