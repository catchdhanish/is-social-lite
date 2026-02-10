# Instagram Story Generator for LottieFiles Marketplace Assets

## Project Overview

An internal tool for LottieFiles teams to generate Instagram Story-ready images from marketplace assets using AI-powered background generation.

**Purpose:** Enable teams to quickly create professional, branded Instagram Stories by uploading marketplace assets, automatically generating contextual backgrounds via AI, and customizing with text overlays.

**Target Users:** Internal LottieFiles team members (< 50 users)

**Expected Usage:** < 100 story generations per day

---

## Technical Architecture

### Stack Overview

| Layer | Technology | Rationale |
|-------|-----------|-----------|
| **Frontend** | Vanilla JS + HTML/CSS | Ultra-minimal, no framework overhead, full control |
| **Backend** | Node.js + Express | Simple API, mature ecosystem, easy Docker deployment |
| **Database** | SQLite with WAL mode | Lightweight, single-process with concurrent reads |
| **AI Vision** | Claude (Anthropic API) | High-quality image understanding and descriptions |
| **AI Image Gen** | Gemini/Imagen | Background generation from AI-generated prompts |
| **Media Storage** | S3 + CloudFront CDN | Scalable storage with global caching |
| **Authentication** | Cloudflare Zero Trust | No custom auth logic, handled at infrastructure layer |
| **Deployment** | Single monolithic container | Launchpad with GitHub workflow, ARM64 compatible |

### Architecture Diagram

```
┌─────────────────────────────────────────────────────────────┐
│                    Cloudflare Zero Trust                     │
│                  (Authentication Layer)                      │
└────────────────────────────┬────────────────────────────────┘
                             │
                             ▼
┌─────────────────────────────────────────────────────────────┐
│                      Web Application                         │
│  ┌────────────────┐              ┌─────────────────┐        │
│  │   Frontend     │              │   Backend API   │        │
│  │  Vanilla JS    │◄────────────►│  Node + Express │        │
│  │  Canvas API    │              │                 │        │
│  └────────────────┘              └────────┬────────┘        │
│                                           │                  │
│                                           ▼                  │
│                                  ┌────────────────┐         │
│                                  │  SQLite (WAL)  │         │
│                                  │   - Users      │         │
│                                  │   - Assets     │         │
│                                  │   - Stories    │         │
│                                  └────────────────┘         │
└─────────────────────────────────────────────────────────────┘
                             │
                ┌────────────┼────────────┐
                ▼            ▼            ▼
         ┌──────────┐ ┌──────────┐ ┌──────────┐
         │ Claude   │ │ Gemini   │ │ S3 +     │
         │ Vision   │ │ Image    │ │ CDN      │
         │ API      │ │ Gen API  │ │          │
         └──────────┘ └──────────┘ └──────────┘
```

---

## Core Features

### 1. Asset Upload
- **Supported Formats:** PNG, JPG, SVG
- **Upload Method:** Direct S3 upload with pre-signed URLs
- **Validation:** File type, size (< 10MB), and integrity checks
- **Processing:** Client-side image preview before AI analysis

### 2. AI Vision Analysis (Claude)
- **Purpose:** Analyze uploaded asset and generate detailed description
- **Model:** Claude with vision (Anthropic API)
- **Output:** Textual description of asset (composition, colors, style, subject)
- **User Control:** Editable description field for manual refinement
- **Cost:** ~$0.01-0.03 per image

### 3. AI Background Generation (Gemini)
- **Purpose:** Generate contextual Instagram Story backgrounds
- **Model:** Gemini/Imagen (Google AI)
- **Input:** AI-generated asset description + optional user prompt
- **Output:** 1080x1920px background image
- **Customization:**
  - Edit AI vision description
  - Modify background generation prompt
  - Regenerate with new prompts
- **Caching:** Store generated backgrounds in S3 with CDN

### 4. Canvas Composition (Client-Side)
- **Technology:** HTML5 Canvas API
- **Rendering:**
  - Layer AI-generated background (1080x1920px)
  - Overlay uploaded asset (centered, auto-scaled)
  - Add text overlays (title, description, CTA)
  - Apply safe zones (avoid top/bottom 250px)
- **Interactive:** Real-time preview as user edits

### 5. Text Overlay System
- **Fields:**
  - Title (large, prominent)
  - Description (body text)
  - CTA (call-to-action button/text)
- **Customization:**
  - Font selection from brand library
  - Color picker (brand colors + custom)
  - Position and size controls
  - Text alignment options

### 6. Brand Asset Library
- **Pre-loaded Assets:**
  - LottieFiles logos (full, icon, wordmark)
  - Brand fonts (primary, secondary, display)
  - Brand colors (palette with hex codes)
  - Template text styles
- **Storage:** Static assets bundled in container
- **Access:** Dropdown selectors and color pickers in UI

### 7. Export System
- **Format:** PNG with transparency support
- **Dimensions:** 1080x1920px (9:16 aspect ratio)
- **Quality:** Lossless PNG for maximum quality
- **Safe Zones:** Content positioned to avoid IG UI overlays
- **Download:** Browser download API, no server round-trip

---

## User Workflow

### Primary Flow

```
1. UPLOAD ASSET
   ↓
   - User drags/clicks to upload PNG/JPG/SVG
   - Client validates file type and size
   - Direct upload to S3 via pre-signed URL
   - Preview displayed on canvas

2. AI ANALYZES ASSET
   ↓
   - Send image to Claude Vision API
   - Display loading state (3-10 seconds)
   - Show AI-generated description
   - User can edit description if needed

3. GENERATE BACKGROUND
   ↓
   - Use AI description to prompt Gemini
   - Display loading state (5-15 seconds)
   - Render generated background on canvas
   - Cache background in S3 for reuse

4. EDIT TEXT OVERLAY
   ↓
   - Add/edit title, description, CTA
   - Select brand fonts and colors
   - Position text with safe zone guides
   - Real-time canvas preview

5. DOWNLOAD IG STORY
   ↓
   - Render final composition on canvas
   - Export as 1080x1920px PNG
   - Browser download to user's device
   - User uploads to Instagram
```

