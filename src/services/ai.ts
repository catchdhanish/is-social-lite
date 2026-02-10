import { retryWithExponentialBackoff } from '../utils/retry.js';

/**
 * OpenRouter API response type for chat completions
 */
interface OpenRouterResponse {
  choices: Array<{
    message: {
      content: string;
    };
  }>;
  usage?: {
    prompt_tokens: number;
    completion_tokens: number;
  };
}

/**
 * OpenRouter API response type for image generation
 */
interface OpenRouterImageResponse {
  choices: Array<{
    message: {
      role: string;
      content: string;
      images?: Array<{
        type: string;
        image_url: {
          url: string; // data:image/png;base64,... format
        };
      }>;
    };
  }>;
  usage?: {
    prompt_tokens: number;
    completion_tokens: number;
  };
}

/**
 * AIService - Handles AI-powered asset analysis using Claude Vision via OpenRouter
 * and background generation (placeholder for future image generation API)
 */
export class AIService {
  private readonly OPENROUTER_API_URL = 'https://openrouter.ai/api/v1/chat/completions';
  private readonly VISION_MODEL = 'anthropic/claude-3.5-sonnet';
  private readonly IMAGE_GEN_MODEL = 'google/gemini-2.5-flash-image';
  private readonly apiKey: string;

  constructor() {
    const apiKey = process.env['OPENROUTER_API_KEY'];

    if (!apiKey) {
      throw new Error('Missing required environment variable: OPENROUTER_API_KEY');
    }

    this.apiKey = apiKey;
  }

  /**
   * Analyze an asset using Claude Vision via OpenRouter
   * @param imageUrl - URL of the image to analyze
   * @returns Object containing description and cost
   */
  async analyzeAsset(imageUrl: string): Promise<{
    description: string;
    cost: number;
  }> {
    // Wrap entire analysis flow in retry logic with context
    return await retryWithExponentialBackoff(
      async () => {
      // Fetch image and convert to base64
      const imageData = await this.fetchImageAsBase64(imageUrl);

      // Call OpenRouter API with Claude Vision
      const response = await this.callOpenRouter(imageData);

      // Calculate cost based on token usage
      // OpenRouter returns usage in the response
      const inputCost = ((response.usage?.prompt_tokens || 0) / 1_000_000) * 3;
      const outputCost = ((response.usage?.completion_tokens || 0) / 1_000_000) * 15;
      const totalCost = inputCost + outputCost;

      // Extract description from response
      const description = response.choices?.[0]?.message?.content || '';

      return {
        description: description.trim(),
        cost: totalCost,
      };
      },
      3, // maxRetries
      1000, // initialDelay
      { model: this.VISION_MODEL, endpoint: 'analyzeAsset' }
    );
  }

