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
- **Storage**: AWS S3
- **AI Services**: Claude Vision API (Anthropic), Gemini Image API (Google)

## Prerequisites

- Node.js 20 or higher
- npm 10 or higher
- AWS Account with S3 access
- Anthropic API key (for Claude Vision)
- Google API key (for Gemini)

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

Edit `.env` and add your API keys and AWS credentials:

```env
NODE_ENV=development
PORT=3000

# API Keys
ANTHROPIC_API_KEY=your_anthropic_api_key_here
GOOGLE_API_KEY=your_google_api_key_here

# AWS S3
AWS_REGION=us-east-1
AWS_ACCESS_KEY_ID=your_aws_access_key_id
AWS_SECRET_ACCESS_KEY=your_aws_secret_access_key
S3_BUCKET=your-bucket-name
```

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
- `npm test` - Run tests (not yet implemented)
- `npm run db:init` - Initialize SQLite database
- `npm run db:seed` - Seed database with brand assets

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

## Deployment

See [DEPLOYMENT.md](./DEPLOYMENT.md) for detailed deployment instructions using Launchpad.

## License

UNLICENSED - Internal tool for LottieFiles use only.
