import { Router, type Request, type Response } from 'express';
import { rateLimit } from 'express-rate-limit';
import JSZip from 'jszip';

const router = Router();

// Rate limiter: 100 requests per 15 minutes per IP
const collectionsLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many collection requests, please try again later' },
});

/**
 * GET /api/collections
 * Get collections with pagination and optional search
 * Query params: page (default 1), limit (default 20), search (optional), archived (optional boolean)
 */
router.get('/', collectionsLimiter, async (req: Request, res: Response) => {
  try {
    const { getStatements } = await import('../db.js');
    const statements = getStatements();

    // Parse pagination parameters
    const page = parseInt(req.query['page'] as string) || 1;
    const limit = parseInt(req.query['limit'] as string) || 20;
    const search = (req.query['search'] as string || '').trim();
    const showArchived = req.query['archived'] === 'true';

    // Validate pagination parameters
    if (page < 1 || limit < 1 || limit > 100) {
      res.status(400).json({
        error: 'Invalid request',
        message: 'Page must be >= 1 and limit must be between 1 and 100',
      });
      return;
    }

    const offset = (page - 1) * limit;
    const userId = 1; // user_id=1 for now (auth comes later)

    // Get collections with asset count
    let collections;
    let totalCount;

    // Choose query based on archived status and search
    if (showArchived) {
      if (search) {
        const searchPattern = `%${search}%`;
        collections = statements.getArchivedCollectionsByUserWithSearch.all(userId, searchPattern, limit, offset) as Array<{
          id: number;
          user_id: number;
          name: string;
          created_at: string;
          updated_at: string;
          archived: number;
          custom_date_label: string | null;
          default_title: string | null;
          default_description: string | null;
          default_cta: string | null;
          asset_count: number;
        }>;
        const countResult = statements.getArchivedCollectionsCountWithSearch.get(userId, searchPattern) as { count: number };
        totalCount = countResult.count;
      } else {
        collections = statements.getArchivedCollectionsByUser.all(userId, limit, offset) as Array<{
          id: number;
          user_id: number;
          name: string;
          created_at: string;
          updated_at: string;
          archived: number;
          custom_date_label: string | null;
          default_title: string | null;
          default_description: string | null;
          default_cta: string | null;
          asset_count: number;
        }>;
        const countResult = statements.getArchivedCollectionsCount.get(userId) as { count: number };
        totalCount = countResult.count;
      }
    } else {
      if (search) {
        const searchPattern = `%${search}%`;
        collections = statements.getCollectionsByUserWithSearch.all(userId, searchPattern, limit, offset) as Array<{
          id: number;
          user_id: number;
          name: string;
          created_at: string;
          updated_at: string;
          archived: number;
          custom_date_label: string | null;
          default_title: string | null;
          default_description: string | null;
          default_cta: string | null;
          asset_count: number;
        }>;
        const countResult = statements.getCollectionsCountWithSearch.get(userId, searchPattern) as { count: number };
        totalCount = countResult.count;
      } else {
        collections = statements.getCollectionsByUser.all(userId, limit, offset) as Array<{
          id: number;
          user_id: number;
          name: string;
          created_at: string;
          updated_at: string;
          archived: number;
          custom_date_label: string | null;
          default_title: string | null;
          default_description: string | null;
          default_cta: string | null;
          asset_count: number;
        }>;
        const countResult = statements.getCollectionsCount.get(userId) as { count: number };
        totalCount = countResult.count;
      }
    }

    // For each collection, get the first asset for thumbnail
    const collectionsWithThumbnails = collections.map(collection => {
      const assets = statements.getAssetsByCollection.all(collection.id) as Array<{
        id: number;
        user_id: number;
        file_path: string;
        file_type: string;
        file_size: number;
        original_filename: string;
        ai_description: string | null;
        collection_id: number | null;
        status: string;
        created_at: string;
      }>;
      const firstAsset = assets[0] || null;

      return {
        ...collection,
        thumbnail: firstAsset ? firstAsset.file_path : null,
      };
    });

    const totalPages = Math.ceil(totalCount / limit);
    const hasMore = page < totalPages;

    res.status(200).json({
      collections: collectionsWithThumbnails,
      pagination: {
        page,
        limit,
        totalCount,
        totalPages,
        hasMore,
      },
    });
  } catch (error) {
    console.error('Error fetching collections:', error);

    if (error instanceof Error) {
      res.status(500).json({
        error: 'Failed to fetch collections',
        message: error.message,
      });
    } else {
      res.status(500).json({
        error: 'Failed to fetch collections',
        message: 'Unknown error occurred',
      });
    }
  }
});

