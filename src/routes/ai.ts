import { Router, type Request, type Response } from 'express';
import { rateLimit } from 'express-rate-limit';
import { createHash } from 'crypto';
import { aiService } from '../services/ai.js';
import { s3Service } from '../services/s3.js';

const router = Router();

/**
 * Generate cache key from asset description and prompt
 * Uses SHA-256 hash for consistent, collision-resistant keys
 * @param assetDescription - Description of the asset
 * @param prompt - User prompt for background generation
 * @returns SHA-256 hash as cache key
 */
function generateCacheKey(assetDescription: string, prompt: string): string {
  const content = `${assetDescription}|${prompt}`;
  return createHash('sha256').update(content).digest('hex');
}

/**
 * Helper function to convert image URL or base64 data URL to Buffer
 * Handles both HTTP URLs and data URLs (data:image/png;base64,...)
 * @param imageUrl - Either an HTTP URL or a base64 data URL
 * @returns Buffer containing the image data
 */
async function imageUrlToBuffer(imageUrl: string): Promise<Buffer> {
  // Check if it's a data URL (base64)
  if (imageUrl.startsWith('data:')) {
    // Parse data URL format: data:image/png;base64,iVBORw0KGgoAAAA...
    const matches = imageUrl.match(/^data:image\/(png|jpeg|jpg|webp);base64,(.+)$/);

    if (!matches || matches.length !== 3 || !matches[1] || !matches[2]) {
      throw new Error('Invalid data URL format. Expected: data:image/{type};base64,{data}');
    }

    const imageType = matches[1];
    const base64Data = matches[2];

    // Validate image type
    const validTypes = ['png', 'jpeg', 'jpg', 'webp'];
    if (!validTypes.includes(imageType)) {
      throw new Error(`Invalid image type: ${imageType}. Supported types: ${validTypes.join(', ')}`);
    }

    // Decode base64 to buffer
    try {
      return Buffer.from(base64Data, 'base64');
    } catch {
      throw new Error('Failed to decode base64 image data');
    }
  }

  // Handle HTTP/HTTPS URLs
  if (imageUrl.startsWith('http://') || imageUrl.startsWith('https://')) {
    const response = await fetch(imageUrl);

    if (!response.ok) {
      throw new Error(`Failed to fetch image: HTTP ${response.status}`);
    }

    const contentType = response.headers.get('content-type');
    if (!contentType || !contentType.startsWith('image/')) {
      throw new Error(`Invalid content type: ${contentType}`);
    }

    const arrayBuffer = await response.arrayBuffer();
    return Buffer.from(arrayBuffer);
  }

  throw new Error('Invalid image URL. Must be either a data URL or HTTP/HTTPS URL');
}

// Rate limiter: 5 requests per minute per IP
const analyzeAssetLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 5, // Limit each IP to 5 requests per windowMs
  standardHeaders: true, // Return rate limit info in the `RateLimit-*` headers
  legacyHeaders: false, // Disable the `X-RateLimit-*` headers
  message: { error: 'Too many AI analysis requests, please try again later' },
});

// Rate limiter for background generation: 5 requests per minute per IP
const generateBackgroundLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 5, // Limit each IP to 5 requests per windowMs
  standardHeaders: true, // Return rate limit info in the `RateLimit-*` headers
  legacyHeaders: false, // Disable the `X-RateLimit-*` headers
  message: { error: 'Too many background generation requests, please try again later' },
});

// Rate limiter for background regeneration: 5 requests per minute per IP
const regenerateBackgroundLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 5, // Limit each IP to 5 requests per windowMs
  standardHeaders: true, // Return rate limit info in the `RateLimit-*` headers
  legacyHeaders: false, // Disable the `X-RateLimit-*` headers
  message: { error: 'Too many background regeneration requests, please try again later' },
});

/**
 * POST /api/ai/analyze-asset
 * Analyze an uploaded asset using AI and update its description
 */
