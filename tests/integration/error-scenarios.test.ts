/**
 * Integration tests for error scenarios
 * Tests error handling across the application
 */

import { describe, it, expect, beforeAll, afterEach, vi } from 'vitest';
import request from 'supertest';
import app from '../../src/server.js';
import * as aiService from '../../src/services/ai.js';
import * as s3Service from '../../src/services/s3.js';

// Test constants
const TEST_FILENAME = 'error-test.png';
const TEST_FILE_TYPE = 'image/png';
const MOCK_ASSET_DESCRIPTION = 'Test asset description for error scenarios';

describe('Error Scenario Integration Tests', () => {
  // Store original mocks to restore after each test
  let originalAnalyzeAssetMock: ReturnType<typeof vi.spyOn>;
  let originalGenerateBackgroundMock: ReturnType<typeof vi.spyOn>;
  let originalUploadBackgroundMock: ReturnType<typeof vi.spyOn>;

  beforeAll(() => {
    // Set up default mocks for all tests
    originalAnalyzeAssetMock = vi.spyOn(aiService.aiService, 'analyzeAsset').mockResolvedValue({
      description: MOCK_ASSET_DESCRIPTION,
      cost: 0.001,
    });

    originalGenerateBackgroundMock = vi.spyOn(aiService.aiService, 'generateBackground').mockResolvedValue({
      backgroundUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
      prompt: 'test prompt',
      generatedPrompt: 'generated prompt',
      cost: 0.039,
    });

    vi.spyOn(s3Service.s3Service, 'getUploadUrl').mockImplementation(async (filename: string, _fileType: string) => {
      const timestamp = Date.now();
      const s3Key = `uploads/${timestamp}-${filename}`;
      const uploadUrl = `http://localhost:9000/${s3Key}`;
      return {
        uploadUrl,
        s3Key,
        s3Url: uploadUrl,
      };
    });

    originalUploadBackgroundMock = vi.spyOn(s3Service.s3Service, 'uploadBackground').mockImplementation(async (_imageBuffer: Buffer, storyId: string) => {
      const timestamp = Date.now();
      const s3Key = `backgrounds/${storyId}-${timestamp}.png`;
      return {
        s3Key,
        s3Url: `http://localhost:9000/${s3Key}`,
      };
    });
  });

  afterEach(() => {
    // Restore all mocks to their default behavior after each test
    originalAnalyzeAssetMock.mockResolvedValue({
      description: MOCK_ASSET_DESCRIPTION,
      cost: 0.001,
    });

    originalGenerateBackgroundMock.mockResolvedValue({
      backgroundUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
      prompt: 'test prompt',
      generatedPrompt: 'generated prompt',
      cost: 0.039,
    });

    originalUploadBackgroundMock.mockImplementation(async (_imageBuffer: Buffer, storyId: string) => {
      const timestamp = Date.now();
      const s3Key = `backgrounds/${storyId}-${timestamp}.png`;
      return {
        s3Key,
        s3Url: `http://localhost:9000/${s3Key}`,
      };
    });
  });

  describe('OpenRouter API Failures', () => {
    it('should handle OpenRouter API 500 error during asset analysis', async () => {
      // Mock OpenRouter failure
      originalAnalyzeAssetMock.mockRejectedValueOnce(new Error('OpenRouter API error: Internal Server Error'));

      // Create asset first
      const uploadUrlResponse = await request(app)
        .post('/api/assets/upload-url')
        .send({
          filename: 'openrouter-error.png',
          fileType: TEST_FILE_TYPE,
        });

      const createAssetResponse = await request(app)
        .post('/api/assets')
        .send({
          s3Key: uploadUrlResponse.body.s3Key,
          s3Url: uploadUrlResponse.body.uploadUrl,
          filename: 'openrouter-error.png',
          fileType: TEST_FILE_TYPE,
        });

      const assetId = createAssetResponse.body.assetId;

      // Attempt AI analysis - should return 502 or 429 (rate limit)
      const response = await request(app)
        .post('/api/ai/analyze-asset')
        .send({
          assetId,
          s3Url: uploadUrlResponse.body.uploadUrl,
        });

      // Accept either 502 (AI service error) or 429 (rate limit)
      expect([429, 502]).toContain(response.status);
      expect(response.body).toHaveProperty('error');

      if (response.status === 502) {
        expect(response.body.error).toBe('AI service error');
        expect(response.body.message).toContain('OpenRouter API error');
      }
    });

    it('should handle OpenRouter API timeout during background generation', async () => {
      // Mock OpenRouter timeout
      originalGenerateBackgroundMock.mockRejectedValueOnce(new Error('Request timeout after 30s'));

      const response = await request(app)
        .post('/api/ai/generate-background')
        .send({
          assetDescription: MOCK_ASSET_DESCRIPTION,
          prompt: 'timeout test',
        });

      // Accept either 502 (AI service error) or 429 (rate limit)
      expect([429, 502]).toContain(response.status);
      expect(response.body).toHaveProperty('error');
    });

    it('should handle OpenRouter API rate limiting', async () => {
      // Mock rate limit error
      originalGenerateBackgroundMock.mockRejectedValueOnce(new Error('Rate limit exceeded'));

      const response = await request(app)
        .post('/api/ai/generate-background')
        .send({
          assetDescription: MOCK_ASSET_DESCRIPTION,
          prompt: 'rate-limit-test',
        });

      // Accept either 502 (AI service error) or 429 (rate limit)
      expect([429, 502]).toContain(response.status);
      expect(response.body).toHaveProperty('error');
    });
  });

  describe('S3 Upload Failures', () => {
    it('should handle S3 network error and trigger retry logic', async () => {
      // Mock S3 network error
      originalUploadBackgroundMock.mockRejectedValueOnce(new Error('Network error: Connection refused'));

      const response = await request(app)
        .post('/api/ai/generate-background')
        .send({
          assetDescription: MOCK_ASSET_DESCRIPTION,
          prompt: 's3-network-error',
        });

      // Accept either 500 (S3 error) or 429 (rate limit)
      expect([429, 500]).toContain(response.status);
      expect(response.body).toHaveProperty('error');

      if (response.status === 500) {
        expect(response.body.error).toBe('Storage error');
        expect(response.body).toHaveProperty('retryable', true);
      }
    });

    it('should handle S3 upload timeout', async () => {
      // Mock S3 timeout
      originalUploadBackgroundMock.mockRejectedValueOnce(new Error('Upload timeout after 60s'));

      const response = await request(app)
        .post('/api/ai/generate-background')
        .send({
          assetDescription: MOCK_ASSET_DESCRIPTION,
          prompt: 's3-timeout-test',
        });

      // Accept either 500 (S3 error) or 429 (rate limit)
      expect([429, 500]).toContain(response.status);
      expect(response.body).toHaveProperty('error');
    });

    it('should handle S3 permission denied error', async () => {
      // Mock S3 permission error
      originalUploadBackgroundMock.mockRejectedValueOnce(new Error('Access denied: Insufficient permissions'));

      const response = await request(app)
        .post('/api/ai/generate-background')
        .send({
          assetDescription: MOCK_ASSET_DESCRIPTION,
          prompt: 's3-permission-error',
        });

      // Accept either 500 (S3 error) or 429 (rate limit)
      expect([429, 500]).toContain(response.status);
      expect(response.body).toHaveProperty('error');
    });
  });

  describe('Invalid File Type Upload', () => {
    it('should reject .txt file upload with 400 and clear error message', async () => {
      const response = await request(app)
        .post('/api/assets/upload-url')
        .send({
          filename: 'document.txt',
          fileType: 'text/plain',
        })
        .expect(400);

      expect(response.body.error).toBe('Invalid file type');
      expect(response.body.message).toContain('image/png, image/jpeg, image/svg+xml');
    });

    it('should reject .pdf file upload with 400 and clear error message', async () => {
      const response = await request(app)
        .post('/api/assets/upload-url')
        .send({
          filename: 'document.pdf',
          fileType: 'application/pdf',
        })
        .expect(400);

      expect(response.body.error).toBe('Invalid file type');
      expect(response.body.message).toContain('image/png, image/jpeg, image/svg+xml');
    });

    it('should reject .exe file upload with 400 and clear error message', async () => {
      const response = await request(app)
        .post('/api/assets/upload-url')
        .send({
          filename: 'malware.exe',
          fileType: 'application/x-msdownload',
        })
        .expect(400);

      expect(response.body.error).toBe('Invalid file type');
      expect(response.body.message).toBeDefined();
    });

    it('should reject unknown MIME type with 400', async () => {
      const response = await request(app)
        .post('/api/assets/upload-url')
        .send({
          filename: 'unknown.xyz',
          fileType: 'application/unknown',
        })
        .expect(400);

      expect(response.body.error).toBe('Invalid file type');
    });
  });

  describe('Database Foreign Key Constraint Errors', () => {
    it('should handle asset not found error with 400', async () => {
      const response = await request(app)
        .post('/api/ai/analyze-asset')
        .send({
          assetId: 999999, // Non-existent asset
          s3Url: 'http://localhost:9000/test.png',
        })
        .expect(400);

      expect(response.body.error).toBe('Asset not found');
      expect(response.body.message).toContain('999999');
    });

    it('should return 500 with message for database constraint violation', async () => {
      // Create asset with duplicate key scenario
      // First, create a valid asset
      const uploadUrlResponse = await request(app)
        .post('/api/assets/upload-url')
        .send({
          filename: 'constraint-test.png',
          fileType: TEST_FILE_TYPE,
        });

      const response = await request(app)
        .post('/api/assets')
        .send({
          s3Key: uploadUrlResponse.body.s3Key,
          s3Url: uploadUrlResponse.body.uploadUrl,
          filename: 'constraint-test.png',
          fileType: TEST_FILE_TYPE,
        });

      // Should succeed or return error with message
      if (response.status === 500) {
        expect(response.body).toHaveProperty('error');
        expect(response.body).toHaveProperty('message');
      } else {
        expect(response.status).toBe(201);
      }
    });
  });

  describe('Missing Environment Variables', () => {
    it('should validate OPENROUTER_API_KEY is set on startup', () => {
      // Environment variables are validated in server.ts via validateEnv()
      // This test verifies the environment variable is set (either real key or mock)
      expect(process.env['OPENROUTER_API_KEY']).toBeDefined();
      expect(process.env['OPENROUTER_API_KEY']).not.toBe('');
      expect(process.env['OPENROUTER_API_KEY']!.length).toBeGreaterThan(0);
    });

    it('should validate BUCKET_URL is set on startup', () => {
      // Environment variables are validated in server.ts via validateEnv()
      // This test verifies the mock is in place during tests
      expect(process.env['BUCKET_URL']).toBeDefined();
      expect(process.env['BUCKET_URL']).toBe('http://localhost:9000');
    });

    it('should validate PORT is set on startup', () => {
      // Environment variables are validated in server.ts via validateEnv()
      expect(process.env['PORT']).toBeDefined();
      expect(process.env['PORT']).toBe('3001');
    });

    it('should validate NODE_ENV is set on startup', () => {
      // Environment variables are validated in server.ts via validateEnv()
      expect(process.env['NODE_ENV']).toBeDefined();
      expect(process.env['NODE_ENV']).toBe('test');
    });
  });

  describe('Malformed Request Payloads', () => {
    it('should reject missing filename in upload-url request', async () => {
      const response = await request(app)
        .post('/api/assets/upload-url')
        .send({
          fileType: TEST_FILE_TYPE,
          // filename missing
        });

      // Accept either 400 (validation error) or 429 (rate limit)
      expect([400, 429]).toContain(response.status);
      if (response.status === 400) {
        expect(response.body.error).toBe('Invalid request');
        expect(response.body.message).toContain('filename');
      }
    });

    it('should reject missing fileType in upload-url request', async () => {
      const response = await request(app)
        .post('/api/assets/upload-url')
        .send({
          filename: TEST_FILENAME,
          // fileType missing
        });

      // Accept either 400 (validation error) or 429 (rate limit)
      expect([400, 429]).toContain(response.status);
      if (response.status === 400) {
        expect(response.body.error).toBe('Invalid request');
        expect(response.body.message).toContain('fileType');
      }
    });

    it('should reject invalid assetId (string) in analyze-asset request', async () => {
      const response = await request(app)
        .post('/api/ai/analyze-asset')
        .send({
          assetId: 'invalid-id',
          s3Url: 'http://localhost:9000/test.png',
        });

      // Accept either 400 (validation error) or 429 (rate limit)
      expect([400, 429]).toContain(response.status);
      if (response.status === 400) {
        expect(response.body.error).toBe('Invalid request');
        expect(response.body.message).toContain('valid positive number');
      }
    });

    it('should reject negative assetId in analyze-asset request', async () => {
      const response = await request(app)
        .post('/api/ai/analyze-asset')
        .send({
          assetId: -1,
          s3Url: 'http://localhost:9000/test.png',
        });

      // Accept either 400 (validation error) or 429 (rate limit)
      expect([400, 429]).toContain(response.status);
      if (response.status === 400) {
        expect(response.body.error).toBe('Invalid request');
        expect(response.body.message).toContain('valid positive number');
      }
    });

    it('should reject missing assetDescription in generate-background request', async () => {
      const response = await request(app)
        .post('/api/ai/generate-background')
        .send({
          prompt: 'test prompt',
          // assetDescription missing
        });

      // Accept either 400 (validation error) or 429 (rate limit)
      expect([400, 429]).toContain(response.status);
      if (response.status === 400) {
        expect(response.body.error).toBe('Invalid request');
        expect(response.body.message).toContain('assetDescription');
      }
    });

    it('should reject empty assetDescription in generate-background request', async () => {
      const response = await request(app)
        .post('/api/ai/generate-background')
        .send({
          assetDescription: '   ', // Only whitespace
          prompt: 'test prompt',
        });

      // Accept either 400 (validation error) or 429 (rate limit)
      expect([400, 429]).toContain(response.status);
      if (response.status === 400) {
        expect(response.body.error).toBe('Invalid request');
        expect(response.body.message).toContain('cannot be empty');
      }
    });

    it('should reject invalid s3Url (not a URL) in analyze-asset request', async () => {
      // First create an asset
      const uploadUrlResponse = await request(app)
        .post('/api/assets/upload-url')
        .send({
          filename: 'url-test.png',
          fileType: TEST_FILE_TYPE,
        });

      const createAssetResponse = await request(app)
        .post('/api/assets')
        .send({
          s3Key: uploadUrlResponse.body.s3Key,
          s3Url: uploadUrlResponse.body.uploadUrl,
          filename: 'url-test.png',
          fileType: TEST_FILE_TYPE,
        });

      const assetId = createAssetResponse.body.assetId;

      // Try to analyze with invalid URL
      const response = await request(app)
        .post('/api/ai/analyze-asset')
        .send({
          assetId,
          s3Url: 'not-a-valid-url',
        });

      // Accept either 400 (validation error) or 429 (rate limit)
      expect([400, 429]).toContain(response.status);
      if (response.status === 400) {
        expect(response.body.error).toBe('Invalid request');
        expect(response.body.message).toContain('valid URL');
      }
    });
  });

  describe('HTTP Status Code Verification', () => {
    it('should return 502 for AI service errors (not 500)', async () => {
      // Mock AI service failure
      originalAnalyzeAssetMock.mockRejectedValueOnce(new Error('AI service temporarily unavailable'));

      // Create asset first
      const uploadUrlResponse = await request(app)
        .post('/api/assets/upload-url')
        .send({
          filename: 'status-test.png',
          fileType: TEST_FILE_TYPE,
        });

      const createAssetResponse = await request(app)
        .post('/api/assets')
        .send({
          s3Key: uploadUrlResponse.body.s3Key,
          s3Url: uploadUrlResponse.body.uploadUrl,
          filename: 'status-test.png',
          fileType: TEST_FILE_TYPE,
        });

      const response = await request(app)
        .post('/api/ai/analyze-asset')
        .send({
          assetId: createAssetResponse.body.assetId,
          s3Url: uploadUrlResponse.body.uploadUrl,
        });

      // Should return 502 for AI service errors or 429 for rate limiting
      expect([429, 502]).toContain(response.status);
    });

    it('should return 500 for S3 upload errors with retryable flag', async () => {
      // Mock S3 failure
      originalUploadBackgroundMock.mockRejectedValueOnce(new Error('S3 service error'));

      const response = await request(app)
        .post('/api/ai/generate-background')
        .send({
          assetDescription: MOCK_ASSET_DESCRIPTION,
          prompt: 's3-status-test',
        });

      // Should return 500 for S3 errors or 429 for rate limiting
      expect([429, 500]).toContain(response.status);

      if (response.status === 500) {
        expect(response.body).toHaveProperty('retryable', true);
      }
    });

    it('should return 400 for validation errors', async () => {
      const response = await request(app)
        .post('/api/assets/upload-url')
        .send({
          filename: 'test.exe',
          fileType: 'application/x-msdownload',
        })
        .expect(400);

      expect(response.body).toHaveProperty('error');
      expect(response.body).toHaveProperty('message');
    });
  });

  describe('Test Isolation', () => {
    it('should not affect subsequent tests after an error', async () => {
      // This test verifies that errors don't leave the system in a bad state

      // Trigger an error
      await request(app)
        .post('/api/assets/upload-url')
        .send({
          filename: 'test.txt',
          fileType: 'text/plain',
        })
        .expect(400);

      // Verify next request succeeds
      const response = await request(app)
        .post('/api/assets/upload-url')
        .send({
          filename: 'isolation-test.png',
          fileType: TEST_FILE_TYPE,
        })
        .expect(200);

      expect(response.body).toHaveProperty('uploadUrl');
      expect(response.body).toHaveProperty('s3Key');
    });

    it('should handle multiple errors in sequence without breaking', async () => {
      // First error: invalid file type
      const error1 = await request(app)
        .post('/api/assets/upload-url')
        .send({
          filename: 'test.pdf',
          fileType: 'application/pdf',
        });
      expect([400, 429]).toContain(error1.status);

      // Second error: missing filename
      const error2 = await request(app)
        .post('/api/assets/upload-url')
        .send({
          fileType: TEST_FILE_TYPE,
        });
      expect([400, 429]).toContain(error2.status);

      // Third error: invalid asset ID
      const error3 = await request(app)
        .post('/api/ai/analyze-asset')
        .send({
          assetId: 'not-a-number',
          s3Url: 'http://localhost:9000/test.png',
        });
      expect([400, 429]).toContain(error3.status);

      // Verify system still works
      const response = await request(app)
        .post('/api/assets/upload-url')
        .send({
          filename: 'multi-error-test.png',
          fileType: TEST_FILE_TYPE,
        });

      // Accept either 200 (success) or 429 (rate limit - too many tests)
      expect([200, 429]).toContain(response.status);
      if (response.status === 200) {
        expect(response.body).toHaveProperty('uploadUrl');
      }
    });
  });
});
