# Contributing to @gune/storage

Thank you for your interest in contributing! This document provides guidelines for contributing to the project.

## Code of Conduct

Be respectful, inclusive, and constructive. We want this to be a welcoming community for everyone.

## How to Contribute

### Reporting Bugs

1. Check if the bug has already been reported in [Issues](https://github.com/BUDDGUN92/gune-storage/issues)
2. Create a new issue with:
   - Clear title
   - Steps to reproduce
   - Expected vs actual behavior
   - Environment (Node.js version, package versions, OS)
   - Code samples if applicable

### Suggesting Enhancements

1. Check existing issues and discussions
2. Create an issue with:
   - Clear description of the feature
   - Use cases and benefits
   - Potential implementation approach

### Pull Requests

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Make your changes
4. Add tests for new functionality
5. Ensure all tests pass
6. Update documentation
7. Commit with clear messages
8. Push to your fork
9. Open a Pull Request

## Development Setup

```bash
# Clone your fork
git clone https://github.com/YOUR_USERNAME/gune-storage.git
cd gune-storage

# Install dependencies
npm install

# Build packages
npm run build

# Run tests
npm run test

# Watch mode for development
npm run dev
```

## Project Structure

```
packages/
├── core/         # Core abstractions
├── local/        # Local storage strategy
├── s3/           # S3 storage strategy
├── cloudinary/   # Cloudinary strategy
└── nestjs/       # NestJS adapter

examples/         # Usage examples
```

## Coding Standards

### TypeScript

- Use strict mode
- Provide type annotations for public APIs
- Avoid `any` - use `unknown` if needed
- Use interface for objects, type for unions/primitives

### Naming Conventions

- Classes: `PascalCase`
- Interfaces: `PascalCase` (no `I` prefix)
- Functions/variables: `camelCase`
- Constants: `UPPER_SNAKE_CASE`
- Files: `kebab-case.ts`

### Code Style

```typescript
// ✅ Good
export class S3StorageStrategy extends BaseStorageStrategy {
  readonly name = 's3';

  constructor(config: S3Config) {
    super(config);
  }

  async uploadFile(file: FilePayload): Promise<UploadResponse> {
    // Implementation
  }
}

// ❌ Bad
export class s3Strategy {
  name: string = 's3';
  
  constructor(config: any) {
    // ...
  }
}
```

### Documentation

- Add JSDoc comments for public APIs
- Include examples in comments
- Update README.md for new features

```typescript
/**
 * Upload a file to storage
 * 
 * @param file - File payload with stream, filename, and content type
 * @param options - Upload options including folder and metadata
 * @returns Upload response with URL and key
 * 
 * @example
 * ```typescript
 * const result = await storage.uploadFile({
 *   stream: fs.createReadStream('./photo.jpg'),
 *   filename: 'photo.jpg',
 *   contentType: 'image/jpeg',
 * });
 * ```
 */
async uploadFile(
  file: FilePayload,
  options?: UploadOptions,
): Promise<UploadResponse> {
  // ...
}
```

## Testing

### Writing Tests

Use Vitest for testing:

```typescript
import { describe, it, expect, beforeEach } from 'vitest';

describe('StorageFactory', () => {
  beforeEach(() => {
    StorageFactory.clear();
  });

  it('should register a strategy', () => {
    const strategy = new MockStrategy();
    StorageFactory.register('test', strategy);
    
    expect(StorageFactory.has('test')).toBe(true);
  });
});
```

### Test Coverage

- Aim for >80% code coverage
- Test happy paths and error cases
- Mock external dependencies (AWS SDK, Cloudinary, etc.)

### Running Tests

```bash
# All tests
npm run test

# Watch mode
npm run test:watch

# Specific package
cd packages/core
npm run test
```

## Adding a New Storage Strategy

1. Create new package directory:
```bash
mkdir -p packages/my-strategy/src
```

2. Create package.json:
```json
{
  "name": "@gune/storage-my-strategy",
  "version": "0.1.0",
  "dependencies": {
    "@gune/storage-core": "workspace:*"
  }
}
```

3. Implement strategy:
```typescript
import { BaseStorageStrategy, FilePayload, UploadResponse } from '@gune/storage-core';

export class MyStorageStrategy extends BaseStorageStrategy {
  readonly name = 'my-storage';

  protected async executeUpload(
    file: FilePayload,
    key: string,
    options?: UploadOptions,
  ): Promise<UploadResponse> {
    // Your implementation
  }

  protected async executeDelete(
    key: string,
    options?: DeleteOptions,
  ): Promise<void> {
    // Your implementation
  }
}
```

4. Add tests
5. Add documentation
6. Update main README.md

## Commit Messages

Follow [Conventional Commits](https://www.conventionalcommits.org/):

```
feat: add support for Azure Blob Storage
fix: correct S3 URL generation for regions
docs: update installation instructions
test: add tests for retry logic
chore: update dependencies
```

Types:
- `feat`: New feature
- `fix`: Bug fix
- `docs`: Documentation
- `style`: Code style (formatting)
- `refactor`: Code refactoring
- `test`: Tests
- `chore`: Maintenance

## Versioning

We use [Semantic Versioning](https://semver.org/):

- **Major (1.0.0)**: Breaking changes
- **Minor (0.1.0)**: New features, backward compatible
- **Patch (0.0.1)**: Bug fixes

Create changesets for your changes:

```bash
npm run changeset
```

## Documentation

### README Updates

- Update relevant README.md files
- Add examples for new features
- Update API reference
- Keep examples runnable

### Examples

Add working examples to `examples/`:

```typescript
// examples/my-feature.ts
import { StorageFactory } from '@gune/storage-core';

async function main() {
  // Example usage
}

main().catch(console.error);
```

## Release Process

(For maintainers)

1. Ensure all tests pass
2. Review changesets
3. Update versions: `npm run version-packages`
4. Review CHANGELOG.md files
5. Build: `npm run build`
6. Publish: `npm run release`
7. Create GitHub release
8. Announce on social media

## Getting Help

- 💬 [GitHub Discussions](https://github.com/BUDDGUN92/gune-storage/discussions)
- 🐛 [Issue Tracker](https://github.com/BUDDGUN92/gune-storage/issues)
- 📧 Email: your-email@example.com

## Recognition

Contributors will be:
- Listed in CONTRIBUTORS.md
- Mentioned in release notes
- Credited in package README files

Thank you for contributing! 🎉
