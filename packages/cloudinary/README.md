# @gune/storage-cloudinary

Cloudinary storage strategy for the Gune Storage system.

## Installation

```bash
npm install @gune/storage-cloudinary cloudinary
```

## Usage

### Standalone

```typescript
import { CloudinaryStorageStrategy } from '@gune/storage-cloudinary';

const storage = new CloudinaryStorageStrategy({
  cloudName: process.env.CLOUDINARY_CLOUD_NAME,
  apiKey: process.env.CLOUDINARY_API_KEY,
  apiSecret: process.env.CLOUDINARY_API_SECRET,
  folder: 'uploads',
});

// Upload a file
const result = await storage.store(
  Buffer.from('image data'),
  'photo.jpg',
  { contentType: 'image/jpeg' }
);
```

### With NestJS

```typescript
import { StorageModule } from '@gune/storage-nestjs';
import { CloudinaryStorageStrategy } from '@gune/storage-cloudinary';

@Module({
  imports: [
    StorageModule.forRoot({
      strategy: new CloudinaryStorageStrategy({
        cloudName: process.env.CLOUDINARY_CLOUD_NAME,
        apiKey: process.env.CLOUDINARY_API_KEY,
        apiSecret: process.env.CLOUDINARY_API_SECRET,
        folder: 'uploads',
      }),
    }),
  ],
})
export class AppModule {}
```

## Configuration

### CloudinaryStorageStrategyConfig

- `cloudName`: Your Cloudinary cloud name
- `apiKey`: Your Cloudinary API key
- `apiSecret`: Your Cloudinary API secret
- `folder?`: Default folder for uploads
- `useFilename?`: Preserve original filename (default: true)
- `uniqueFilename?`: Add unique suffix to filenames (default: false)
- `resourceType?`: Resource type ('image', 'video', 'raw', 'auto')

## Features

- Image and video upload
- Automatic image optimization
- Transformation support
- Responsive image delivery
- CDN distribution
- File retrieval
- File deletion
- Metadata support

## Image Transformations

```typescript
// Get URL with transformations
const url = await storage.getUrl(key, {
  transformation: {
    width: 300,
    height: 300,
    crop: 'fill',
    quality: 'auto',
    fetch_format: 'auto',
  },
});
```

## Use Cases

- Image-heavy applications
- Media management systems
- User profile photos
- Product catalogs
- Video streaming

## License

MIT © BUDDGUN92