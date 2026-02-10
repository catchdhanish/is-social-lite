import crypto from 'crypto';
import { retryWithExponentialBackoff } from '../utils/retry.js';

/**
 * S3Service - Handles file uploads to Launchpad Shared S3 Bucket
 * Uses IRSA (IAM Roles for Service Accounts) - no AWS credentials needed
 */
export class S3Service {
  private bucketUrl: string;

  constructor() {
    const bucketUrl = process.env['BUCKET_URL'];

    if (!bucketUrl) {
      throw new Error(
        'Missing required environment variable: BUCKET_URL\n' +
        'This should be automatically provided by Launchpad when using shared S3 bucket.'
      );
    }

    this.bucketUrl = bucketUrl.endsWith('/') ? bucketUrl.slice(0, -1) : bucketUrl;
  }

  /**
   * Generate an upload URL for the Launchpad shared S3 bucket
   * @param filename - Original filename
   * @param _fileType - MIME type of the file (not used with Launchpad shared bucket)
   * @returns Object containing uploadUrl, s3Key, and s3Url
   */
  async getUploadUrl(filename: string, _fileType: string): Promise<{
    uploadUrl: string;
    s3Key: string;
    s3Url: string;
  }> {
    try {
      // Generate unique S3 key: uploads/{timestamp}-{random}-{filename}
      const timestamp = Date.now();
      const randomString = crypto.randomBytes(8).toString('hex');
      const s3Key = `uploads/${timestamp}-${randomString}-${filename}`;

      // Construct upload URL (client will upload directly to this URL)
      const uploadUrl = `${this.bucketUrl}/${s3Key}`;

      // Public URL is the same as upload URL for Launchpad shared bucket
      const s3Url = uploadUrl;

      return {
        uploadUrl,
        s3Key,
        s3Url,
      };
    } catch (error) {
      if (error instanceof Error) {
        throw new Error(`Failed to generate upload URL: ${error.message}`);
      }
      throw new Error('Failed to generate upload URL: Unknown error');
    }
  }

  /**
   * Upload a generated background image directly to Launchpad shared S3 bucket
   * @param imageBuffer - Buffer containing the PNG image data
   * @param storyId - Story ID for naming the background
   * @returns Object containing s3Key and s3Url
   */
  async uploadBackground(imageBuffer: Buffer, storyId: string): Promise<{
    s3Key: string;
    s3Url: string;
  }> {
    // Generate S3 key: backgrounds/{storyId}-{timestamp}.png
    const timestamp = Date.now();
    const s3Key = `backgrounds/${storyId}-${timestamp}.png`;

    // Construct upload URL
    const uploadUrl = `${this.bucketUrl}/${s3Key}`;

    try {
      // Wrap S3 upload in retry logic with exponential backoff
      const result = await retryWithExponentialBackoff(
        async () => {
          // Upload to S3 using HTTP PUT
          const response = await fetch(uploadUrl, {
            method: 'PUT',
            headers: {
              'Content-Type': 'image/png',
              'Cache-Control': 'public, max-age=31536000', // 1 year cache
            },
            body: imageBuffer,
          });

          if (!response.ok) {
            const errorText = await response.text();
            // Log detailed error information
            console.error('S3 upload failed:', {
              bucketUrl: this.bucketUrl,
              s3Key,
              status: response.status,
              statusText: response.statusText,
              errorText
            });
            throw new Error(`HTTP ${response.status}: ${errorText}`);
          }

          // Public URL is the same as upload URL
          const s3Url = uploadUrl;

          return {
            s3Key,
            s3Url,
          };
        },
        3, // maxRetries
        1000, // initialDelay (1 second)
        { endpoint: 'S3 uploadBackground' } // context for logging
      );

      return result;
    } catch (error) {
      // Final error after all retries exhausted
      console.error('S3 upload failed after all retries:', {
        bucketUrl: this.bucketUrl,
        s3Key,
        error: error instanceof Error ? error.message : 'Unknown error'
      });

      if (error instanceof Error) {
        throw new Error(`Failed to save image, please try again: ${error.message}`);
      }
      throw new Error('Failed to save image, please try again');
    }
  }
}

// Export singleton instance
export const s3Service = new S3Service();