### Edit/Regenerate Flow

```
USER CLICKS "EDIT IMAGE"
   ↓
   ┌─────────────────────────────┐
   │ 1. Edit AI vision description│
   │    - Modify Claude's analysis │
   │    - Re-run background gen    │
   └─────────────────────────────┘
   ┌─────────────────────────────┐
   │ 2. Change background prompt  │
   │    - Custom Gemini prompt     │
   │    - Regenerate with new style│
   └─────────────────────────────┘
```

---

## Data Model

### Database Schema (SQLite)

```sql
-- Users table (minimal, relying on Cloudflare auth)
CREATE TABLE users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT UNIQUE NOT NULL,
  name TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Uploaded assets
CREATE TABLE assets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  filename TEXT NOT NULL,
  file_type TEXT NOT NULL, -- png, jpg, svg
  s3_key TEXT NOT NULL,
  s3_url TEXT NOT NULL,
  ai_description TEXT, -- Claude's analysis
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id)
);

-- Generated Instagram Stories
CREATE TABLE stories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  asset_id INTEGER NOT NULL,
  user_id INTEGER NOT NULL,
  background_s3_key TEXT NOT NULL,
  background_s3_url TEXT NOT NULL,
  background_prompt TEXT, -- Prompt used for Gemini
  title TEXT,
  description TEXT,
  cta_text TEXT,
  text_config JSON, -- Font, colors, positions
  exported_s3_key TEXT, -- Final PNG export
  exported_s3_url TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (asset_id) REFERENCES assets(id),
  FOREIGN KEY (user_id) REFERENCES users(id)
);

-- Brand assets (fonts, logos, colors)
CREATE TABLE brand_assets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  type TEXT NOT NULL, -- logo, font, color
  name TEXT NOT NULL,
  file_path TEXT, -- For logos/fonts
  value TEXT, -- For colors (hex code)
  metadata JSON, -- Font weights, logo variants, etc.
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Indexes for performance
CREATE INDEX idx_assets_user ON assets(user_id);
CREATE INDEX idx_stories_asset ON stories(asset_id);
CREATE INDEX idx_stories_user ON stories(user_id);
CREATE INDEX idx_brand_type ON brand_assets(type);
```

---

## API Endpoints

### Asset Management

```
POST /api/assets/upload-url
- Get pre-signed S3 URL for asset upload
- Body: { filename, fileType }
- Response: { uploadUrl, s3Key }

POST /api/assets
- Record uploaded asset in database
- Body: { s3Key, s3Url, filename, fileType }
- Response: { assetId }

GET /api/assets
- List user's uploaded assets
- Response: [{ id, filename, s3Url, aiDescription, createdAt }]

GET /api/assets/:id
- Get specific asset details
- Response: { id, filename, s3Url, aiDescription, ... }

DELETE /api/assets/:id
- Delete asset and associated stories
- Response: { success: true }
```

### AI Processing

```
POST /api/ai/analyze-asset
- Analyze asset with Claude Vision
- Body: { assetId, s3Url }
- Response: { description }

POST /api/ai/generate-background
- Generate background with Gemini
- Body: { prompt, assetDescription }
- Response: { backgroundS3Url, backgroundS3Key }

POST /api/ai/regenerate-background
- Regenerate with new prompt
- Body: { storyId, newPrompt }
- Response: { backgroundS3Url, backgroundS3Key }
```

### Story Management

```
POST /api/stories
- Create new Instagram Story
- Body: { assetId, backgroundS3Key, title, description, ctaText, textConfig }
- Response: { storyId }

GET /api/stories
- List user's generated stories
- Response: [{ id, assetId, title, description, exportedS3Url, createdAt }]

GET /api/stories/:id
- Get specific story details
- Response: { id, asset, background, text, ... }

PUT /api/stories/:id
- Update story text/config
- Body: { title, description, ctaText, textConfig }
- Response: { success: true }

POST /api/stories/:id/export
- Generate final PNG export
- Response: { exportedS3Url }

DELETE /api/stories/:id
- Delete story
- Response: { success: true }
```

### Brand Assets

```
GET /api/brand/assets
- Get all brand assets (logos, fonts, colors)
- Response: { logos: [...], fonts: [...], colors: [...] }

GET /api/brand/assets/:type
- Get brand assets by type
- Response: [{ id, name, filePath, value, metadata }]
```

---

## Frontend Implementation

### Technology Choices

- **Vanilla JavaScript:** No framework overhead, direct DOM manipulation
- **HTML5 Canvas:** Client-side image composition and rendering
- **CSS Variables:** Theming and brand color consistency
- **Web APIs:** File API, Canvas API, Fetch API, Download API

### Design System (Soft Minimal Aesthetic)

#### Color Palette

```css
:root {
  /* Primary Colors */
  --color-primary: #E8D5F2; /* Soft lavender */
  --color-secondary: #A8D5BA; /* Mint green */
  --color-accent: #FFB8C6; /* Blush pink */

  /* Neutrals */
  --color-bg: #FAFBFC; /* Off-white */
  --color-surface: #FFFFFF; /* Pure white */
  --color-text-primary: #2D3748; /* Charcoal */
  --color-text-secondary: #718096; /* Slate gray */
  --color-border: #E2E8F0; /* Light gray */

  /* Feedback */
  --color-success: #68D391; /* Soft green */
  --color-error: #FC8181; /* Soft red */
  --color-warning: #F6AD55; /* Soft orange */
  --color-info: #63B3ED; /* Soft blue */

  /* Spacing */
  --space-xs: 0.25rem; /* 4px */
  --space-sm: 0.5rem; /* 8px */
  --space-md: 1rem; /* 16px */
  --space-lg: 1.5rem; /* 24px */
  --space-xl: 2rem; /* 32px */
  --space-2xl: 3rem; /* 48px */
  --space-3xl: 4rem; /* 64px */

  /* Border Radius */
  --radius-sm: 0.375rem; /* 6px */
  --radius-md: 0.5rem; /* 8px */
  --radius-lg: 0.75rem; /* 12px */
  --radius-xl: 1rem; /* 16px */
  --radius-full: 9999px;

  /* Shadows */
  --shadow-sm: 0 1px 2px rgba(0, 0, 0, 0.04);
  --shadow-md: 0 4px 6px rgba(0, 0, 0, 0.05);
  --shadow-lg: 0 10px 15px rgba(0, 0, 0, 0.08);
  --shadow-xl: 0 20px 25px rgba(0, 0, 0, 0.1);
}
```