router.post('/analyze-asset', analyzeAssetLimiter, async (req: Request, res: Response) => {
  try {
    const { assetId, s3Url } = req.body;

    // Validate required fields
    if (!assetId) {
      res.status(400).json({
        error: 'Invalid request',
        message: 'assetId is required',
      });
      return;
    }

    // Validate assetId is a number
    const assetIdNum = typeof assetId === 'number' ? assetId : parseInt(assetId, 10);
    if (isNaN(assetIdNum) || assetIdNum <= 0) {
      res.status(400).json({
        error: 'Invalid request',
        message: 'assetId must be a valid positive number',
      });
      return;
    }

    if (!s3Url || typeof s3Url !== 'string') {
      res.status(400).json({
        error: 'Invalid request',
        message: 's3Url is required and must be a string',
      });
      return;
    }

    // Validate s3Url is a valid URL
    try {
      new URL(s3Url);
    } catch {
      res.status(400).json({
        error: 'Invalid request',
        message: 's3Url must be a valid URL',
      });
      return;
    }

    // Check if asset exists in database
    const { getStatements } = await import('../db.js');
    const statements = getStatements();

    const asset = statements.getAssetById.get(assetIdNum);
    if (!asset) {
      res.status(400).json({
        error: 'Asset not found',
        message: `No asset found with id: ${assetIdNum}`,
      });
      return;
    }

    // Analyze the asset using AI
    let description: string;
    try {
      const result = await aiService.analyzeAsset(s3Url);
      description = result.description;

      // Log cost for monitoring purposes
      console.log(`AI analysis cost: $${result.cost.toFixed(6)} for asset ${assetIdNum}`);
    } catch (error) {
      // Handle Claude API errors separately with 502 status
      console.error('Claude API error:', error);

      if (error instanceof Error) {
        res.status(502).json({
          error: 'AI service error',
          message: error.message,
        });
      } else {
        res.status(502).json({
          error: 'AI service error',
          message: 'Failed to analyze asset with AI',
        });
      }
      return;
    }

    // Update asset with AI description
    try {
      statements.updateAssetDescription.run(description, assetIdNum);
    } catch (error) {
      console.error('Database error updating asset description:', error);

      if (error instanceof Error) {
        res.status(500).json({
          error: 'Database error',
          message: error.message,
        });
      } else {
        res.status(500).json({
          error: 'Database error',
          message: 'Failed to update asset with AI description',
        });
      }
      return;
    }

    // Return success response
    res.status(200).json({
      description,
    });
  } catch (error) {
    // Handle unexpected errors
    console.error('Unexpected error in analyze-asset endpoint:', error);

    if (error instanceof Error) {
      res.status(500).json({
        error: 'Internal server error',
        message: error.message,
      });
    } else {
      res.status(500).json({
        error: 'Internal server error',
        message: 'An unexpected error occurred',
      });
    }
  }
});

/**
 * POST /api/ai/generate-background
 * Generate a background image for an Instagram Story
 */
