import { Router, type Request, type Response } from 'express';
import { rateLimit } from 'express-rate-limit';
import { aiService } from '../services/ai.js';
import { s3Service } from '../services/s3.js';

const router = Router();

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

    // Generate background using AI service
    let backgroundUrl: string;
    let generatedPrompt: string;
    try {
      const result = await aiService.generateBackground(prompt || '', assetDescription);
      backgroundUrl = result.backgroundUrl;
      generatedPrompt = result.generatedPrompt;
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

    // Fetch the generated image from Gemini result URL
    let imageBuffer: Buffer;
    try {
      const response = await fetch(backgroundUrl);

      if (!response.ok) {
        throw new Error(`Failed to fetch generated image: HTTP ${response.status}`);
      }

      const contentType = response.headers.get('content-type');
      if (!contentType || !contentType.startsWith('image/')) {
        throw new Error(`Invalid content type from generated image URL: ${contentType}`);
      }

      const arrayBuffer = await response.arrayBuffer();
      imageBuffer = Buffer.from(arrayBuffer);
    } catch (error) {
      console.error('Error fetching generated image:', error);

      if (error instanceof Error) {
        res.status(502).json({
          error: 'Image fetch error',
          message: error.message,
        });
      } else {
        res.status(502).json({
          error: 'Image fetch error',
          message: 'Failed to fetch generated background image',
        });
      }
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
        });
      } else {
        res.status(500).json({
          error: 'Storage error',
          message: 'Failed to upload background to storage',
        });
      }
      return;
    }

    // Return success response
    res.status(200).json({
      backgroundS3Url: s3Url,
      backgroundS3Key: s3Key,
      generatedPrompt: generatedPrompt,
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

    // Generate background using AI service with the new prompt
    let backgroundUrl: string;
    let generatedPrompt: string;
    try {
      const result = await aiService.generateBackground(newPrompt || '', assetDescription);
      backgroundUrl = result.backgroundUrl;
      generatedPrompt = result.generatedPrompt;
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

    // Fetch the generated image from Gemini result URL
    let imageBuffer: Buffer;
    try {
      const response = await fetch(backgroundUrl);

      if (!response.ok) {
        throw new Error(`Failed to fetch generated image: HTTP ${response.status}`);
      }

      const contentType = response.headers.get('content-type');
      if (!contentType || !contentType.startsWith('image/')) {
        throw new Error(`Invalid content type from generated image URL: ${contentType}`);
      }

      const arrayBuffer = await response.arrayBuffer();
      imageBuffer = Buffer.from(arrayBuffer);
    } catch (error) {
      console.error('Error fetching generated image:', error);

      if (error instanceof Error) {
        res.status(502).json({
          error: 'Image fetch error',
          message: error.message,
        });
      } else {
        res.status(502).json({
          error: 'Image fetch error',
          message: 'Failed to fetch generated background image',
        });
      }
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
        });
      } else {
        res.status(500).json({
          error: 'Storage error',
          message: 'Failed to upload background to storage',
        });
      }
      return;
    }

    // Update story background_prompt if storyId was provided
    if (storyIdNum !== undefined) {
      try {
        const { getStatements } = await import('../db.js');
        const statements = getStatements();
        statements.updateStoryBackgroundPrompt.run(generatedPrompt, storyIdNum);
      } catch (error) {
        console.error('Database error updating story background_prompt:', error);
        // Non-fatal error: continue and return the new background
      }
    }

    // Return success response
    res.status(200).json({
      backgroundS3Url: s3Url,
      backgroundS3Key: s3Key,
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