#### Typography

```css
/* Primary Font: DM Sans (clean, geometric) */
@import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;700&display=swap');

/* Display Font: Clash Display (distinctive headings) */
@import url('https://api.fontshare.com/v2/css?f[]=clash-display@600,700&display=swap');

:root {
  --font-primary: 'DM Sans', system-ui, -apple-system, sans-serif;
  --font-display: 'Clash Display', 'DM Sans', sans-serif;
  --font-mono: 'SF Mono', Consolas, monospace;

  /* Type Scale */
  --text-xs: 0.75rem; /* 12px */
  --text-sm: 0.875rem; /* 14px */
  --text-base: 1rem; /* 16px */
  --text-lg: 1.125rem; /* 18px */
  --text-xl: 1.25rem; /* 20px */
  --text-2xl: 1.5rem; /* 24px */
  --text-3xl: 1.875rem; /* 30px */
  --text-4xl: 2.25rem; /* 36px */
  --text-5xl: 3rem; /* 48px */
}
```

### UI Components

#### Layout Structure

```html
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>IG Story Generator - LottieFiles</title>
  <link rel="stylesheet" href="/styles/main.css">
</head>
<body>
  <!-- Header -->
  <header class="app-header">
    <div class="container">
      <div class="logo">LottieFiles IG Story Generator</div>
      <div class="user-info">
        <span class="user-email"></span>
      </div>
    </div>
  </header>

  <!-- Main App -->
  <main class="app-main">
    <div class="container">

      <!-- Upload Section -->
      <section id="upload-section" class="section">
        <div class="upload-area">
          <input type="file" id="file-input" accept=".png,.jpg,.jpeg,.svg" hidden>
          <div class="upload-prompt">
            <svg class="upload-icon">...</svg>
            <h2>Upload Marketplace Asset</h2>
            <p>Drag & drop or click to upload PNG, JPG, or SVG</p>
          </div>
        </div>
      </section>

      <!-- Canvas Editor Section -->
      <section id="editor-section" class="section hidden">
        <div class="editor-layout">

          <!-- Canvas Preview -->
          <div class="canvas-container">
            <canvas id="story-canvas" width="1080" height="1920"></canvas>
            <div class="safe-zone-guides"></div>
          </div>

          <!-- Controls Sidebar -->
          <aside class="controls-sidebar">

            <!-- AI Description -->
            <div class="control-group">
              <h3>AI Asset Description</h3>
              <textarea id="ai-description" rows="4"></textarea>
              <button id="regenerate-background" class="btn-secondary">
                Regenerate Background
              </button>
            </div>

            <!-- Background Prompt -->
            <div class="control-group">
              <h3>Background Prompt</h3>
              <textarea id="background-prompt" rows="3"
                placeholder="Modify the prompt for background generation..."></textarea>
            </div>

            <!-- Text Overlays -->
            <div class="control-group">
              <h3>Text Overlays</h3>
              <label>Title</label>
              <input type="text" id="text-title" placeholder="Enter title...">

              <label>Description</label>
              <textarea id="text-description" rows="2"></textarea>

              <label>CTA</label>
              <input type="text" id="text-cta" placeholder="e.g., Download Now">
            </div>

            <!-- Brand Assets -->
            <div class="control-group">
              <h3>Brand Assets</h3>
              <label>Font</label>
              <select id="font-select"></select>

              <label>Color</label>
              <div class="color-picker-grid" id="color-picker"></div>

              <label>Logo</label>
              <select id="logo-select"></select>
            </div>

            <!-- Actions -->
            <div class="control-group">
              <button id="export-story" class="btn-primary">
                Download IG Story
              </button>
            </div>

          </aside>
        </div>
      </section>

    </div>
  </main>

  <script src="/js/main.js" type="module"></script>
</body>
</html>
```

#### Key UI States

1. **Upload State:** Empty canvas, prominent upload area
2. **Analyzing State:** Loading spinner, "AI analyzing asset..."
3. **Generating State:** Progress indicator, "Generating background..."
4. **Editing State:** Canvas preview, controls sidebar active
5. **Exporting State:** Loading overlay, "Preparing download..."
6. **Error State:** Error message with retry option

### JavaScript Architecture

