// Load environment variables from .env file (must be first)
import 'dotenv/config';

import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import assetsRouter from './routes/assets.js';
import aiRouter from './routes/ai.js';
import brandRouter from './routes/brand.js';
import storiesRouter from './routes/stories.js';
import collectionsRouter from './routes/collections.js';
import healthRouter from './routes/health.js';
import { errorHandler } from './middleware/errorHandler.js';
import { validateEnv, logConfig } from './config/env.js';

// Validate environment variables before any other initialization
const config = validateEnv();
logConfig(config);

// Get __dirname equivalent in ESM
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Initialize Express app
const app = express();

// Use validated config values
const PORT = config.PORT;
const NODE_ENV = config.NODE_ENV;

// Middleware
// Configure Helmet with CSP that allows connections to BUCKET_URL
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      connectSrc: ["'self'", config.BUCKET_URL],
      imgSrc: ["'self'", "data:", config.BUCKET_URL],
      styleSrc: ["'self'", "https:", "'unsafe-inline'"], // Allow Google Fonts
      fontSrc: ["'self'", "https:", "data:"],
    },
  },
}));
app.use(cors()); // Enable CORS for all origins
app.use(express.json({ limit: '10mb' })); // Parse JSON bodies with 10mb limit
app.use(express.urlencoded({ extended: true, limit: '10mb' })); // Parse URL-encoded bodies

// Serve static files from public directory
const publicPath = path.join(__dirname, '../public');
app.use(express.static(publicPath));

// API routes
app.use('/api/assets', assetsRouter);
app.use('/api/ai', aiRouter);
app.use('/api/brand', brandRouter);
app.use('/api/stories', storiesRouter);
app.use('/api/collections', collectionsRouter);

// Health check endpoint
app.use('/health', healthRouter);

// Error handler middleware (must be last)
app.use(errorHandler);

// Start server only if not in test mode
// In test mode, supertest will handle the server
if (NODE_ENV !== 'test') {
  app.listen(PORT, () => {
    console.log(`Server running on port ${PORT} in ${NODE_ENV} mode`);
    console.log(`Health check available at http://localhost:${PORT}/health`);
  });
} else {
  console.log(`Server running on port ${PORT} in ${NODE_ENV} mode`);
  console.log(`Health check available at http://localhost:${PORT}/health`);
}

// Export app for testing
export default app;
