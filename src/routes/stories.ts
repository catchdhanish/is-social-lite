import { Router, type Request, type Response } from 'express';

const router = Router();

/**
 * POST /api/stories
 * Save story metadata to database
 */
router.post('/', async (req: Request, res: Response) => {
  try {
    const { assetId, backgroundS3Key, title, description, ctaText, textConfig } = req.body;

    // Validate required fields
    if (!assetId || typeof assetId !== 'number') {
      res.status(400).json({
        error: 'Invalid request',
        message: 'assetId is required and must be a number',
      });
      return;
    }

    if (!backgroundS3Key || typeof backgroundS3Key !== 'string') {
      res.status(400).json({
        error: 'Invalid request',
        message: 'backgroundS3Key is required and must be a string',
      });
      return;
    }

    // Validate optional fields
    if (title !== undefined && typeof title !== 'string') {
      res.status(400).json({
        error: 'Invalid request',
        message: 'title must be a string',
      });
      return;
    }

    if (description !== undefined && typeof description !== 'string') {
      res.status(400).json({
        error: 'Invalid request',
        message: 'description must be a string',
      });
      return;
    }

    if (ctaText !== undefined && typeof ctaText !== 'string') {
      res.status(400).json({
        error: 'Invalid request',
        message: 'ctaText must be a string',
      });
      return;
    }

    // Validate textConfig is valid JSON object if provided
    let textConfigJson: string | null = null;
    if (textConfig !== undefined) {
      if (typeof textConfig !== 'object' || textConfig === null) {
        res.status(400).json({
          error: 'Invalid request',
          message: 'textConfig must be an object',
        });
        return;
      }

      // Stringify textConfig for database storage
      try {
        textConfigJson = JSON.stringify(textConfig);
      } catch {
        res.status(400).json({
          error: 'Invalid request',
          message: 'textConfig must be a valid JSON object',
        });
        return;
      }
    }

    // Verify assetId exists and insert story with transaction
    const { getStatements, db } = await import('../db.js');
    const statements = getStatements();

    // Begin transaction for story creation
    db.exec('BEGIN TRANSACTION');

    try {
      // Verify assetId exists in database
      const asset = statements.getAssetById.get(assetId) as { id: number } | undefined;
      if (!asset) {
        // Rollback and return 400 for invalid asset reference
        db.exec('ROLLBACK');
        res.status(400).json({
          error: 'Invalid request',
          message: `Asset with id ${assetId} does not exist`,
        });
        return;
      }

      // Insert story record into database
      // user_id=1 for now (auth comes later)
      const result = statements.saveStory.run(
        assetId,
        1, // user_id (hardcoded for now)
        backgroundS3Key, // image_url
        title || null,
        description || null,
        ctaText || null,
        textConfigJson
      );

      // Commit transaction on success
      db.exec('COMMIT');

      res.status(201).json({
        storyId: result.lastInsertRowid,
      });
    } catch (error) {
      // Rollback transaction on error
      db.exec('ROLLBACK');

      // Handle database errors with detailed logging
      console.error('Database error during story creation:', {
        operation: 'INSERT',
        table: 'stories',
        assetId,
        backgroundS3Key,
        title,
        description,
        ctaText,
        error: error instanceof Error ? error.message : 'Unknown error',
      });

      if (error instanceof Error) {
        res.status(500).json({
          error: 'Failed to save story',
          message: 'Database error occurred while saving story',
        });
      } else {
        res.status(500).json({
          error: 'Failed to save story',
          message: 'Unknown error occurred',
        });
      }
    }
  } catch (error) {
    // Handle unexpected errors (validation, JSON parsing, etc.)
    console.error('Unexpected error in save story endpoint:', error);

    if (error instanceof Error) {
      res.status(500).json({
        error: 'Failed to save story',
        message: error.message,
      });
    } else {
      res.status(500).json({
        error: 'Failed to save story',
        message: 'Unknown error occurred',
      });
    }
  }
});

/**
 * PATCH /api/stories/:id/text
 * Update text overlays (title, description, CTA) for an existing story
 */