```javascript
// main.js
import { UploadManager } from './modules/upload.js';
import { AIService } from './modules/ai.js';
import { CanvasEditor } from './modules/canvas.js';
import { ExportManager } from './modules/export.js';
import { BrandAssets } from './modules/brand.js';

class IGStoryApp {
  constructor() {
    this.upload = new UploadManager();
    this.ai = new AIService();
    this.canvas = new CanvasEditor();
    this.export = new ExportManager();
    this.brand = new BrandAssets();

    this.init();
  }

  async init() {
    await this.brand.loadAssets();
    this.setupEventListeners();
    this.populateControls();
  }

  setupEventListeners() {
    // Upload events
    document.getElementById('file-input').addEventListener('change',
      this.handleFileUpload.bind(this));

    // AI events
    document.getElementById('regenerate-background').addEventListener('click',
      this.handleRegenerateBackground.bind(this));

    // Text events
    ['text-title', 'text-description', 'text-cta'].forEach(id => {
      document.getElementById(id).addEventListener('input',
        this.handleTextChange.bind(this));
    });

    // Export events
    document.getElementById('export-story').addEventListener('click',
      this.handleExport.bind(this));
  }

  async handleFileUpload(event) {
    const file = event.target.files[0];
    if (!file) return;

    try {
      // 1. Upload to S3
      this.showLoading('Uploading asset...');
      const { assetId, s3Url } = await this.upload.uploadToS3(file);

      // 2. AI Analysis
      this.showLoading('AI analyzing asset...');
      const { description } = await this.ai.analyzeAsset(assetId, s3Url);
      document.getElementById('ai-description').value = description;

      // 3. Generate Background
      this.showLoading('Generating background...');
      const { backgroundUrl } = await this.ai.generateBackground(description);

      // 4. Render on Canvas
      await this.canvas.loadAsset(s3Url);
      await this.canvas.loadBackground(backgroundUrl);
      this.canvas.render();

      this.showEditor();
    } catch (error) {
      this.showError('Failed to process asset. Please try again.');
      console.error(error);
    }
  }

  async handleRegenerateBackground() {
    const description = document.getElementById('ai-description').value;
    const prompt = document.getElementById('background-prompt').value;

    try {
      this.showLoading('Regenerating background...');
      const { backgroundUrl } = await this.ai.generateBackground(
        prompt || description
      );

      await this.canvas.loadBackground(backgroundUrl);
      this.canvas.render();
    } catch (error) {
      this.showError('Failed to regenerate background.');
      console.error(error);
    }
  }

  handleTextChange(event) {
    const { id, value } = event.target;
    const textType = id.replace('text-', '');
    this.canvas.updateText(textType, value);
    this.canvas.render();
  }

  async handleExport() {
    try {
      this.showLoading('Preparing download...');
      const blob = await this.export.exportCanvas(
        document.getElementById('story-canvas')
      );
      this.export.downloadBlob(blob, 'instagram-story.png');
    } catch (error) {
      this.showError('Failed to export story.');
      console.error(error);
    }
  }

  showLoading(message) {
    // Show loading overlay
  }

  showEditor() {
    document.getElementById('upload-section').classList.add('hidden');
    document.getElementById('editor-section').classList.remove('hidden');
  }

  showError(message) {
    // Show error toast/modal
  }
}

// Initialize app
new IGStoryApp();
```

---

## Backend Implementation

### Server Setup (Node.js + Express)

```javascript
// server.js
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import Database from 'better-sqlite3';
import Anthropic from '@anthropic-ai/sdk';
import { GoogleGenerativeAI } from '@google/generative-ai';

const app = express();
const db = new Database('./data/app.db');
const s3 = new S3Client({ region: process.env.AWS_REGION });
const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
const genAI = new GoogleGenerativeAI(process.env.GOOGLE_API_KEY);

// Middleware
app.use(helmet());
app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.static('public'));

// Initialize DB
db.exec(`
  CREATE TABLE IF NOT EXISTS assets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    filename TEXT NOT NULL,
    file_type TEXT NOT NULL,
    s3_key TEXT NOT NULL,
    s3_url TEXT NOT NULL,
    ai_description TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
  -- Additional tables...
`);

// Routes
import assetRoutes from './routes/assets.js';
import aiRoutes from './routes/ai.js';
import storyRoutes from './routes/stories.js';
import brandRoutes from './routes/brand.js';

app.use('/api/assets', assetRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/stories', storyRoutes);
app.use('/api/brand', brandRoutes);

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Start server
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
```

### AI Service Integration

```javascript
// services/ai.js
import Anthropic from '@anthropic-ai/sdk';
import { GoogleGenerativeAI } from '@google/generative-ai';
import fetch from 'node-fetch';

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
const genAI = new GoogleGenerativeAI(process.env.GOOGLE_API_KEY });

export class AIService {

  /**
   * Analyze asset using Claude Vision
   */
  async analyzeAsset(imageUrl) {
    try {
      const imageData = await fetch(imageUrl).then(res => res.arrayBuffer());
      const base64Image = Buffer.from(imageData).toString('base64');

      const message = await anthropic.messages.create({
        model: 'claude-3-5-sonnet-20241022',
        max_tokens: 500,
        messages: [{
          role: 'user',
          content: [
            {
              type: 'image',
              source: {
                type: 'base64',
                media_type: 'image/png',
                data: base64Image
              }
            },
            {
              type: 'text',
              text: `Analyze this marketplace asset image. Describe:
1. Subject/content (what is shown)
2. Visual style (illustration, photo, 3D, etc.)
3. Color palette (dominant colors)
4. Mood/emotion (playful, professional, energetic, etc.)
5. Composition (layout, focal points)

Keep the description concise (2-3 sentences) and suitable for generating a complementary Instagram Story background.`
            }
          ]
        }]
      });

      return {
        description: message.content[0].text,
        cost: this.calculateClaudeCost(message.usage)
      };
    } catch (error) {
      console.error('Claude Vision error:', error);
      throw new Error('Failed to analyze asset with AI');
    }
  }

  /**
   * Generate background using Gemini
   */
  async generateBackground(prompt, assetDescription) {
    try {
      const model = genAI.getGenerativeModel({ model: 'gemini-pro-vision' });

      const fullPrompt = `Create an Instagram Story background (1080x1920px) that complements this asset:

Asset Description: ${assetDescription}

${prompt ? `Additional Requirements: ${prompt}` : ''}

The background should:
- Be visually cohesive with the asset
- Leave central space clear for the asset overlay
- Use complementary colors
- Be appropriate for social media (professional, engaging)
- Have subtle textures or gradients, not solid colors`;

      const result = await model.generateContent(fullPrompt);
      const imageUrl = result.response.candidates[0].content.parts[0].url;

      return {
        backgroundUrl: imageUrl,
        prompt: fullPrompt
      };
    } catch (error) {
      console.error('Gemini generation error:', error);
      throw new Error('Failed to generate background with AI');
    }
  }

  calculateClaudeCost(usage) {
    // Claude pricing: ~$3 per million input tokens, ~$15 per million output tokens
    const inputCost = (usage.input_tokens / 1_000_000) * 3;
    const outputCost = (usage.output_tokens / 1_000_000) * 15;
    return inputCost + outputCost;
  }
}
```

