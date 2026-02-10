import { retryWithExponentialBackoff } from '../utils/retry.js';

/**
 * OpenRouter API response type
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
 * AIService - Handles AI-powered asset analysis using Claude Vision via OpenRouter
 * and background generation (placeholder for future image generation API)
 */
export class AIService {
  private readonly OPENROUTER_API_URL = 'https://openrouter.ai/api/v1/chat/completions';
  private readonly VISION_MODEL = 'anthropic/claude-3.5-sonnet';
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
    // Wrap entire analysis flow in retry logic
    return await retryWithExponentialBackoff(async () => {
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
    });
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
   * Generate Instagram Story background using an image generation API
   *
   * NOTE: This is a placeholder implementation. OpenRouter does not support image generation.
   * To implement actual background generation, integrate with one of these services:
   * - Replicate (Flux, SDXL models): https://replicate.com
   * - OpenAI DALL-E 3: https://platform.openai.com/docs/api-reference/images
   * - Stability AI (Stable Diffusion): https://platform.stability.ai
   * - Google Imagen (via Vertex AI): https://cloud.google.com/vertex-ai/docs/generative-ai/image/overview
   *
   * Expected prompt structure when properly implemented:
   * - Instagram Story dimensions (1080x1920px)
   * - Complement asset description: {assetDescription}
   * - User request: {prompt}
   * - Visually cohesive, clear center space, complementary colors
   * - Subtle textures/gradients, no competing central elements
   *
   * @param prompt - User prompt for background style/theme
   * @param assetDescription - Description of the asset to complement
   * @returns Object containing background URL, the prompt used, and generated prompt
   */
  async generateBackground(
    prompt: string,
    assetDescription: string
  ): Promise<{
    backgroundUrl: string;
    prompt: string;
    generatedPrompt: string;
  }> {
    // Wrap background generation in retry logic
    return await retryWithExponentialBackoff(async () => {
      // Construct the full prompt for when this is properly implemented
      const fullPrompt = `Create an Instagram Story background image (1080x1920px) that complements the following asset:

Asset Description: ${assetDescription}

User Request: ${prompt || 'Create a complementary background'}

Requirements:
- Visually cohesive with the asset described above
- Clear center space for the asset to be overlaid
- Use complementary colors that don't clash with the asset
- Incorporate subtle textures or gradients
- Professional and eye-catching design suitable for social media
- Avoid text or complex central elements that would compete with the main asset`;

      // TODO: Replace with actual image generation API (Replicate, DALL-E, Stability AI, or Imagen)
      // For now, return a placeholder URL to enable the UI flow
      console.log(`Placeholder: Image generation not yet implemented. Prompt: ${fullPrompt}`);
      const placeholderBackgroundUrl = 'https://via.placeholder.com/1080x1920/6366f1/ffffff?text=Background+Placeholder';

      return {
        backgroundUrl: placeholderBackgroundUrl,
        prompt: prompt || 'Create a complementary background',
        generatedPrompt: fullPrompt
      };
    });
  }
}

// Export singleton instance
export const aiService = new AIService();
