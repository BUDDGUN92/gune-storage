# How to Publish to npm

This guide explains how to publish packages from this monorepo to the npm registry.

## Prerequisites

1. **npm Account**: Create an account at [npmjs.com](https://www.npmjs.com/)

2. **Authentication** - Choose one method:

   **Option A: Access Token (Recommended for CI/CD and rate limits)**
   
   1. Go to [npmjs.com](https://www.npmjs.com/) → Access Tokens
   2. Generate New Token → Choose "Automation" or "Publish"
   3. Copy the token
   4. Create/edit `~/.npmrc` file:
      ```
      //registry.npmjs.org/:_authToken=YOUR_TOKEN_HERE
      ```
   
   **Option B: Login with credentials**
   ```bash
   npm login
   ```

3. **Permissions**: Ensure you have permissions to publish under the `@gune` scope

## Publishing Workflow

### First Time Publishing (Initial Release)

If all packages are already at version `0.1.0` and ready to publish:

```bash
# 1. Build all packages
npm run build

# 2. Publish all packages
npx changeset publish
```

### Subsequent Releases

For releasing new versions after the initial release:

#### Step 1: Create a Changeset

Run the changeset command and follow the prompts:

```bash
npm run changeset
```

You'll be asked:
- **Which packages changed?** - Select the packages you modified
- **What type of change?** - Choose one:
  - `major` - Breaking changes (1.0.0 → 2.0.0)
  - `minor` - New features (1.0.0 → 1.1.0)
  - `patch` - Bug fixes (1.0.0 → 1.0.1)
- **Summary** - Describe what changed

This creates a file in `.changeset/` folder.

#### Step 2: Update Package Versions

Update all package.json files with new versions:

```bash
npm run version-packages
```

This will:
- Update version numbers in package.json files
- Update dependencies between packages
- Generate CHANGELOG.md files
- Delete the changeset files

#### Step 3: Commit Changes

```bash
git add .
git commit -m "chore: version packages"
git push
```

#### Step 4: Build and Publish

```bash
npm run release
```

This command:
1. Builds all packages (excluding examples)
2. Publishes changed packages to npm
3. Creates git tags for the releases

## Verify What Will Be Published

Before publishing, check what files will be included:

```bash
cd packages/core
npm pack --dry-run

cd ../s3
npm pack --dry-run
```

## Publishing Individual Packages

To publish a single package manually:

```bash
cd packages/core
npm publish --access public
```

## Troubleshooting

### "429 Too Many Requests - rate limited otp"

You're being rate limited on 2FA codes. **Use an access token instead:**

1. Create an access token at [npmjs.com/settings/tokens](https://www.npmjs.com/settings/tokens)
2. Choose "Automation" token type (bypasses 2FA)
3. Add to `~/.npmrc`:
   ```
   //registry.npmjs.org/:_authToken=npm_YOUR_TOKEN_HERE
   ```
   or 
   ```
   npm config set //registry.npmjs.org/:_authToken "YOUR_ACCESS_TOKEN"
   ```
4. Retry publishing:
   ```bash
   npm run release
   ```

**Windows users**: The `.npmrc` file is located at `C:\Users\YourUsername\.npmrc`

### "You do not have permission to publish"

Make sure:
1. You're logged in: `npm whoami`
2. You have access to the `@gune` scope
3. The package doesn't already exist with that version

### "package.json already published"

The version already exists. Update the version number in package.json.

### Build Errors

Clean and rebuild:
```bash
npm run clean
npm run build
```

## Package Structure

Each package under `packages/` is published independently:
- `@gune/storage-core` - Core abstractions
- `@gune/storage-s3` - AWS S3 strategy
- `@gune/storage-local` - Local filesystem strategy
- `@gune/storage-cloudinary` - Cloudinary strategy
- `@gune/storage-nestjs` - NestJS integration

## Notes

- The root package is marked as `"private": true` and will NOT be published
- Only the `dist/` folder and `README.md` are included in published packages
- All packages are published under the `@gune` scope as public packages
- Changesets automatically handles versioning and changelog generation