### S3 Upload Service

```javascript
// services/s3.js
import { S3Client, PutObjectCommand, GetObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import crypto from 'crypto';

const s3Client = new S3Client({
  region: process.env.AWS_REGION,
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID,
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY
  }
});

export class S3Service {

  /**
   * Generate pre-signed URL for direct upload
   */
  async getUploadUrl(filename, fileType) {
    const key = `uploads/${Date.now()}-${crypto.randomBytes(8).toString('hex')}-${filename}`;

    const command = new PutObjectCommand({
      Bucket: process.env.S3_BUCKET,
      Key: key,
      ContentType: fileType
    });

    const uploadUrl = await getSignedUrl(s3Client, command, { expiresIn: 3600 });

    return {
      uploadUrl,
      s3Key: key,
      s3Url: `https://${process.env.S3_BUCKET}.s3.${process.env.AWS_REGION}.amazonaws.com/${key}`
    };
  }

  /**
   * Upload generated background to S3
   */
  async uploadBackground(imageBuffer, storyId) {
    const key = `backgrounds/${storyId}-${Date.now()}.png`;

    await s3Client.send(new PutObjectCommand({
      Bucket: process.env.S3_BUCKET,
      Key: key,
      Body: imageBuffer,
      ContentType: 'image/png',
      CacheControl: 'public, max-age=31536000'
    }));

    return {
      s3Key: key,
      s3Url: `https://${process.env.CDN_DOMAIN}/${key}`
    };
  }
}
```

---

## Deployment

### Deployment Strategy: Launchpad via GitHub

**Method:** GitHub Deployment Flow (Recommended)

**Infrastructure:**
- Single monolithic container
- Kubernetes with Ingress + SSL
- Auto-cleanup after 7 days (configurable)
- ARM64 compatible build

### Deployment Steps

```bash
# 1. Detect Project
launchpad_detect_project(
  github_url: "https://github.com/lottiefiles/is-social-lite",
  branch: "main"
)

# 2. Build Container
launchpad_build(
  github_url: "https://github.com/lottiefiles/is-social-lite",
  branch: "main",
  custom_start_command: "node server.js"
)

# 3. Configure Environment Variables
env_vars = [
  { key: "NODE_ENV", value: "production" },
  { key: "PORT", value: "3000" },
  { key: "ANTHROPIC_API_KEY", value: "<secret>" },
  { key: "GOOGLE_API_KEY", value: "<secret>" },
  { key: "AWS_REGION", value: "us-east-1" },
  { key: "AWS_ACCESS_KEY_ID", value: "<secret>" },
  { key: "AWS_SECRET_ACCESS_KEY", value: "<secret>" },
  { key: "S3_BUCKET", value: "lottiefiles-ig-stories" },
  { key: "CDN_DOMAIN", value: "cdn.lottiefiles.com" },
  { key: "PUBLIC_URL", usePublicUrl: true }
]

# 4. Deploy to Kubernetes
launchpad_deploy(
  build_id: "<build_id>",
  env_vars: env_vars,
  container_port: 3000,
  auto_cleanup: false, # Keep running for internal use
  health_check_path: "/health"
)
```

### Dockerfile

```dockerfile
# Build stage
FROM node:20-alpine AS builder

WORKDIR /app

# Copy package files
COPY package*.json ./

# Install dependencies
RUN npm ci --only=production

# Copy source code
COPY . .

# Runtime stage
FROM node:20-alpine

WORKDIR /app

# Copy from builder
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app .

# Create data directory for SQLite
RUN mkdir -p /app/data

# Expose port
EXPOSE 3000

# Health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD node -e "require('http').get('http://localhost:3000/health', (r) => {process.exit(r.statusCode === 200 ? 0 : 1)})"

# Start server
CMD ["node", "server.js"]
```

### Environment Variables

| Variable | Type | Example | Description |
|----------|------|---------|-------------|
| `NODE_ENV` | String | `production` | Node environment |
| `PORT` | Number | `3000` | Server port |
| `ANTHROPIC_API_KEY` | Secret | `sk-ant-...` | Claude API key |
| `GOOGLE_API_KEY` | Secret | `AIza...` | Gemini API key |
| `AWS_REGION` | String | `us-east-1` | S3 region |
| `AWS_ACCESS_KEY_ID` | Secret | `AKIA...` | AWS credentials |
| `AWS_SECRET_ACCESS_KEY` | Secret | `...` | AWS credentials |
| `S3_BUCKET` | String | `lottiefiles-ig-stories` | S3 bucket name |
| `CDN_DOMAIN` | String | `cdn.lottiefiles.com` | CloudFront domain |
| `PUBLIC_URL` | Auto | Auto-injected | App public URL |

### Cloudflare Zero Trust Configuration

```yaml
# Cloudflare Access Policy
name: LottieFiles IG Story Generator
domain: ig-stories.internal.lottiefiles.com

# Include rules
include:
  - email_domain: lottiefiles.com

# Session duration
session_duration: 24h

# Application settings
app_launcher_visible: true
enable_binding_cookie: true

# CORS settings
cors_headers:
  allow_all_origins: false
  allowed_origins:
    - https://ig-stories.internal.lottiefiles.com
  allow_credentials: true
```

---

## Error Handling

### Client-Side Errors

```javascript
// ErrorHandler.js
export class ErrorHandler {

  static async handleUploadError(error) {
    if (error.code === 'FILE_TOO_LARGE') {
      return 'File size exceeds 10MB limit. Please use a smaller image.';
    }
    if (error.code === 'INVALID_FILE_TYPE') {
      return 'Invalid file type. Please upload PNG, JPG, or SVG.';
    }
    if (error.code === 'UPLOAD_FAILED') {
      return 'Upload failed. Please check your connection and try again.';
    }
    return 'An unexpected error occurred. Please try again.';
  }

