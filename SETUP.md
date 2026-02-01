# Setup & Publishing Guide

This guide explains how to develop, test, and publish the @gune/storage packages.

## Prerequisites

- Node.js >= 18.0.0
- npm >= 9.0.0
- Git

## Initial Setup

### 1. Clone and Install

```bash
cd gune-storage
npm install
```

This will install all dependencies for the monorepo and workspaces.

### 2. Build All Packages

```bash
npm run build
```

This uses Turbo to build all packages in the correct order (core → strategies → nestjs).

### 3. Run Tests

```bash
npm run test
```

## Development Workflow

### Watch Mode

```bash
npm run dev
```

This starts TypeScript compiler in watch mode for all packages.

### Building Specific Packages

```bash
cd packages/core
npm run build

cd packages/s3
npm run build
```

### Running Tests for Specific Packages

```bash
cd packages/core
npm run test:watch
```

## Package Structure

```
gune-storage/
├── packages/
│   ├── core/              # @gune/storage-core
│   ├── local/             # @gune/storage-local
│   ├── s3/                # @gune/storage-s3
│   ├── cloudinary/        # @gune/storage-cloudinary
│   └── nestjs/            # @gune/storage-nestjs
├── examples/              # Example usage
├── turbo.json             # Turborepo configuration
├── package.json           # Root package.json
├── tsconfig.json          # Shared TypeScript config
├── README.md              # Main documentation
└── MIGRATION.md           # Migration guide
```

## Versioning Strategy

