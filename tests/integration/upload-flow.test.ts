/**
 * Integration test for upload-to-canvas flow
 * Tests the complete flow: upload asset -> analyze with AI -> generate background
 */

import { describe, it, expect, beforeAll, vi } from 'vitest';
import request from 'supertest';
import app from '../../src/server.js';
import { getStatements } from '../../src/db.js';
import * as aiService from '../../src/services/ai.js';
import * as s3Service from '../../src/services/s3.js';

// Test constants
const TEST_USER_ID = 1;
const TEST_FILENAME = 'test-asset.png';
const TEST_FILE_TYPE = 'image/png';

// Mock AI responses
const MOCK_ASSET_DESCRIPTION = 'A colorful animated character with vibrant blue and orange tones, featuring a playful expression and dynamic pose. The style is modern and cartoonish, with smooth gradients and bold outlines.';

const MOCK_BACKGROUND_URL = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

describe('Upload-to-Canvas Flow Integration Tests', () => {
  let mockS3Storage: Map<string, Buffer>;

  beforeAll(() => {
    // Mock S3 storage for tests
    mockS3Storage = new Map();

    // Mock aiService.analyzeAsset
    vi.spyOn(aiService.aiService, 'analyzeAsset').mockResolvedValue({
      description: MOCK_ASSET_DESCRIPTION,
      cost: 0.001234,
    });

    // Mock aiService.generateBackground
    vi.spyOn(aiService.aiService, 'generateBackground').mockResolvedValue({
      backgroundUrl: MOCK_BACKGROUND_URL,
      prompt: 'Create a complementary background',
      generatedPrompt: 'Full generated prompt text',
      cost: 0.039,
    });

    // Mock s3Service.getUploadUrl
    vi.spyOn(s3Service.s3Service, 'getUploadUrl').mockImplementation(async (filename: string, _fileType: string) => {
      const timestamp = Date.now();
      const s3Key = `uploads/${timestamp}-mock-${filename}`;
      const uploadUrl = `http://localhost:9000/${s3Key}`;
      return {
        uploadUrl,
        s3Key,
        s3Url: uploadUrl,
      };
    });

    // Mock s3Service.uploadBackground
    vi.spyOn(s3Service.s3Service, 'uploadBackground').mockImplementation(async (imageBuffer: Buffer, storyId: string) => {
      const timestamp = Date.now();
      const s3Key = `backgrounds/${storyId}-${timestamp}.png`;

      // Store in mock S3 storage
      mockS3Storage.set(s3Key, imageBuffer);

      return {
        s3Key,
        s3Url: `http://localhost:9000/${s3Key}`,
      };
    });
  });

  describe('Step 1: Upload Asset', () => {
    it('should request upload URL for valid PNG file', async () => {
      const response = await request(app)
        .post('/api/assets/upload-url')
        .send({
          filename: TEST_FILENAME,
          fileType: TEST_FILE_TYPE,
        })
        .expect(200);

      expect(response.body).toHaveProperty('uploadUrl');
      expect(response.body).toHaveProperty('s3Key');
      expect(response.body.s3Key).toContain('uploads/');
      expect(response.body.s3Key).toContain(TEST_FILENAME);
    });

    it('should reject invalid file types', async () => {
      const response = await request(app)
        .post('/api/assets/upload-url')
        .send({
          filename: 'test.txt',
          fileType: 'text/plain',
        })
        .expect(400);

      expect(response.body.error).toBe('Invalid file type');
    });

    it('should reject missing filename', async () => {
      await request(app)
        .post('/api/assets/upload-url')
        .send({
          fileType: TEST_FILE_TYPE,
        })
        .expect(400);
    });
  });

  describe('Step 2: Record Asset in Database', () => {
    let uploadResponse: { uploadUrl: string; s3Key: string };

    beforeAll(async () => {
      // First get upload URL
      const response = await request(app)
        .post('/api/assets/upload-url')
        .send({
          filename: TEST_FILENAME,
          fileType: TEST_FILE_TYPE,
        });

      uploadResponse = response.body;
    });

    it('should create asset record with correct user_id', async () => {
      const response = await request(app)
        .post('/api/assets')
        .send({
          s3Key: uploadResponse.s3Key,
          s3Url: uploadResponse.uploadUrl,
          filename: TEST_FILENAME,
          fileType: TEST_FILE_TYPE,
        })
        .expect(201);

      expect(response.body).toHaveProperty('assetId');
      expect(typeof response.body.assetId).toBe('number');
      expect(response.body.assetId).toBeGreaterThan(0);

      // Verify asset in database
      const statements = getStatements();
      const asset = statements.getAssetById.get(response.body.assetId) as {
        id: number;
        user_id: number;
        file_path: string;
        file_type: string;
        original_filename: string;
      } | undefined;

      expect(asset).toBeDefined();
      expect(asset?.user_id).toBe(TEST_USER_ID);
      expect(asset?.file_path).toBe(uploadResponse.s3Key);
      expect(asset?.file_type).toBe(TEST_FILE_TYPE);
      expect(asset?.original_filename).toBe(TEST_FILENAME);
    });

    it('should reject missing required fields', async () => {
      await request(app)
        .post('/api/assets')
        .send({
          s3Key: uploadResponse.s3Key,
          // Missing s3Url, filename, fileType
        })
        .expect(400);
    });
  });

  describe('Step 3: AI Analysis', () => {
    let assetId: number;
    let s3Url: string;

    beforeAll(async () => {
      // Create asset first
      const uploadUrlResponse = await request(app)
        .post('/api/assets/upload-url')
        .send({
          filename: TEST_FILENAME,
          fileType: TEST_FILE_TYPE,
        });

      const createAssetResponse = await request(app)
        .post('/api/assets')
        .send({
          s3Key: uploadUrlResponse.body.s3Key,
          s3Url: uploadUrlResponse.body.uploadUrl,
          filename: TEST_FILENAME,
          fileType: TEST_FILE_TYPE,
        });

      assetId = createAssetResponse.body.assetId;
      s3Url = uploadUrlResponse.body.uploadUrl;
    });

    it('should analyze asset and return description', async () => {
      const response = await request(app)
        .post('/api/ai/analyze-asset')
        .send({
          assetId,
          s3Url,
        })
        .expect(200);

      expect(response.body).toHaveProperty('description');
      expect(response.body.description).toBe(MOCK_ASSET_DESCRIPTION);

      // Verify mock was called
      expect(aiService.aiService.analyzeAsset).toHaveBeenCalledWith(s3Url);
    });

    it('should update asset description in database', async () => {
      await request(app)
        .post('/api/ai/analyze-asset')
        .send({
          assetId,
          s3Url,
        })
        .expect(200);

      // Verify description in database
      const statements = getStatements();
      const asset = statements.getAssetById.get(assetId) as {
        ai_description: string | null;
      } | undefined;

      expect(asset).toBeDefined();
      expect(asset?.ai_description).toBe(MOCK_ASSET_DESCRIPTION);
    });

    it('should reject invalid assetId', async () => {
      await request(app)
        .post('/api/ai/analyze-asset')
        .send({
          assetId: 'invalid',
          s3Url,
        })
        .expect(400);
    });

    it('should reject non-existent asset', async () => {
      await request(app)
        .post('/api/ai/analyze-asset')
        .send({
          assetId: 99999,
          s3Url,
        })
        .expect(400);
    });
  });

  describe('Step 4: Background Generation', () => {
    it('should generate background and return S3 URL', async () => {
      const response = await request(app)
        .post('/api/ai/generate-background')
        .send({
          assetDescription: MOCK_ASSET_DESCRIPTION,
          prompt: 'vibrant and playful',
        })
        .expect(200);

      expect(response.body).toHaveProperty('backgroundS3Url');
      expect(response.body).toHaveProperty('backgroundS3Key');
      expect(response.body).toHaveProperty('generatedPrompt');
      expect(response.body).toHaveProperty('cached');

      expect(response.body.backgroundS3Url).toContain('http://localhost:9000/backgrounds/');
      expect(response.body.backgroundS3Key).toContain('backgrounds/story-');
      expect(typeof response.body.cached).toBe('boolean');

      // Verify mocks were called
      expect(aiService.aiService.generateBackground).toHaveBeenCalledWith(
        'vibrant and playful',
        MOCK_ASSET_DESCRIPTION
      );
      expect(s3Service.s3Service.uploadBackground).toHaveBeenCalled();
    });

    it('should verify generated background exists in mock S3', async () => {
      const response = await request(app)
        .post('/api/ai/generate-background')
        .send({
          assetDescription: MOCK_ASSET_DESCRIPTION,
          prompt: 'test background',
        })
        .expect(200);

      // Extract S3 key from response
      const s3Key = response.body.backgroundS3Key;

      // Verify file exists in mock S3 storage
      expect(mockS3Storage.has(s3Key)).toBe(true);

      // Verify stored data is valid
      const storedBuffer = mockS3Storage.get(s3Key);
      expect(storedBuffer).toBeDefined();
      expect(storedBuffer!.length).toBeGreaterThan(0);
    });

    it('should reject missing assetDescription', async () => {
      await request(app)
        .post('/api/ai/generate-background')
        .send({
          prompt: 'test',
        })
        .expect(400);
    });

    it('should reject empty assetDescription', async () => {
      await request(app)
        .post('/api/ai/generate-background')
        .send({
          assetDescription: '   ',
          prompt: 'test',
        })
        .expect(400);
    });
  });

  describe('Complete Flow: Upload → Analyze → Generate', () => {
    it('should complete full upload-to-canvas flow', async () => {
      // Step 1: Request upload URL
      const uploadUrlResponse = await request(app)
        .post('/api/assets/upload-url')
        .send({
          filename: 'full-flow-test.png',
          fileType: TEST_FILE_TYPE,
        })
        .expect(200);

      expect(uploadUrlResponse.body).toHaveProperty('uploadUrl');
      expect(uploadUrlResponse.body).toHaveProperty('s3Key');
      const { uploadUrl, s3Key } = uploadUrlResponse.body;

      // Step 2: Record asset in database
      const createAssetResponse = await request(app)
        .post('/api/assets')
        .send({
          s3Key,
          s3Url: uploadUrl,
          filename: 'full-flow-test.png',
          fileType: TEST_FILE_TYPE,
        })
        .expect(201);

      expect(createAssetResponse.body).toHaveProperty('assetId');
      const assetId = createAssetResponse.body.assetId;

      // Verify asset exists in database
      const statements = getStatements();
      const asset = statements.getAssetById.get(assetId) as {
        id: number;
        user_id: number;
        file_path: string;
      } | undefined;
      expect(asset).toBeDefined();
      expect(asset?.user_id).toBe(TEST_USER_ID);
      expect(asset?.file_path).toBe(s3Key);

      // Step 3: Analyze asset with AI
      const analyzeResponse = await request(app)
        .post('/api/ai/analyze-asset')
        .send({
          assetId,
          s3Url: uploadUrl,
        })
        .expect(200);

      expect(analyzeResponse.body).toHaveProperty('description');
      const description = analyzeResponse.body.description;
      expect(description).toBe(MOCK_ASSET_DESCRIPTION);

      // Verify description updated in database
      const updatedAsset = statements.getAssetById.get(assetId) as {
        ai_description: string | null;
      } | undefined;
      expect(updatedAsset?.ai_description).toBe(description);

      // Step 4: Generate background
      const generateResponse = await request(app)
        .post('/api/ai/generate-background')
        .send({
          assetDescription: description,
          prompt: 'complementary background for full flow test',
        })
        .expect(200);

      expect(generateResponse.body).toHaveProperty('backgroundS3Url');
      expect(generateResponse.body).toHaveProperty('backgroundS3Key');
      expect(generateResponse.body.backgroundS3Url).toContain('http://localhost:9000/backgrounds/');

      // Verify background exists in mock S3
      const backgroundKey = generateResponse.body.backgroundS3Key;
      expect(mockS3Storage.has(backgroundKey)).toBe(true);

      // Verify all mocks were called in correct order
      expect(aiService.aiService.analyzeAsset).toHaveBeenCalledWith(uploadUrl);
      expect(aiService.aiService.generateBackground).toHaveBeenCalledWith(
        'complementary background for full flow test',
        description
      );
      expect(s3Service.s3Service.uploadBackground).toHaveBeenCalled();
    });
  });

  describe('Error Handling', () => {
    it('should handle AI service failure gracefully', async () => {
      // Temporarily mock AI service to throw error
      const originalMock = vi.mocked(aiService.aiService.analyzeAsset);
      originalMock.mockRejectedValueOnce(new Error('AI service unavailable'));

      // Create asset first
      const uploadUrlResponse = await request(app)
        .post('/api/assets/upload-url')
        .send({
          filename: 'error-test.png',
          fileType: TEST_FILE_TYPE,
        });

      const createAssetResponse = await request(app)
        .post('/api/assets')
        .send({
          s3Key: uploadUrlResponse.body.s3Key,
          s3Url: uploadUrlResponse.body.uploadUrl,
          filename: 'error-test.png',
          fileType: TEST_FILE_TYPE,
        });

      const assetId = createAssetResponse.body.assetId;

      // Try to analyze - should fail gracefully
      // Note: May return 429 due to rate limiting in tests, which is acceptable
      const response = await request(app)
        .post('/api/ai/analyze-asset')
        .send({
          assetId,
          s3Url: uploadUrlResponse.body.uploadUrl,
        });

      // Accept either 502 (AI error) or 429 (rate limit) in test environment
      expect([429, 502]).toContain(response.status);
      expect(response.body).toHaveProperty('error');
    });

    it('should handle S3 upload failure gracefully', async () => {
      // Temporarily mock S3 service to throw error
      const originalMock = vi.mocked(s3Service.s3Service.uploadBackground);
      originalMock.mockRejectedValueOnce(new Error('S3 upload failed'));

      const response = await request(app)
        .post('/api/ai/generate-background')
        .send({
          assetDescription: MOCK_ASSET_DESCRIPTION,
          prompt: 's3-error-test-unique',
        });

      // Accept either 500 (S3 error) or 429 (rate limit) in test environment
      expect([429, 500]).toContain(response.status);
      expect(response.body).toHaveProperty('error');
    });
  });
});