  static async handleAIError(error) {
    if (error.code === 'RATE_LIMIT') {
      return 'AI service rate limit reached. Please wait a moment and try again.';
    }
    if (error.code === 'TIMEOUT') {
      return 'AI processing timed out. Please try with a different image.';
    }
    if (error.code === 'API_ERROR') {
      return 'AI service temporarily unavailable. Please try again later.';
    }
    return 'Failed to process with AI. You can manually enter a description.';
  }

  static async handleCanvasError(error) {
    if (error.code === 'CANVAS_NOT_SUPPORTED') {
      return 'Your browser does not support Canvas API. Please use a modern browser.';
    }
    if (error.code === 'IMAGE_LOAD_FAILED') {
      return 'Failed to load image. Please check the file and try again.';
    }
    return 'Canvas rendering error. Please refresh and try again.';
  }

  static async handleExportError(error) {
    if (error.code === 'EXPORT_FAILED') {
      return 'Failed to export image. Please try again.';
    }
    if (error.code === 'DOWNLOAD_BLOCKED') {
      return 'Download was blocked. Please allow downloads and try again.';
    }
    return 'Export error. Please try again.';
  }
}
```

### Server-Side Errors

```javascript
// middleware/errorHandler.js
export const errorHandler = (err, req, res, next) => {
  console.error('Error:', err);

  // AI API errors
  if (err.name === 'AnthropicError') {
    return res.status(502).json({
      error: 'AI_SERVICE_ERROR',
      message: 'Failed to process with Claude AI',
      details: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }

  if (err.name === 'GoogleGenerativeAIError') {
    return res.status(502).json({
      error: 'AI_SERVICE_ERROR',
      message: 'Failed to generate background with Gemini',
      details: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }

  // S3 errors
  if (err.name === 'S3ServiceException') {
    return res.status(503).json({
      error: 'STORAGE_ERROR',
      message: 'Failed to access storage service',
      details: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }

  // Database errors
  if (err.name === 'SqliteError') {
    return res.status(500).json({
      error: 'DATABASE_ERROR',
      message: 'Database operation failed',
      details: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }

  // Rate limiting
  if (err.name === 'RateLimitError') {
    return res.status(429).json({
      error: 'RATE_LIMIT_EXCEEDED',
      message: 'Too many requests. Please try again later.',
      retryAfter: err.retryAfter
    });
  }

  // Validation errors
  if (err.name === 'ValidationError') {
    return res.status(400).json({
      error: 'VALIDATION_ERROR',
      message: err.message,
      fields: err.fields
    });
  }

  // Default error
  res.status(500).json({
    error: 'INTERNAL_ERROR',
    message: 'An unexpected error occurred',
    details: process.env.NODE_ENV === 'development' ? err.message : undefined
  });
};
```

### Retry Logic

```javascript
// utils/retry.js
export async function retryWithExponentialBackoff(
  fn,
  maxRetries = 3,
  initialDelay = 1000
) {
  let lastError;

  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;

      // Don't retry on client errors
      if (error.statusCode && error.statusCode < 500) {
        throw error;
      }

      if (attempt < maxRetries - 1) {
        const delay = initialDelay * Math.pow(2, attempt);
        console.log(`Retry attempt ${attempt + 1} after ${delay}ms`);
        await new Promise(resolve => setTimeout(resolve, delay));
      }
    }
  }

  throw lastError;
}
```

---

## Performance Optimization

### Client-Side Optimization

```javascript
// Canvas optimization
const canvas = document.getElementById('story-canvas');
const ctx = canvas.getContext('2d', {
  alpha: true,
  desynchronized: true, // Faster rendering
  willReadFrequently: false
});

// Image caching
const imageCache = new Map();

async function loadImage(url) {
  if (imageCache.has(url)) {
    return imageCache.get(url);
  }

  const img = new Image();
  img.crossOrigin = 'anonymous';

  await new Promise((resolve, reject) => {
    img.onload = resolve;
    img.onerror = reject;
    img.src = url;
  });

  imageCache.set(url, img);
  return img;
}

// Debounced text input
function debounce(fn, delay) {
  let timeoutId;
  return (...args) => {
    clearTimeout(timeoutId);
    timeoutId = setTimeout(() => fn(...args), delay);
  };
}

const debouncedTextUpdate = debounce(updateCanvasText, 300);
```

### Server-Side Optimization

```javascript
// Database optimization
db.pragma('journal_mode = WAL'); // Write-Ahead Logging
db.pragma('synchronous = NORMAL');
db.pragma('cache_size = -64000'); // 64MB cache
db.pragma('temp_store = MEMORY');

// Connection pooling
const db = new Database('./data/app.db', {
  readonly: false,
  fileMustExist: false,
  timeout: 5000,
  verbose: process.env.NODE_ENV === 'development' ? console.log : null
});

// Prepared statements
const insertAsset = db.prepare(`
  INSERT INTO assets (user_id, filename, file_type, s3_key, s3_url, ai_description)
  VALUES (?, ?, ?, ?, ?, ?)
`);

const getAssetsByUser = db.prepare(`
  SELECT * FROM assets WHERE user_id = ? ORDER BY created_at DESC
`);

// Response caching
import NodeCache from 'node-cache';
const cache = new NodeCache({ stdTTL: 300 }); // 5 minutes

app.get('/api/brand/assets', (req, res) => {
  const cached = cache.get('brand-assets');
  if (cached) {
    return res.json(cached);
  }

  const assets = db.prepare('SELECT * FROM brand_assets').all();
  cache.set('brand-assets', assets);
  res.json(assets);
});
```

### AI API Optimization

```javascript
// Concurrent AI calls
async function processAssetWithAI(imageUrl) {
  // Run vision analysis and prompt preparation concurrently
  const [description] = await Promise.all([
    aiService.analyzeAsset(imageUrl),
    // Pre-warm other services
    preloadBrandAssets()
  ]);

  // Generate background after analysis
  const background = await aiService.generateBackground(description);

  return { description, background };
}

// Rate limiting
import Bottleneck from 'bottleneck';

const claudeLimiter = new Bottleneck({
  maxConcurrent: 2,
  minTime: 500 // 500ms between requests
});

const geminiLimiter = new Bottleneck({
  maxConcurrent: 5,
  minTime: 200
});

// Wrap AI calls with limiters
const analyzeAsset = claudeLimiter.wrap(aiService.analyzeAsset.bind(aiService));
const generateBackground = geminiLimiter.wrap(aiService.generateBackground.bind(aiService));
```

---

## Security Considerations

### Input Validation

```javascript
// File upload validation
const ALLOWED_MIME_TYPES = ['image/png', 'image/jpeg', 'image/svg+xml'];
const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB

function validateFile(file) {
  if (!ALLOWED_MIME_TYPES.includes(file.type)) {
    throw new ValidationError('Invalid file type. Only PNG, JPG, and SVG are allowed.');
  }

  if (file.size > MAX_FILE_SIZE) {
    throw new ValidationError('File size exceeds 10MB limit.');
  }

  return true;
}

// SQL injection prevention (using prepared statements)
const stmt = db.prepare('SELECT * FROM assets WHERE id = ?');
const asset = stmt.get(assetId); // Safe from SQL injection

// XSS prevention
import createDOMPurify from 'dompurify';
import { JSDOM } from 'jsdom';

const window = new JSDOM('').window;
const DOMPurify = createDOMPurify(window);

function sanitizeInput(input) {
  return DOMPurify.sanitize(input, {
    ALLOWED_TAGS: [],
    ALLOWED_ATTR: []
  });
}
```

### API Security

```javascript
// Rate limiting
import rateLimit from 'express-rate-limit';

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // Limit each IP to 100 requests per window
  message: 'Too many requests from this IP, please try again later.'
});

app.use('/api/', limiter);

// AI endpoint rate limiting (more strict)
const aiLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 5, // 5 AI requests per minute
  message: 'AI rate limit exceeded. Please wait before trying again.'
});

app.use('/api/ai/', aiLimiter);

// CORS configuration
app.use(cors({
  origin: process.env.PUBLIC_URL || 'https://ig-stories.internal.lottiefiles.com',
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));

// Helmet security headers
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'", 'fonts.googleapis.com'],
      fontSrc: ["'self'", 'fonts.gstatic.com'],
      imgSrc: ["'self'", 'data:', 'blob:', 's3.amazonaws.com', 'cdn.lottiefiles.com'],
      scriptSrc: ["'self'"],
      connectSrc: ["'self'", 'api.anthropic.com', 'generativelanguage.googleapis.com']
    }
  }
}));
```

### Secrets Management

```bash
# .env.example (committed to git)
NODE_ENV=production
PORT=3000
ANTHROPIC_API_KEY=your_claude_api_key_here
GOOGLE_API_KEY=your_gemini_api_key_here
AWS_REGION=us-east-1
AWS_ACCESS_KEY_ID=your_aws_access_key
AWS_SECRET_ACCESS_KEY=your_aws_secret_key
S3_BUCKET=lottiefiles-ig-stories
CDN_DOMAIN=cdn.lottiefiles.com

