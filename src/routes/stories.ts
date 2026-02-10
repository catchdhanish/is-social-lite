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

    // Verify assetId exists in database
    const { getStatements } = await import('../db.js');
    const statements = getStatements();

    const asset = statements.getAssetById.get(assetId) as { id: number } | undefined;
    if (!asset) {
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

    res.status(201).json({
      storyId: result.lastInsertRowid,
    });
  } catch (error) {
    // Handle database errors
    console.error('Error saving story:', error);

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

export default router;