/**
 * POST /api/collections
 * Create a new collection with auto-generated timestamp name
 */
router.post('/', collectionsLimiter, async (_req: Request, res: Response) => {
  try {
    const { getStatements } = await import('../db.js');
    const statements = getStatements();

    // Auto-generate collection name with timestamp: 'Upload YYYY-MM-DD HH:MM'
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    const hours = String(now.getHours()).padStart(2, '0');
    const minutes = String(now.getMinutes()).padStart(2, '0');
    const collectionName = `Upload ${year}-${month}-${day} ${hours}:${minutes}`;

    // user_id=1 for now (auth comes later)
    const userId = 1;

    const result = statements.createCollection.run(userId, collectionName);

    res.status(201).json({
      id: result.lastInsertRowid,
      name: collectionName,
      user_id: userId,
      archived: 0,
      custom_date_label: null,
      created_at: now.toISOString(),
      updated_at: now.toISOString(),
    });
  } catch (error) {
    console.error('Error creating collection:', error);

    if (error instanceof Error) {
      res.status(500).json({
        error: 'Failed to create collection',
        message: error.message,
      });
    } else {
      res.status(500).json({
        error: 'Failed to create collection',
        message: 'Unknown error occurred',
      });
    }
  }
});

/**
 * PATCH /api/collections/:id
 * Rename a collection
 */
router.patch('/:id', collectionsLimiter, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { name } = req.body;

    // Validate collection ID
    if (!id || isNaN(Number(id))) {
      res.status(400).json({
        error: 'Invalid request',
        message: 'Collection ID must be a valid number',
      });
      return;
    }

    // Validate name
    if (!name || typeof name !== 'string' || name.trim().length === 0) {
      res.status(400).json({
        error: 'Invalid request',
        message: 'name is required and must be a non-empty string',
      });
      return;
    }

    const { getStatements } = await import('../db.js');
    const statements = getStatements();

    // Check if collection exists
    const collection = statements.getCollectionById.get(Number(id));
    if (!collection) {
      res.status(404).json({
        error: 'Collection not found',
        message: `No collection found with ID ${id}`,
      });
      return;
    }

    // Update collection name
    const result = statements.renameCollection.run(name.trim(), Number(id));

    if (result.changes === 0) {
      res.status(500).json({
        error: 'Failed to update collection',
        message: 'No changes were made to the database',
      });
      return;
    }

    // Fetch updated collection
    const updatedCollection = statements.getCollectionById.get(Number(id));

    res.status(200).json(updatedCollection);
  } catch (error) {
    console.error('Error updating collection:', error);

    if (error instanceof Error) {
      res.status(500).json({
        error: 'Failed to update collection',
        message: error.message,
      });
    } else {
      res.status(500).json({
        error: 'Failed to update collection',
        message: 'Unknown error occurred',
      });
    }
  }
});

/**
 * GET /api/collections/:id/assets
 * Get all assets in a collection
 */
router.get('/:id/assets', collectionsLimiter, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    // Validate collection ID
    if (!id || isNaN(Number(id))) {
      res.status(400).json({
        error: 'Invalid request',
        message: 'Collection ID must be a valid number',
      });
      return;
    }

    const { getStatements } = await import('../db.js');
    const statements = getStatements();

    // Check if collection exists
    const collection = statements.getCollectionById.get(Number(id));
    if (!collection) {
      res.status(404).json({
        error: 'Collection not found',
        message: `No collection found with ID ${id}`,
      });
      return;
    }

    // Fetch assets for collection
    const assets = statements.getAssetsByCollection.all(Number(id)) as Array<{
      id: number;
      user_id: number;
      file_path: string;
      file_type: string;
      file_size: number;
      original_filename: string;
      ai_description: string | null;
      collection_id: number | null;
      status: string;
      created_at: string;
    }>;

    // For each asset, fetch associated story data
    const assetsWithStories = assets.map(asset => {
      const stories = statements.getStoriesByAsset.all(asset.id) as Array<{
        id: number;
        asset_id: number;
        user_id: number;
        image_url: string;
        title: string | null;
        description: string | null;
        cta_text: string | null;
        prompt: string | null;
        ai_provider: string;
        generation_time_ms: number | null;
        text_config: string | null;
        background_prompt: string | null;
        background_s3_url: string | null;
        created_at: string;
      }>;

      // Get the most recent story (first item since ordered by created_at DESC)
      const story = stories[0] || null;

      return {
        ...asset,
        story,
      };
    });

    res.status(200).json({
      collection,
      assets: assetsWithStories,
    });
  } catch (error) {
    console.error('Error fetching collection assets:', error);

    if (error instanceof Error) {
      res.status(500).json({
        error: 'Failed to fetch collection assets',
        message: error.message,
      });
    } else {
      res.status(500).json({
        error: 'Failed to fetch collection assets',
        message: 'Unknown error occurred',
      });
    }
  }
});