# .gitignore
.env
.env.local
node_modules/
dist/
data/*.db
*.log
```

---

## Testing Strategy

### Unit Tests

```javascript
// tests/ai.test.js
import { describe, it, expect, beforeAll } from 'vitest';
import { AIService } from '../services/ai.js';

describe('AIService', () => {
  let aiService;

  beforeAll(() => {
    aiService = new AIService();
  });

  it('should analyze asset and return description', async () => {
    const mockImageUrl = 'https://example.com/test.png';
    const result = await aiService.analyzeAsset(mockImageUrl);

    expect(result).toHaveProperty('description');
    expect(result.description).toBeTypeOf('string');
    expect(result.description.length).toBeGreaterThan(0);
  });

  it('should generate background from prompt', async () => {
    const prompt = 'Create a soft gradient background';
    const description = 'A colorful illustration of a cat';

    const result = await aiService.generateBackground(prompt, description);

    expect(result).toHaveProperty('backgroundUrl');
    expect(result.backgroundUrl).toMatch(/^https?:\/\/.+/);
  });

  it('should handle API errors gracefully', async () => {
    // Test with invalid URL
    await expect(
      aiService.analyzeAsset('invalid-url')
    ).rejects.toThrow('Failed to analyze asset');
  });
});
```

### Integration Tests

```javascript
// tests/integration/upload.test.js
import { describe, it, expect } from 'vitest';
import request from 'supertest';
import app from '../../server.js';

describe('Asset Upload Flow', () => {
  it('should complete full upload workflow', async () => {
    // 1. Request upload URL
    const urlResponse = await request(app)
      .post('/api/assets/upload-url')
      .send({ filename: 'test.png', fileType: 'image/png' })
      .expect(200);

    expect(urlResponse.body).toHaveProperty('uploadUrl');
    expect(urlResponse.body).toHaveProperty('s3Key');

    // 2. Record asset (simulate S3 upload completed)
    const assetResponse = await request(app)
      .post('/api/assets')
      .send({
        s3Key: urlResponse.body.s3Key,
        s3Url: 'https://example.com/test.png',
        filename: 'test.png',
        fileType: 'image/png'
      })
      .expect(201);

    expect(assetResponse.body).toHaveProperty('assetId');

    // 3. Verify asset is stored
    const getResponse = await request(app)
      .get(`/api/assets/${assetResponse.body.assetId}`)
      .expect(200);

    expect(getResponse.body.filename).toBe('test.png');
  });
});
```

### End-to-End Tests (Manual)

**Test Checklist:**

- [ ] Upload PNG asset successfully
- [ ] Upload JPG asset successfully
- [ ] Upload SVG asset successfully
- [ ] Reject invalid file types
- [ ] Reject files over 10MB
- [ ] AI analysis completes within 10 seconds
- [ ] Background generation completes within 15 seconds
- [ ] Canvas renders asset and background correctly
- [ ] Text overlays display at correct positions
- [ ] Safe zones are respected (no text in top/bottom 250px)
- [ ] Brand fonts load and apply correctly
- [ ] Brand colors apply correctly
- [ ] Export produces valid 1080x1920px PNG
- [ ] Export file size is reasonable (< 5MB)
- [ ] Regenerate background with new prompt works
- [ ] Edit AI description updates correctly
- [ ] Loading states display during async operations
- [ ] Error messages are user-friendly
- [ ] Application works in Chrome, Firefox, Safari
- [ ] Application works on macOS, Windows, Linux
- [ ] Cloudflare Access protects application
- [ ] Environment variables load correctly

---

## Cost Analysis

### AI API Costs

**Claude Vision (Anthropic)**
- Cost per analysis: ~$0.01-0.03
- Expected usage: 100 generations/day
- Monthly cost: $30-90

**Gemini Image Generation (Google)**
- Cost per generation: ~$0.02-0.05
- Expected usage: 100 generations/day (+ ~20 regenerations)
- Monthly cost: $60-150

**Total AI costs:** ~$90-240/month

### Infrastructure Costs

**AWS S3 + CloudFront**
- Storage: ~100 GB/month @ $0.023/GB = $2.30
- Requests: ~10,000/month @ $0.0004/request = $4
- Data transfer (CDN): ~500 GB @ $0.085/GB = $42.50
- Monthly cost: ~$50

**Launchpad Deployment**
- Container hosting: Included in LottieFiles infrastructure
- Monthly cost: $0 (internal)

**Total monthly cost:** ~$140-290

### Cost Optimization

- Cache generated backgrounds aggressively (reduce regenerations)
- Implement CDN with long cache times (reduce S3 requests)
- Monitor AI API usage and set budget alerts
- Consider batch processing for multiple assets

---

## Future Enhancements

### Phase 2 (Post-MVP)

1. **Template Library**
   - Pre-built IG Story templates
   - Template categories (product, event, announcement)
   - Template customization options

2. **Batch Processing**
   - Upload multiple assets at once
   - Generate stories in queue
   - Bulk export functionality

3. **Analytics Dashboard**
   - Usage statistics (generations per day/week/month)
   - Cost tracking (AI API usage)
   - Popular assets and templates

4. **Advanced Text Controls**
   - Custom font uploads
   - Text effects (shadows, outlines, gradients)
   - Animation presets for text

5. **Collaboration Features**
   - Share drafts with team members
   - Comments and feedback system
   - Version history

### Phase 3 (Future Vision)

1. **Multi-Platform Export**
   - Generate for different platforms (TikTok, YouTube Shorts, LinkedIn)
   - Aspect ratio conversion (9:16, 1:1, 16:9)
   - Platform-specific optimizations

2. **Video Support**
   - Lottie animation rendering
   - Video background generation
   - Animated text overlays

3. **AI Improvements**
   - Fine-tuned models for brand consistency
   - Style transfer from reference images
   - Automatic text suggestion based on asset

4. **Marketplace Integration**
   - Direct asset import from LottieFiles marketplace
   - One-click publish to marketplace
   - Asset metadata auto-population

---

## Appendix

### Instagram Story Specifications

**Official Requirements:**
- Resolution: 1080 x 1920 pixels (9:16 aspect ratio)
- File format: MP4, MOV, PNG, JPG, GIF
- File size: Up to 4GB
- Duration (video): Up to 60 seconds
- Safe zones: Avoid top 250px (profile/UI) and bottom 250px (swipe-up)

**Best Practices:**
- Use high-resolution images (minimum 1080px width)
- Keep important content in center 1080x1420px area
- Use contrasting colors for text visibility
- Test on actual device before publishing
- Optimize file size for fast loading

### Brand Assets Reference

**LottieFiles Brand Colors:**
```css
--lottie-primary: #00C1A2; /* Teal */
--lottie-secondary: #FF5C5C; /* Coral */
--lottie-dark: #1A1A1A; /* Almost black */
--lottie-gray: #6C757D; /* Medium gray */
--lottie-light: #F8F9FA; /* Off-white */
```

**LottieFiles Fonts:**
- Primary: DM Sans (400, 500, 700)
- Display: Clash Display (600, 700)
- Monospace: SF Mono / Fira Code

**Logo Variants:**
- Full logo (horizontal)
- Icon only (square)
- Wordmark only
- White version (for dark backgrounds)

### Development Setup

```bash
# Clone repository
git clone https://github.com/lottiefiles/is-social-lite.git
cd is-social-lite