router.post('/generate-background', generateBackgroundLimiter, async (req: Request, res: Response) => {
  try {
    const { prompt, assetDescription } = req.body;

    // Validate required fields
    if (!assetDescription || typeof assetDescription !== 'string') {
      res.status(400).json({
        error: 'Invalid request',
        message: 'assetDescription is required and must be a non-empty string',
      });
      return;
    }

    // Validate assetDescription is not empty
    if (assetDescription.trim().length === 0) {
      res.status(400).json({
        error: 'Invalid request',
        message: 'assetDescription cannot be empty',
      });
      return;
    }

    // Validate prompt if provided
    if (prompt !== undefined && typeof prompt !== 'string') {
      res.status(400).json({
        error: 'Invalid request',
        message: 'prompt must be a string if provided',
      });
      return;
    }

    // Generate cache key from assetDescription and prompt
    const cacheKey = generateCacheKey(assetDescription, prompt || '');

    // Check cache first
    const { getStatements } = await import('../db.js');
    const statements = getStatements();

    const cachedResult = statements.getCachedBackground.get(cacheKey) as { background_s3_url: string } | undefined;

    if (cachedResult && cachedResult.background_s3_url) {
      console.log('Cache hit: returning cached background');
      res.status(200).json({
        backgroundS3Url: cachedResult.background_s3_url,
        backgroundS3Key: cachedResult.background_s3_url.split('/').pop() || '',
        generatedPrompt: cacheKey,
        cached: true,
      });
      return;
    }

    console.log('Cache miss: generating new background');

    // Generate background using AI service
    let backgroundUrl: string;
    let generatedPrompt: string;
    try {
      const result = await aiService.generateBackground(prompt || '', assetDescription);
      backgroundUrl = result.backgroundUrl;
      generatedPrompt = result.generatedPrompt;

      // Log cost for monitoring purposes
      console.log(`Background generation cost: $${result.cost.toFixed(6)}`);
    } catch (error) {
      // Handle Gemini API errors with 502 status
      console.error('Gemini API error:', error);

      if (error instanceof Error) {
        res.status(502).json({
          error: 'AI service error',
          message: error.message,
        });
      } else {
        res.status(502).json({
          error: 'AI service error',
          message: 'Failed to generate background with AI',
        });
      }
      return;
    }

    // Convert generated image (base64 data URL or HTTP URL) to buffer
    let imageBuffer: Buffer;
    try {
      imageBuffer = await imageUrlToBuffer(backgroundUrl);
    } catch (error) {
      console.error('Error converting generated image to buffer:', error);

      if (error instanceof Error) {
        res.status(502).json({
          error: 'Image processing error',
          message: error.message,
        });
      } else {
        res.status(502).json({
          error: 'Image processing error',
          message: 'Failed to process generated background image',
        });
      }
      return;
    }

    // Validate image buffer is not empty
    if (imageBuffer.length === 0) {
      res.status(502).json({
        error: 'Image processing error',
        message: 'Generated image is empty',
      });
      return;
    }

    // Upload to S3
    // Generate a unique story ID for the background (using timestamp as placeholder)
    const storyId = `story-${Date.now()}`;
    let s3Key: string;
    let s3Url: string;
    try {
      const uploadResult = await s3Service.uploadBackground(imageBuffer, storyId);
      s3Key = uploadResult.s3Key;
      s3Url = uploadResult.s3Url;
    } catch (error) {
      console.error('S3 upload error:', error);

      if (error instanceof Error) {
        res.status(500).json({
          error: 'Storage error',
          message: error.message,
          retryable: true, // Signal to frontend that this can be retried
        });
      } else {
        res.status(500).json({
          error: 'Storage error',
          message: 'Failed to save image, please try again',
          retryable: true,
        });
      }
      return;
    }

    // Store in cache using dedicated background_cache table (no FK constraints)
    // This allows caching without needing valid asset_id/user_id references
    try {
      statements.cacheBackground.run(
        cacheKey, // prompt_hash (unique cache key)
        s3Url, // background_s3_url (the cached value)
        'gemini-2.5-flash-image' // ai_provider
      );
      console.log('Background cached successfully for prompt hash:', cacheKey);
    } catch (error) {
      // Non-fatal: cache insertion failed, but we have the generated image
      console.error('Failed to cache background:', error);
    }

    // Return success response
    res.status(200).json({
      backgroundS3Url: s3Url,
      backgroundS3Key: s3Key,
      generatedPrompt: generatedPrompt,
      cached: false,
    });
  } catch (error) {
    // Handle unexpected errors
    console.error('Unexpected error in generate-background endpoint:', error);

    if (error instanceof Error) {
      res.status(500).json({
        error: 'Internal server error',
        message: error.message,
      });
    } else {
      res.status(500).json({
        error: 'Internal server error',
        message: 'An unexpected error occurred',
      });
    }
  }
});

/**
 * POST /api/ai/regenerate-background
 * Regenerate a background image with a new prompt
 */