/**
 * PATCH /api/collections/:id/archive
 * Toggle collection archived status
 */
router.patch('/:id/archive', collectionsLimiter, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { archived } = req.body;

    // Validate collection ID
    if (!id || isNaN(Number(id))) {
      res.status(400).json({
        error: 'Invalid request',
        message: 'Collection ID must be a valid number',
      });
      return;
    }

    // Validate archived flag
    if (typeof archived !== 'boolean') {
      res.status(400).json({
        error: 'Invalid request',
        message: 'archived must be a boolean value',
      });
      return;
    }

    const { getStatements } = await import('../db.js');
    const statements = getStatements();

    // Check if collection exists
    const collection = statements.getCollectionById.get(Number(id));
    if (!collection) {
      res.status(404).json({
        error: 'Collection not found',
        message: `No collection found with ID ${id}`,
      });
      return;
    }

    // Update archived status (convert boolean to SQLite INTEGER: 0 or 1)
    const archivedValue = archived ? 1 : 0;
    const result = statements.archiveCollection.run(archivedValue, Number(id));

    if (result.changes === 0) {
      res.status(500).json({
        error: 'Failed to update collection',
        message: 'No changes were made to the database',
      });
      return;
    }

    // Fetch updated collection
    const updatedCollection = statements.getCollectionById.get(Number(id));

    res.status(200).json(updatedCollection);
  } catch (error) {
    console.error('Error archiving collection:', error);

    if (error instanceof Error) {
      res.status(500).json({
        error: 'Failed to archive collection',
        message: error.message,
      });
    } else {
      res.status(500).json({
        error: 'Failed to archive collection',
        message: 'Unknown error occurred',
      });
    }
  }
});

/**
 * PATCH /api/collections/:id/default-text
 * Update collection default text settings
 */
router.patch('/:id/default-text', collectionsLimiter, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { defaultTitle, defaultDescription, defaultCta } = req.body;

    // Validate collection ID
    if (!id || isNaN(Number(id))) {
      res.status(400).json({
        error: 'Invalid request',
        message: 'Collection ID must be a valid number',
      });
      return;
    }

    // Validate that at least one field is provided
    if (defaultTitle === undefined && defaultDescription === undefined && defaultCta === undefined) {
      res.status(400).json({
        error: 'Invalid request',
        message: 'At least one default text field must be provided',
      });
      return;
    }

    // Validate field types if provided
    if (defaultTitle !== undefined && defaultTitle !== null && typeof defaultTitle !== 'string') {
      res.status(400).json({
        error: 'Invalid request',
        message: 'defaultTitle must be a string',
      });
      return;
    }

    if (defaultDescription !== undefined && defaultDescription !== null && typeof defaultDescription !== 'string') {
      res.status(400).json({
        error: 'Invalid request',
        message: 'defaultDescription must be a string',
      });
      return;
    }

    if (defaultCta !== undefined && defaultCta !== null && typeof defaultCta !== 'string') {
      res.status(400).json({
        error: 'Invalid request',
        message: 'defaultCta must be a string',
      });
      return;
    }

    const { getStatements } = await import('../db.js');
    const statements = getStatements();

    // Check if collection exists
    const collection = statements.getCollectionById.get(Number(id));
    if (!collection) {
      res.status(404).json({
        error: 'Collection not found',
        message: `No collection found with ID ${id}`,
      });
      return;
    }

    // Update default text (use null for undefined values to clear them)
    const result = statements.updateCollectionDefaultText.run(
      defaultTitle ?? null,
      defaultDescription ?? null,
      defaultCta ?? null,
      Number(id)
    );

    if (result.changes === 0) {
      res.status(500).json({
        error: 'Failed to update collection',
        message: 'No changes were made to the database',
      });
      return;
    }

    // Fetch updated collection
    const updatedCollection = statements.getCollectionById.get(Number(id));

    res.status(200).json(updatedCollection);
  } catch (error) {
    console.error('Error updating collection default text:', error);

    if (error instanceof Error) {
      res.status(500).json({
        error: 'Failed to update collection default text',
        message: error.message,
      });
    } else {
      res.status(500).json({
        error: 'Failed to update collection default text',
        message: 'Unknown error occurred',
      });
    }
  }
});