# Install dependencies
npm install

# Set up environment variables
cp .env.example .env
# Edit .env with your API keys

# Initialize database
npm run db:init

# Run development server
npm run dev

# Run tests
npm test

# Build for production
npm run build

# Start production server
npm start
```

### API Rate Limits

**Claude (Anthropic):**
- Tier 1: 50 requests/minute
- Tier 2: 1,000 requests/minute
- Burst: 5,000 tokens/minute

**Gemini (Google):**
- Free tier: 60 requests/minute
- Paid tier: 1,000 requests/minute

**S3 (AWS):**
- No hard limits on requests
- Costs scale with usage

### Troubleshooting Guide

**Issue: AI analysis fails**
- Check API keys are correct
- Verify image URL is accessible
- Check API rate limits
- Try with different image

**Issue: Canvas rendering is slow**
- Reduce image resolution before upload
- Enable hardware acceleration in browser
- Clear image cache
- Use smaller background images

**Issue: Export file size is too large**
- Reduce canvas resolution (while keeping 9:16 ratio)
- Use JPEG instead of PNG for backgrounds
- Compress images before upload

**Issue: Cloudflare Access blocks requests**
- Verify user email domain matches policy
- Check session hasn't expired
- Clear cookies and re-authenticate
- Contact IT for access policy updates

---

## Changelog

### v1.0.0 (Initial Spec)
- Complete specification document
- Architecture design
- Feature requirements
- Deployment strategy
- Cost analysis

---

**Document Version:** 1.0.0
**Last Updated:** 2026-02-06
**Author:** Claude (Sonnet 4.5)
**Status:** Draft for Review