router.patch('/:id/text', async (req: Request, res: Response) => {
  try {
    const idParam = req.params['id'];
    const { title, description, ctaText } = req.body;

    // Validate story ID parameter exists
    if (!idParam || typeof idParam !== 'string') {
      res.status(400).json({
        error: 'Invalid request',
        message: 'Story ID is required',
      });
      return;
    }

    // Validate story ID
    const storyId = parseInt(idParam, 10);
    if (isNaN(storyId) || storyId <= 0) {
      res.status(400).json({
        error: 'Invalid request',
        message: 'Story ID must be a valid positive number',
      });
      return;
    }

    // Validate optional text fields
    if (title !== undefined && title !== null && typeof title !== 'string') {
      res.status(400).json({
        error: 'Invalid request',
        message: 'title must be a string or null',
      });
      return;
    }

    if (description !== undefined && description !== null && typeof description !== 'string') {
      res.status(400).json({
        error: 'Invalid request',
        message: 'description must be a string or null',
      });
      return;
    }

    if (ctaText !== undefined && ctaText !== null && typeof ctaText !== 'string') {
      res.status(400).json({
        error: 'Invalid request',
        message: 'ctaText must be a string or null',
      });
      return;
    }

    // Get database statements
    const { getStatements } = await import('../db.js');
    const statements = getStatements();

    // Check if story exists
    const story = statements.getStoryById.get(storyId) as { id: number } | undefined;
    if (!story) {
      res.status(404).json({
        error: 'Story not found',
        message: `No story found with id: ${storyId}`,
      });
      return;
    }

    // Update text fields
    try {
      statements.updateStoryText.run(
        title !== undefined ? title : null,
        description !== undefined ? description : null,
        ctaText !== undefined ? ctaText : null,
        storyId
      );

      res.status(200).json({
        message: 'Story text updated successfully',
        storyId: storyId,
      });
    } catch (error) {
      console.error('Database error updating story text:', {
        operation: 'UPDATE',
        table: 'stories',
        storyId,
        error: error instanceof Error ? error.message : 'Unknown error',
      });

      if (error instanceof Error) {
        res.status(500).json({
          error: 'Database error',
          message: error.message,
        });
      } else {
        res.status(500).json({
          error: 'Database error',
          message: 'Failed to update story text',
        });
      }
    }
  } catch (error) {
    console.error('Unexpected error in update story text endpoint:', error);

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
 * PATCH /api/stories/:id/background
 * Update background S3 URL for an existing story
 */
router.patch('/:id/background', async (req: Request, res: Response) => {
  try {
    const idParam = req.params['id'];
    const { backgroundS3Url } = req.body;

    // Validate story ID parameter exists
    if (!idParam || typeof idParam !== 'string') {
      res.status(400).json({
        error: 'Invalid request',
        message: 'Story ID is required',
      });
      return;
    }

    // Validate story ID
    const storyId = parseInt(idParam, 10);
    if (isNaN(storyId) || storyId <= 0) {
      res.status(400).json({
        error: 'Invalid request',
        message: 'Story ID must be a valid positive number',
      });
      return;
    }

    // Validate backgroundS3Url
    if (!backgroundS3Url || typeof backgroundS3Url !== 'string') {
      res.status(400).json({
        error: 'Invalid request',
        message: 'backgroundS3Url is required and must be a string',
      });
      return;
    }

    // Validate it's a valid URL
    try {
      new URL(backgroundS3Url);
    } catch {
      res.status(400).json({
        error: 'Invalid request',
        message: 'backgroundS3Url must be a valid URL',
      });
      return;
    }

    // Get database statements
    const { getStatements } = await import('../db.js');
    const statements = getStatements();

    // Check if story exists
    const story = statements.getStoryById.get(storyId) as { id: number } | undefined;
    if (!story) {
      res.status(404).json({
        error: 'Story not found',
        message: `No story found with id: ${storyId}`,
      });
      return;
    }

    // Update background S3 URL
    try {
      statements.updateStoryBackgroundUrl.run(backgroundS3Url, storyId);

      res.status(200).json({
        message: 'Story background updated successfully',
        storyId: storyId,
      });
    } catch (error) {
      console.error('Database error updating story background:', {
        operation: 'UPDATE',
        table: 'stories',
        storyId,
        backgroundS3Url,
        error: error instanceof Error ? error.message : 'Unknown error',
      });

      if (error instanceof Error) {
        res.status(500).json({
          error: 'Database error',
          message: error.message,
        });
      } else {
        res.status(500).json({
          error: 'Database error',
          message: 'Failed to update story background',
        });
      }
    }
  } catch (error) {
    console.error('Unexpected error in update story background endpoint:', error);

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