  /**
   * Fetch image from URL and convert to base64
   * @param imageUrl - URL of the image to fetch
   * @returns Base64-encoded image data with media type
   */
  private async fetchImageAsBase64(imageUrl: string): Promise<{
    data: string;
    mediaType: string;
  }> {
    try {
      const response = await fetch(imageUrl);

      if (!response.ok) {
        throw new Error(`Failed to fetch image: HTTP ${response.status}`);
      }

      const contentType = response.headers.get('content-type');
      if (!contentType || !contentType.startsWith('image/')) {
        throw new Error(`Invalid content type: ${contentType}`);
      }

      // Map content type to Claude's expected media types
      const mediaTypeMap: Record<string, string> = {
        'image/png': 'image/png',
        'image/jpeg': 'image/jpeg',
        'image/jpg': 'image/jpeg',
        'image/svg+xml': 'image/webp', // Claude doesn't support SVG directly
        'image/webp': 'image/webp',
        'image/gif': 'image/gif',
      };

      const mediaType = mediaTypeMap[contentType] || 'image/jpeg';

      // Convert to base64
      const arrayBuffer = await response.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);
      const base64 = buffer.toString('base64');

      return {
        data: base64,
        mediaType,
      };
    } catch (error) {
      if (error instanceof Error) {
        throw new Error(`Failed to fetch image: ${error.message}`);
      }
      throw new Error('Failed to fetch image: Unknown error');
    }
  }

  /**
   * Call OpenRouter API with Claude Vision
   * @param imageData - Base64-encoded image data with media type
   * @returns OpenRouter API response
   */
  private async callOpenRouter(imageData: {
    data: string;
    mediaType: string;
  }): Promise<OpenRouterResponse> {
    const response = await fetch(this.OPENROUTER_API_URL, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': process.env['PUBLIC_URL'] || 'http://localhost:3000',
        'X-Title': 'Instagram Story Generator',
      },
      body: JSON.stringify({
        model: this.VISION_MODEL,
        messages: [
          {
            role: 'user',
            content: [
              {
                type: 'image_url',
                image_url: {
                  url: `data:${imageData.mediaType};base64,${imageData.data}`,
                },
              },
              {
                type: 'text',
                text: 'Analyze this image and provide a concise description (2-3 sentences) covering: the subject, visual style, color palette, mood, and composition.',
              },
            ],
          },
        ],
        max_tokens: 1024,
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`OpenRouter API error: ${response.status} - ${errorText}`);
    }

    return await response.json() as OpenRouterResponse;
  }

  /**
   * Generate Instagram Story background using Google Gemini 2.5 Flash Image via OpenRouter
   *
   * @param prompt - User prompt for background style/theme
   * @param assetDescription - Description of the asset to complement
   * @returns Object containing background URL (base64 data URL), the prompt used, and generated prompt
   */
  async generateBackground(
    prompt: string,
    assetDescription: string
  ): Promise<{
    backgroundUrl: string;
    prompt: string;
    generatedPrompt: string;
    cost: number;
  }> {
    // Wrap background generation in retry logic with context
    return await retryWithExponentialBackoff(
      async () => {
      // Construct the full prompt for image generation
      const fullPrompt = `Create an Instagram Story background image (1080x1920px, 9:16 aspect ratio) that complements the following asset:

Asset Description: ${assetDescription}

User Request: ${prompt || 'Create a complementary background'}

Requirements:
- Visually cohesive with the asset described above
- Clear center space for the asset to be overlaid
- Use complementary colors that don't clash with the asset
- Incorporate subtle textures or gradients
- Professional and eye-catching design suitable for social media
- Avoid text or complex central elements that would compete with the main asset`;

      // Call OpenRouter API with Gemini 2.5 Flash Image model
      const response = await fetch(this.OPENROUTER_API_URL, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${this.apiKey}`,
          'Content-Type': 'application/json',
          'HTTP-Referer': process.env['PUBLIC_URL'] || 'http://localhost:3000',
          'X-Title': 'Instagram Story Generator',
        },
        body: JSON.stringify({
          model: this.IMAGE_GEN_MODEL,
          messages: [
            {
              role: 'user',
              content: fullPrompt,
            },
          ],
          modalities: ['image', 'text'],
          image_config: {
            aspect_ratio: '9:16', // Instagram Story format (1080x1920)
          },
        }),
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`OpenRouter image generation error: ${response.status} - ${errorText}`);
      }

      const data = await response.json() as OpenRouterImageResponse;

      // Extract base64 image from response
      const generatedImage = data.choices?.[0]?.message?.images?.[0];
      if (!generatedImage || !generatedImage.image_url?.url) {
        throw new Error('No image returned from OpenRouter API');
      }

      // Calculate cost based on token usage
      // Gemini 2.5 Flash Image pricing: $30/1M tokens for output
      const inputCost = ((data.usage?.prompt_tokens || 0) / 1_000_000) * 0;
      const outputCost = ((data.usage?.completion_tokens || 0) / 1_000_000) * 30;
      const totalCost = inputCost + outputCost;

      // Return base64 data URL directly
      const backgroundUrl = generatedImage.image_url.url;

      return {
        backgroundUrl, // data:image/png;base64,... format
        prompt: prompt || 'Create a complementary background',
        generatedPrompt: fullPrompt,
        cost: totalCost,
      };
      },
      3, // maxRetries
      1000, // initialDelay
      { model: this.IMAGE_GEN_MODEL, endpoint: 'generateBackground' }
    );
  }
}

// Export singleton instance
export const aiService = new AIService();
