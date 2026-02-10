import { Router, type Request, type Response } from 'express';
import NodeCache from 'node-cache';

const router = Router();

// Initialize cache with 5 minute TTL
const cache = new NodeCache({
  stdTTL: 300, // 5 minutes in seconds
  checkperiod: 60, // Check for expired keys every 60 seconds
});

const CACHE_KEY = 'brand_assets_grouped';

/**
 * GET /api/brand/assets
 * Fetch all brand assets grouped by type
 */
router.get('/assets', async (_req: Request, res: Response) => {
  try {
    // Check cache first
    const cachedData = cache.get<{
      logos: unknown[];
      fonts: unknown[];
      colors: unknown[];
    }>(CACHE_KEY);

    if (cachedData) {
      res.status(200).json(cachedData);
      return;
    }

    // Fetch from database
    const { getStatements } = await import('../db.js');
    const statements = getStatements();

    const allAssets = statements.getAllBrandAssets.all() as Array<{
      id: number;
      type: string;
      name: string;
      value: string;
      metadata: string | null;
      created_at: string;
    }>;

    // Group assets by type
    const grouped: {
      logos: Array<{
        id: number;
        type: string;
        name: string;
        filePath?: string;
        value?: string;
        metadata: Record<string, unknown> | null;
      }>;
      fonts: Array<{
        id: number;
        type: string;
        name: string;
        filePath?: string;
        value?: string;
        metadata: Record<string, unknown> | null;
      }>;
      colors: Array<{
        id: number;
        type: string;
        name: string;
        filePath?: string;
        value?: string;
        metadata: Record<string, unknown> | null;
      }>;
    } = {
      logos: [],
      fonts: [],
      colors: [],
    };

    for (const asset of allAssets) {
      // Parse metadata JSON if present
      let metadata: Record<string, unknown> | null = null;
      if (asset.metadata) {
        try {
          metadata = JSON.parse(asset.metadata) as Record<string, unknown>;
        } catch {
          // Invalid JSON, leave as null
          metadata = null;
        }
      }

      // Transform asset to response format
      const transformedAsset = {
        id: asset.id,
        type: asset.type,
        name: asset.name,
        metadata,
      };

      // Add filePath for logos, value for fonts/colors
      if (asset.type === 'logo') {
        grouped.logos.push({
          ...transformedAsset,
          filePath: asset.value,
        });
      } else if (asset.type === 'font') {
        grouped.fonts.push({
          ...transformedAsset,
          value: asset.value,
        });
      } else if (asset.type === 'color') {
        grouped.colors.push({
          ...transformedAsset,
          value: asset.value,
        });
      }
    }

    // Cache the result
    cache.set(CACHE_KEY, grouped);

    res.status(200).json(grouped);
  } catch (error) {
    // Handle database errors
    console.error('Error fetching brand assets:', error);

    if (error instanceof Error) {
      res.status(500).json({
        error: 'Failed to fetch brand assets',
        message: error.message,
      });
    } else {
      res.status(500).json({
        error: 'Failed to fetch brand assets',
        message: 'Unknown error occurred',
      });
    }
  }
});

export default router;