/**
 * PATCH /api/collections/:id/custom-date-label
 * Update collection custom date label
 */
router.patch('/:id/custom-date-label', collectionsLimiter, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { customDateLabel } = req.body;

    // Validate collection ID
    if (!id || isNaN(Number(id))) {
      res.status(400).json({
        error: 'Invalid request',
        message: 'Collection ID must be a valid number',
      });
      return;
    }

    // Validate customDateLabel if provided
    if (customDateLabel !== undefined && customDateLabel !== null && typeof customDateLabel !== 'string') {
      res.status(400).json({
        error: 'Invalid request',
        message: 'customDateLabel must be a string',
      });
      return;
    }

    // Validate max length (100 characters)
    if (customDateLabel && customDateLabel.length > 100) {
      res.status(400).json({
        error: 'Invalid request',
        message: 'customDateLabel must not exceed 100 characters',
      });
      return;
    }

    const { getStatements } = await import('../db.js');
    const statements = getStatements();

    // Check if collection exists
    const collection = statements.getCollectionById.get(Number(id));
    if (!collection) {
      res.status(404).json({
        error: 'Collection not found',
        message: `No collection found with ID ${id}`,
      });
      return;
    }

    // Update custom date label (use null for empty strings to clear the field)
    const labelValue = customDateLabel && customDateLabel.trim() !== '' ? customDateLabel.trim() : null;
    const result = statements.updateCollectionCustomDateLabel.run(labelValue, Number(id));

    if (result.changes === 0) {
      res.status(500).json({
        error: 'Failed to update collection',
        message: 'No changes were made to the database',
      });
      return;
    }

    // Fetch updated collection
    const updatedCollection = statements.getCollectionById.get(Number(id));

    res.status(200).json(updatedCollection);
  } catch (error) {
    console.error('Error updating collection custom date label:', error);

    if (error instanceof Error) {
      res.status(500).json({
        error: 'Failed to update collection custom date label',
        message: error.message,
      });
    } else {
      res.status(500).json({
        error: 'Failed to update collection custom date label',
        message: 'Unknown error occurred',
      });
    }
  }
});

/**
 * GET /api/collections/:id/download
 * Download all completed stories in a collection as a ZIP file
 */
router.get('/:id/download', collectionsLimiter, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    // Validate collection ID
    if (!id || isNaN(Number(id))) {
      res.status(400).json({
        error: 'Invalid request',
        message: 'Collection ID must be a valid number',
      });
      return;
    }

    const { getStatements } = await import('../db.js');
    const statements = getStatements();

    // Check if collection exists
    const collection = statements.getCollectionById.get(Number(id)) as {
      id: number;
      user_id: number;
      name: string;
      created_at: string;
      updated_at: string;
      archived: number;
      custom_date_label: string | null;
    } | undefined;

    if (!collection) {
      res.status(404).json({
        error: 'Collection not found',
        message: `No collection found with ID ${id}`,
      });
      return;
    }

    // Get all completed stories for assets in this collection
    const stories = statements.getStoriesByCollectionAssets.all(Number(id)) as Array<{
      id: number;
      asset_id: number;
      user_id: number;
      image_url: string;
      title: string | null;
      description: string | null;
      cta_text: string | null;
      prompt: string | null;
      ai_provider: string;
      generation_time_ms: number | null;
      text_config: string | null;
      background_prompt: string | null;
      background_s3_url: string | null;
      created_at: string;
    }>;

    if (stories.length === 0) {
      res.status(404).json({
        error: 'No stories found',
        message: 'No completed stories found in this collection',
      });
      return;
    }

    // Return collection info and story URLs for client-side ZIP generation
    // Format filename as: [collection-name]-YYYY-MM-DD-HHmm.zip
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    const hours = String(now.getHours()).padStart(2, '0');
    const minutes = String(now.getMinutes()).padStart(2, '0');

    // Sanitize collection name for filename
    const sanitizedName = collection.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');

    const zipFilename = `${sanitizedName}-${year}-${month}-${day}-${hours}${minutes}.zip`;

    // Map stories to include asset_id for filename and background URL
    const storyFiles = stories
      .filter(story => story.background_s3_url) // Only include stories with generated backgrounds
      .map(story => ({
        assetId: story.asset_id,
        backgroundUrl: story.background_s3_url,
        filename: `story-${story.asset_id}.png`,
      }));

    if (storyFiles.length === 0) {
      res.status(404).json({
        error: 'No completed stories',
        message: 'No stories with generated backgrounds found in this collection',
      });
      return;
    }

    // Generate ZIP file server-side using JSZip
    const zip = new JSZip();

    // Download each story image and add to ZIP
    let addedCount = 0;
    for (const storyFile of storyFiles) {
      try {
        if (!storyFile.backgroundUrl) {
          console.warn(`Story ${storyFile.assetId} has no background URL`);
          continue;
        }

        // Fetch the image from S3
        const imageResponse = await fetch(storyFile.backgroundUrl);
        if (!imageResponse.ok) {
          console.warn(`Failed to fetch story ${storyFile.assetId}:`, imageResponse.statusText);
          continue;
        }

        // Get image as buffer
        const imageBuffer = await imageResponse.arrayBuffer();

        // Add to ZIP
        zip.file(storyFile.filename, Buffer.from(imageBuffer));
        addedCount++;
      } catch (error) {
        console.error(`Error adding story ${storyFile.assetId} to ZIP:`, error);
        // Continue with other stories
      }
    }

    if (addedCount === 0) {
      res.status(500).json({
        error: 'ZIP generation failed',
        message: 'Failed to add any stories to ZIP file',
      });
      return;
    }

    // Generate ZIP file as buffer
    const zipBuffer = await zip.generateAsync({ type: 'nodebuffer' });

    // Set response headers for file download
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${zipFilename}"`);
    res.setHeader('Content-Length', zipBuffer.length.toString());

    // Send ZIP file
    res.send(zipBuffer);

    // Server-side ZIP generation complete
  } catch (error) {
    console.error('Error preparing collection download:', error);

    if (error instanceof Error) {
      res.status(500).json({
        error: 'Failed to prepare download',
        message: error.message,
      });
    } else {
      res.status(500).json({
        error: 'Failed to prepare download',
        message: 'Unknown error occurred',
      });
    }
  }
});