We use [Changesets](https://github.com/changesets/changesets) for version management.

### Creating a Changeset

When you make changes, create a changeset:

```bash
npm run changeset
```

This will prompt you to:
1. Select which packages changed
2. Choose version bump type (major/minor/patch)
3. Write a description of changes

### Version Bump

When ready to release:

```bash
npm run version-packages
```

This updates package.json versions and CHANGELOG.md files.

### Publishing to npm

#### 1. Setup npm Authentication

```bash
npm login
```

Or use npm token:

```bash
echo "//registry.npmjs.org/:_authToken=YOUR_TOKEN" > ~/.npmrc
```

#### 2. Update Package Scope

Before publishing, replace `@gune` with your actual npm scope:

**Option A: Personal Scope**
```bash
# Find and replace in all package.json files
find packages -name "package.json" -exec sed -i 's/@gune/@your-username/g' {} \;
```

**Option B: Organization Scope**
```bash
# If you have an npm organization
find packages -name "package.json" -exec sed -i 's/@gune/@your-org-name/g' {} \;
```

**Option C: Unscoped Packages**

Remove the scope entirely and use unique package names:
```json
{
  "name": "universal-storage-core",
  "name": "universal-storage-s3",
  // etc.
}
```

#### 3. Build and Publish

```bash
# Build all packages
npm run build

# Publish to npm
npm run release
```

This will:
- Build all packages
- Run tests
- Publish changed packages to npm
- Create git tags

#### 4. Manual Publishing (Alternative)

If you need to publish manually:

```bash
cd packages/core
npm publish --access public

cd ../local
npm publish --access public

cd ../s3
npm publish --access public

cd ../cloudinary
npm publish --access public

cd ../nestjs
npm publish --access public
```

## Testing Before Publishing

### 1. Link Packages Locally

```bash
# In core package
cd packages/core
npm link

# In local package
cd packages/local
npm link @gune/storage-core
npm link

# Test in your project
cd /path/to/your/project
npm link @gune/storage-core
npm link @gune/storage-local
```

### 2. Test with Verdaccio (Local npm Registry)

```bash
# Install verdaccio
npm install -g verdaccio

# Run local registry
verdaccio

# Publish to local registry
npm publish --registry http://localhost:4873

# Install from local registry in test project
npm install @gune/storage-core --registry http://localhost:4873
```

### 3. Use npm pack

```bash
cd packages/core
npm pack

# This creates gune-storage-core-0.1.0.tgz
# Install in test project:
cd /path/to/test/project
npm install /path/to/gune-storage/packages/core/gune-storage-core-0.1.0.tgz
```

## CI/CD Setup

### GitHub Actions

Create `.github/workflows/publish.yml`:

```yaml
name: Publish Packages

on:
  push:
    branches:
      - main

jobs:
  publish:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3
      
      - name: Setup Node.js
        uses: actions/setup-node@v3
        with:
          node-version: '18'
          registry-url: 'https://registry.npmjs.org'
      
      - name: Install dependencies
        run: npm install
      
      - name: Build packages
        run: npm run build
      
      - name: Run tests
        run: npm run test
      
      - name: Create Release Pull Request or Publish
        uses: changesets/action@v1
        with:
          publish: npm run release
        env:
          GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}
          NPM_TOKEN: ${{ secrets.NPM_TOKEN }}
```

## Documentation

### Generating API Docs with TypeDoc

```bash
npm install -D typedoc

# Add to package.json scripts
"docs": "typedoc --out docs packages/*/src/index.ts"

# Generate docs
npm run docs
```

### Publishing Docs to GitHub Pages

```bash
# Build docs
npm run docs

# Deploy to gh-pages branch
npx gh-pages -d docs
```

## Updating Dependencies

### Check for Updates

```bash
npm outdated
```

### Update All Dependencies

```bash
npx npm-check-updates -u
npm install
npm run test
```

### Update Specific Package

```bash
cd packages/s3
npm install @aws-sdk/client-s3@latest
```

## Common Issues

### Workspace Dependencies Not Resolving

```bash
# Clean and reinstall
rm -rf node_modules packages/*/node_modules
npm install
```

### TypeScript Errors After Changes

```bash
# Clean build artifacts
npm run clean
npm run build
```

### Tests Failing

```bash
# Update snapshots if needed
npm run test -- -u
```

## Release Checklist

Before publishing a new version:

- [ ] All tests passing
- [ ] Documentation updated
- [ ] CHANGELOG.md reviewed
- [ ] Version numbers incremented
- [ ] Examples tested
- [ ] Migration guide updated (if breaking changes)
- [ ] README badges updated
- [ ] Git tags created

## Package Naming Conventions

### Scope Naming

If using npm scope (@your-company):

**Good:**
- `@your-company/storage-core`
- `@your-name/storage-core`
- `@my-org/storage-core`

**Avoid:**
- Generic names like `@storage/core` (likely taken)
- Single letters like `@s/storage-core`

### Unscoped Naming

If going scopeless, use descriptive prefixes:

**Good:**
- `universal-storage-core`
- `file-storage-core`
- `multi-storage-core`

**Avoid:**
- Generic names like `storage` or `storage-core` (likely taken)
- Too long names like `the-universal-file-storage-abstraction-core`

## npm Registry Tips

### Check Name Availability

```bash
npm view @gune/storage-core
# If 404, name is available
```

### Set Access Level

For scoped packages, default is restricted. Make them public:

```json
{
  "publishConfig": {
    "access": "public"
  }
}
```

### Package Size Limits

Keep packages under 10MB. Check size:

```bash
npm pack --dry-run
```

## Post-Publishing

### 1. Verify Published Packages

```bash
npm view @gune/storage-core
npm view @gune/storage-s3
npm view @gune/storage-local
npm view @gune/storage-cloudinary
npm view @gune/storage-nestjs
```

### 2. Test Installation

```bash
mkdir test-install
cd test-install
npm init -y
npm install @gune/storage-core @gune/storage-s3
```

### 3. Update Badges in README

```markdown
[![npm version](https://badge.fury.io/js/@gune%2Fstorage-core.svg)](https://www.npmjs.com/package/@gune/storage-core)
[![Downloads](https://img.shields.io/npm/dm/@gune/storage-core.svg)](https://www.npmjs.com/package/@gune/storage-core)
```

### 4. Announce Release

- Create GitHub release
- Post on Twitter/social media
- Update documentation site
- Notify users in Discord/Slack

## Support & Contribution

### Setting Up for Contributors

Contributors should:

```bash
git clone https://github.com/BUDDGUN92/gune-storage
cd gune-storage
npm install
npm run build
npm run test
```

### Accepting Pull Requests

```bash
# Review PR
git fetch origin pull/ID/head:pr-ID
git checkout pr-ID

# Test changes
npm install
npm run build
npm run test

# Merge if good
git checkout main
git merge pr-ID
```

## License

Ensure all packages have LICENSE file:

```bash
# Copy MIT license to all packages
for dir in packages/*; do
  cp LICENSE "$dir/"
done
```

## Resources

- [Turbo Documentation](https://turbo.build/repo/docs)
- [Changesets Documentation](https://github.com/changesets/changesets)
- [npm Publishing Guide](https://docs.npmjs.com/packages-and-modules/contributing-packages-to-the-registry)
- [TypeScript Handbook](https://www.typescriptlang.org/docs/handbook/intro.html)
- [Vitest Documentation](https://vitest.dev/)

## Questions?

Open an issue at: https://github.com/BUDDGUN92/gune-storage/issues
