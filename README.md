# Instagram Story Generator for LottieFiles

Internal tool for LottieFiles teams to generate Instagram Story-ready images from marketplace assets using AI-powered background generation.

## Features

- **Asset Upload**: Drag-and-drop interface for uploading PNG/JPG/SVG assets
- **AI Analysis**: Automatic asset analysis using Claude Vision API
- **Background Generation**: AI-powered Instagram Story backgrounds using Gemini Image API
- **Canvas Editor**: Visual editor with text overlays and brand assets
- **S3 Storage**: Direct-to-S3 uploads with pre-signed URLs
- **Brand Assets**: Pre-configured LottieFiles fonts, colors, and logos

## Tech Stack

- **Frontend**: Vanilla JavaScript (no framework)
- **Backend**: Node.js 20+ with Express and TypeScript
- **Database**: SQLite with better-sqlite3
- **Storage**: Launchpad Shared S3 Bucket
- **AI Services**: OpenRouter (unified API for Claude Vision and other models)

## Prerequisites

- Node.js 20 or higher
- npm 10 or higher
- OpenRouter API key (for AI-powered features)

## Setup Instructions

### 1. Clone and Install Dependencies

```bash
git clone <repository-url>
cd is-social-lite
npm install
```

### 2. Configure Environment Variables

Copy the example environment file and fill in your credentials:

```bash
cp .env.example .env
```

Edit `.env` and add your OpenRouter API key:

```env
NODE_ENV=development
PORT=3000

# OpenRouter API (for Claude Vision asset analysis)
# Get your API key from: https://openrouter.ai/keys
OPENROUTER_API_KEY=your_openrouter_api_key_here

# Launchpad Shared S3 Bucket (automatically provided when deployed)
# For local development, use mock S3 server (see below)
BUCKET_URL=http://localhost:9000/test-bucket
```

#### Local Development with Mock S3

For local development, you can use the included mock S3 server:

```bash
# Start mock S3 server (in a separate terminal)
npm run dev:mock-s3

# Then start the application
npm run dev
```

The mock S3 server runs on `http://localhost:9000` and simulates S3 bucket operations with in-memory storage.

### 3. Initialize Database

```bash
npm run db:init
npm run db:seed
```

### 4. Run Development Server

```bash
npm run dev
```

The application will be available at `http://localhost:3000`

## Available Scripts

- `npm run dev` - Start development server with hot reload
- `npm run build` - Build production bundle (TypeScript → JavaScript)
- `npm start` - Start production server (requires build first)
- `npm run typecheck` - Run TypeScript type checking
- `npm run lint` - Run ESLint
- `npm run lint:fix` - Run ESLint and auto-fix issues
- `npm test` - Run tests with Vitest
- `npm run db:init` - Initialize SQLite database
- `npm run db:seed` - Seed database with brand assets
- `npm run dev:mock-s3` - Start mock S3 server for local development

## Project Structure

```
is-social-lite/
├── src/                    # Backend TypeScript source
│   ├── server.ts          # Express server entry point
│   ├── db.ts              # SQLite database connection
│   ├── services/          # Business logic (AI, S3)
│   ├── middleware/        # Express middleware
│   └── config/            # Configuration and validation
├── public/                # Frontend static files
│   ├── index.html         # Main HTML file
│   ├── js/                # Vanilla JavaScript modules
│   └── styles/            # CSS stylesheets
├── data/                  # SQLite database files
├── dist/                  # Compiled JavaScript (build output)
└── tasks/                 # Project management files
```

## API Documentation

### Health Check
- `GET /health` - Returns server health status

### Assets
- `POST /api/assets/upload-url` - Get pre-signed S3 upload URL
- `POST /api/assets` - Record uploaded asset

### AI Services
- `POST /api/ai/analyze-asset` - Analyze asset with Claude Vision
- `POST /api/ai/generate-background` - Generate Instagram Story background
- `POST /api/ai/regenerate-background` - Regenerate background with new prompt

### Stories
- `POST /api/stories` - Save story metadata

### Brand Assets
- `GET /api/brand/assets` - Get LottieFiles brand assets (logos, fonts, colors)

## Development

### Type Checking

```bash
npm run typecheck
```

### Linting

```bash
npm run lint
npm run lint:fix  # Auto-fix issues
```

### Building for Production

```bash
npm run build
npm start
```

## Quality Gates

Before committing code, ensure all quality checks pass:

```bash
npm run typecheck && npm run lint
```

This runs TypeScript type checking and ESLint validation. All code must pass both checks before deployment.

## Troubleshooting

### Common Issues

#### CORS Errors

If you see CORS errors in the browser console:

1. Verify the server is running on the expected port (default: 3000)
2. Check that `PUBLIC_URL` in `.env` matches your frontend URL
3. The server automatically sets CORS headers for the configured origin

#### Content Security Policy (CSP) Errors

If images or scripts fail to load due to CSP:

1. Check the CSP headers in `src/middleware/security.ts`
2. For local development with mock S3, ensure `http://localhost:9000` is in the CSP `img-src` directive
3. External resources (fonts, AI-generated images) must be whitelisted in CSP

#### Database Errors

**"SQLITE_CONSTRAINT: FOREIGN KEY constraint failed"**

- Run `npm run db:init` to ensure database schema is up to date
- For tests, this error is expected in cache operations and can be ignored

**"Database file not found"**

- Run `npm run db:init` to create the database
- Ensure the `data/` directory exists (created automatically on first run)

#### Mock S3 Server Issues

**"Connection refused on localhost:9000"**

- Ensure mock S3 server is running: `npm run dev:mock-s3`
- Check that port 9000 is not already in use
- Verify `BUCKET_URL=http://localhost:9000/test-bucket` in `.env`

**"Files not persisting between sessions"**

- This is expected behavior - mock S3 uses in-memory storage
- Files are cleared when the mock server restarts
- For persistent storage, use a real S3 bucket

#### OpenRouter API Errors

**"Invalid API key"**

- Get a valid API key from https://openrouter.ai/keys
- Ensure `OPENROUTER_API_KEY` is set in `.env`
- Restart the server after updating `.env`

**"Rate limit exceeded"**

- OpenRouter has rate limits on free tier
- Wait a few minutes before retrying
- Consider upgrading your OpenRouter plan for higher limits

## Deployment

See [DEPLOYMENT.md](./DEPLOYMENT.md) for detailed deployment instructions using Launchpad.

## License

UNLICENSED - Internal tool for LottieFiles use only.