/**
 * POST /api/collections/:id/apply-defaults
 * Apply default text to all stories in a collection
 */
router.post('/:id/apply-defaults', collectionsLimiter, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    // Validate collection ID
    if (!id || isNaN(Number(id))) {
      res.status(400).json({
        error: 'Invalid request',
        message: 'Collection ID must be a valid number',
      });
      return;
    }

    const { getStatements, db } = await import('../db.js');
    const statements = getStatements();

    // Check if collection exists
    const collection = statements.getCollectionById.get(Number(id)) as {
      id: number;
      user_id: number;
      name: string;
      default_title: string | null;
      default_description: string | null;
      default_cta: string | null;
      created_at: string;
      updated_at: string;
      archived: number;
      custom_date_label: string | null;
    } | undefined;

    if (!collection) {
      res.status(404).json({
        error: 'Collection not found',
        message: `No collection found with ID ${id}`,
      });
      return;
    }

    // Get all stories for assets in this collection
    const stories = statements.getStoriesByCollectionAssets.all(Number(id)) as Array<{
      id: number;
      asset_id: number;
      user_id: number;
      image_url: string;
      title: string | null;
      description: string | null;
      cta_text: string | null;
      prompt: string | null;
      ai_provider: string;
      generation_time_ms: number | null;
      text_config: string | null;
      background_prompt: string | null;
      background_s3_url: string | null;
      created_at: string;
    }>;

    if (stories.length === 0) {
      res.status(200).json({
        message: 'No stories found in collection',
        updatedCount: 0,
      });
      return;
    }

    // Update all stories with default text
    // Use a transaction for atomicity
    const updateMany = db.transaction(() => {
      let updatedCount = 0;
      for (const story of stories) {
        const result = statements.updateStoryText.run(
          collection.default_title ?? story.title,
          collection.default_description ?? story.description,
          collection.default_cta ?? story.cta_text,
          story.id
        );
        if (result.changes > 0) {
          updatedCount++;
        }
      }
      return updatedCount;
    });

    const updatedCount = updateMany();

    res.status(200).json({
      message: `Default text applied to ${updatedCount} ${updatedCount === 1 ? 'story' : 'stories'}`,
      updatedCount,
    });
  } catch (error) {
    console.error('Error applying default text to stories:', error);

    if (error instanceof Error) {
      res.status(500).json({
        error: 'Failed to apply default text',
        message: error.message,
      });
    } else {
      res.status(500).json({
        error: 'Failed to apply default text',
        message: 'Unknown error occurred',
      });
    }
  }
});

export default router;