router.post('/regenerate-background', regenerateBackgroundLimiter, async (req: Request, res: Response) => {
  try {
    const { storyId, newPrompt, assetDescription } = req.body;

    // Validate required fields
    if (!assetDescription || typeof assetDescription !== 'string') {
      res.status(400).json({
        error: 'Invalid request',
        message: 'assetDescription is required and must be a non-empty string',
      });
      return;
    }

    // Validate assetDescription is not empty
    if (assetDescription.trim().length === 0) {
      res.status(400).json({
        error: 'Invalid request',
        message: 'assetDescription cannot be empty',
      });
      return;
    }

    // Validate newPrompt is a string if provided
    if (newPrompt !== undefined && typeof newPrompt !== 'string') {
      res.status(400).json({
        error: 'Invalid request',
        message: 'newPrompt must be a string if provided',
      });
      return;
    }

    // Validate storyId if provided
    let storyIdNum: number | undefined;
    if (storyId !== undefined) {
      storyIdNum = typeof storyId === 'number' ? storyId : parseInt(storyId, 10);
      if (isNaN(storyIdNum) || storyIdNum <= 0) {
        res.status(400).json({
          error: 'Invalid request',
          message: 'storyId must be a valid positive number if provided',
        });
        return;
      }

      // Check if story exists in database
      const { getStatements } = await import('../db.js');
      const statements = getStatements();

      const story = statements.getStoryById.get(storyIdNum) as { id: number } | undefined;
      if (!story) {
        res.status(400).json({
          error: 'Story not found',
          message: `No story found with id: ${storyIdNum}`,
        });
        return;
      }
    }

    // Generate cache key from assetDescription and newPrompt
    const cacheKey = generateCacheKey(assetDescription, newPrompt || '');

    // Check cache first
    const { getStatements } = await import('../db.js');
    const statements = getStatements();

    const cachedResult = statements.getCachedBackground.get(cacheKey) as { background_s3_url: string } | undefined;

    if (cachedResult && cachedResult.background_s3_url) {
      console.log('Cache hit: returning cached background');
      res.status(200).json({
        backgroundS3Url: cachedResult.background_s3_url,
        backgroundS3Key: cachedResult.background_s3_url.split('/').pop() || '',
        cached: true,
      });
      return;
    }

    console.log('Cache miss: generating new background');

    // Generate background using AI service with the new prompt
    let backgroundUrl: string;
    let generatedPrompt: string;
    try {
      const result = await aiService.generateBackground(newPrompt || '', assetDescription);
      backgroundUrl = result.backgroundUrl;
      generatedPrompt = result.generatedPrompt;

      // Log cost for monitoring purposes
      console.log(`Background regeneration cost: $${result.cost.toFixed(6)}`);
    } catch (error) {
      // Handle Gemini API errors with 502 status
      console.error('Gemini API error:', error);

      if (error instanceof Error) {
        res.status(502).json({
          error: 'AI service error',
          message: error.message,
        });
      } else {
        res.status(502).json({
          error: 'AI service error',
          message: 'Failed to regenerate background with AI',
        });
      }
      return;
    }

    // Convert generated image (base64 data URL or HTTP URL) to buffer
    let imageBuffer: Buffer;
    try {
      imageBuffer = await imageUrlToBuffer(backgroundUrl);
    } catch (error) {
      console.error('Error converting generated image to buffer:', error);

      if (error instanceof Error) {
        res.status(502).json({
          error: 'Image processing error',
          message: error.message,
        });
      } else {
        res.status(502).json({
          error: 'Image processing error',
          message: 'Failed to process generated background image',
        });
      }
      return;
    }

    // Validate image buffer is not empty
    if (imageBuffer.length === 0) {
      res.status(502).json({
        error: 'Image processing error',
        message: 'Generated image is empty',
      });
      return;
    }

    // Upload to S3
    // Generate a unique story ID for the background (using timestamp as placeholder)
    const uploadStoryId = storyIdNum ? `story-${storyIdNum}` : `story-${Date.now()}`;
    let s3Key: string;
    let s3Url: string;
    try {
      const uploadResult = await s3Service.uploadBackground(imageBuffer, uploadStoryId);
      s3Key = uploadResult.s3Key;
      s3Url = uploadResult.s3Url;
    } catch (error) {
      console.error('S3 upload error:', error);

      if (error instanceof Error) {
        res.status(500).json({
          error: 'Storage error',
          message: error.message,
          retryable: true, // Signal to frontend that this can be retried
        });
      } else {
        res.status(500).json({
          error: 'Storage error',
          message: 'Failed to save image, please try again',
          retryable: true,
        });
      }
      return;
    }

    // Store in cache and update story prompt if needed (using transaction if story exists)
    const { db } = await import('../db.js');

    if (storyIdNum !== undefined) {
      // Use transaction when updating story record
      db.exec('BEGIN TRANSACTION');

      try {
        // Cache the background using dedicated background_cache table (no FK constraints)
        statements.cacheBackground.run(
          cacheKey, // prompt_hash (unique cache key)
          s3Url, // background_s3_url (the cached value)
          'gemini-2.5-flash-image' // ai_provider
        );

        // Update story background_prompt
        statements.updateStoryBackgroundPrompt.run(generatedPrompt, storyIdNum);

        db.exec('COMMIT');
        console.log('Background cached and story updated successfully');
      } catch (error) {
        db.exec('ROLLBACK');
        console.error('Database error during cache/story update:', {
          operation: 'INSERT/UPDATE',
          table: 'background_cache/stories',
          storyId: storyIdNum,
          cacheKey,
          error: error instanceof Error ? error.message : 'Unknown error',
        });
        // Non-fatal error: continue and return the new background
      }
    } else {
      // Just cache without transaction (single operation, non-critical)
      try {
        statements.cacheBackground.run(
          cacheKey, // prompt_hash (unique cache key)
          s3Url, // background_s3_url (the cached value)
          'gemini-2.5-flash-image' // ai_provider
        );
        console.log('Background cached successfully for prompt hash:', cacheKey);
      } catch (error) {
        // Non-fatal: cache insertion failed, but we have the generated image
        console.error('Failed to cache background:', error);
      }
    }

    // Return success response
    res.status(200).json({
      backgroundS3Url: s3Url,
      backgroundS3Key: s3Key,
      cached: false,
    });
  } catch (error) {
    // Handle unexpected errors
    console.error('Unexpected error in regenerate-background endpoint:', error);

    if (error instanceof Error) {
      res.status(500).json({
        error: 'Internal server error',
        message: error.message,
      });
    } else {
      res.status(500).json({
        error: 'Internal server error',
        message: 'An unexpected error occurred',
      });
    }
  }
});

export default router;
