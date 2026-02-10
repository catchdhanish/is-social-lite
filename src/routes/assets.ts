import { Router, type Request, type Response } from 'express';
import { rateLimit } from 'express-rate-limit';
import { s3Service } from '../services/s3.js';

const router = Router();

// Rate limiter: 100 requests per 15 minutes per IP
const uploadUrlLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // Limit each IP to 100 requests per windowMs
  standardHeaders: true, // Return rate limit info in the `RateLimit-*` headers
  legacyHeaders: false, // Disable the `X-RateLimit-*` headers
  message: { error: 'Too many upload URL requests, please try again later' },
});

// Allowed file types
const ALLOWED_FILE_TYPES = ['image/png', 'image/jpeg', 'image/svg+xml'];

/**
 * POST /api/assets/upload-url
 * Request a pre-signed upload URL for direct S3 upload
 */
router.post('/upload-url', uploadUrlLimiter, async (req: Request, res: Response) => {
  try {
    const { filename, fileType } = req.body;

    // Validate required fields
    if (!filename || typeof filename !== 'string') {
      res.status(400).json({
        error: 'Invalid request',
        message: 'filename is required and must be a string',
      });
      return;
    }

    if (!fileType || typeof fileType !== 'string') {
      res.status(400).json({
        error: 'Invalid request',
        message: 'fileType is required and must be a string',
      });
      return;
    }

    // Validate file type
    if (!ALLOWED_FILE_TYPES.includes(fileType)) {
      res.status(400).json({
        error: 'Invalid file type',
        message: `fileType must be one of: ${ALLOWED_FILE_TYPES.join(', ')}`,
      });
      return;
    }

    // Generate pre-signed upload URL
    const result = await s3Service.getUploadUrl(filename, fileType);

    res.status(200).json({
      uploadUrl: result.uploadUrl,
      s3Key: result.s3Key,
    });
  } catch (error) {
    // Handle S3 errors
    console.error('Error generating upload URL:', error);

    if (error instanceof Error) {
      res.status(500).json({
        error: 'Failed to generate upload URL',
        message: error.message,
      });
    } else {
      res.status(500).json({
        error: 'Failed to generate upload URL',
        message: 'Unknown error occurred',
      });
    }
  }
});

/**
 * POST /api/assets
 * Record uploaded asset in database
 */
router.post('/', async (req: Request, res: Response) => {
  try {
    const { s3Key, s3Url, filename, fileType, collectionId, status } = req.body;

    // Validate required fields
    if (!s3Key || typeof s3Key !== 'string') {
      res.status(400).json({
        error: 'Invalid request',
        message: 's3Key is required and must be a string',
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

    if (!filename || typeof filename !== 'string') {
      res.status(400).json({
        error: 'Invalid request',
        message: 'filename is required and must be a string',
      });
      return;
    }

    if (!fileType || typeof fileType !== 'string') {
      res.status(400).json({
        error: 'Invalid request',
        message: 'fileType is required and must be a string',
      });
      return;
    }

    // Validate collectionId if provided (optional field)
    if (collectionId !== undefined && collectionId !== null) {
      if (typeof collectionId !== 'number' || isNaN(collectionId)) {
        res.status(400).json({
          error: 'Invalid request',
          message: 'collectionId must be a valid number if provided',
        });
        return;
      }
    }

    // Validate status if provided (optional field)
    if (status !== undefined && status !== null) {
      const validStatuses = ['pending', 'processing', 'completed', 'error'];
      if (typeof status !== 'string' || !validStatuses.includes(status)) {
        res.status(400).json({
          error: 'Invalid request',
          message: 'status must be one of: pending, processing, completed, error',
        });
        return;
      }
    }

    // Insert asset record into database with transaction
    // user_id=1 for now (auth comes later)
    // file_size=0 as placeholder (not available from client upload)
    const { getStatements, db } = await import('../db.js');
    const statements = getStatements();

    // Begin transaction for asset creation
    db.exec('BEGIN TRANSACTION');

    try {
      let result;

      // Use appropriate prepared statement based on whether status is provided
      if (status !== undefined && status !== null) {
        result = statements.createAssetWithCollectionAndStatus.run(
          1, // user_id (hardcoded for now)
          s3Url, // file_path (full S3 URL for analysis and display)
          fileType, // file_type
          0, // file_size (placeholder)
          filename, // original_filename
          collectionId ?? null, // collection_id (optional, defaults to null)
          status // status (optional, provided by client)
        );
      } else {
        result = statements.createAssetWithCollection.run(
          1, // user_id (hardcoded for now)
          s3Url, // file_path (full S3 URL for analysis and display)
          fileType, // file_type
          0, // file_size (placeholder)
          filename, // original_filename
          collectionId ?? null // collection_id (optional, defaults to null)
        );
      }

      // Commit transaction on success
      db.exec('COMMIT');

      res.status(201).json({
        assetId: result.lastInsertRowid,
      });
    } catch (error) {
      // Rollback transaction on error
      db.exec('ROLLBACK');

      // Handle database errors with detailed logging
      console.error('Database error during asset creation:', {
        operation: 'INSERT',
        table: 'assets',
        s3Key,
        fileType,
        filename,
        collectionId,
        status,
        error: error instanceof Error ? error.message : 'Unknown error',
      });

      if (error instanceof Error) {
        res.status(500).json({
          error: 'Failed to record asset',
          message: 'Database error occurred while saving asset',
        });
      } else {
        res.status(500).json({
          error: 'Failed to record asset',
          message: 'Unknown error occurred',
        });
      }
    }
  } catch (error) {
    // Handle unexpected errors (validation, S3, etc.)
    console.error('Unexpected error in create asset endpoint:', error);

    if (error instanceof Error) {
      res.status(500).json({
        error: 'Failed to record asset',
        message: error.message,
      });
    } else {
      res.status(500).json({
        error: 'Failed to record asset',
        message: 'Unknown error occurred',
      });
    }
  }
});

export default router;
