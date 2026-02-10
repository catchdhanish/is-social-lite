/**
 * CanvasEditor class for compositing Instagram Story assets
 * Canvas dimensions: 1080x1920px (9:16 aspect ratio)
 */
export class CanvasEditor {
  constructor(canvasId) {
    this.canvas = document.getElementById(canvasId);
    if (!this.canvas) {
      throw new Error(`Canvas element with id "${canvasId}" not found`);
    }

    this.ctx = this.canvas.getContext('2d');
    if (!this.ctx) {
      throw new Error('Failed to get 2D context from canvas');
    }

    // Instagram Story dimensions
    this.CANVAS_WIDTH = 1080;
    this.CANVAS_HEIGHT = 1920;

    // Safe zone boundaries (13.02% from top/bottom = 250px)
    this.SAFE_ZONE_TOP = 250;
    this.SAFE_ZONE_BOTTOM = this.CANVAS_HEIGHT - 250;

    // Set canvas internal resolution
    this.canvas.width = this.CANVAS_WIDTH;
    this.canvas.height = this.CANVAS_HEIGHT;

    // Scale canvas display to fit screen while maintaining 9:16 aspect ratio
    this.scaleCanvasDisplay();

    // Image cache to avoid redundant loads
    this.imageCache = new Map();

    // Cached images for composition
    this.backgroundImage = null;
    this.assetImage = null;
    this.logoImage = null;

    // Text overlays
    this.textOverlays = {
      title: '',
      description: '',
      cta: ''
    };

    // Brand settings (defaults)
    this.brandFont = 'DM Sans';
    this.brandColor = '#FFFFFF'; // Default white text
    this.logoPath = ''; // Empty means no logo

    // Bind window resize handler
    this.handleResize = this.scaleCanvasDisplay.bind(this);
    window.addEventListener('resize', this.handleResize);
  }

  /**
   * Scale canvas display to fit screen while maintaining 9:16 aspect ratio
   */
  scaleCanvasDisplay() {
    const container = this.canvas.parentElement;
    if (!container) return;

    const containerWidth = container.clientWidth;
    const containerHeight = container.clientHeight;

    // Calculate scale to fit within container while maintaining aspect ratio
    const scaleX = containerWidth / this.CANVAS_WIDTH;
    const scaleY = containerHeight / this.CANVAS_HEIGHT;
    const scale = Math.min(scaleX, scaleY, 1); // Cap at 1 to avoid upscaling

    // Apply CSS transform for display scaling
    this.canvas.style.width = `${this.CANVAS_WIDTH * scale}px`;
    this.canvas.style.height = `${this.CANVAS_HEIGHT * scale}px`;
  }

  /**
   * Load an image from URL with caching and CORS handling
   * @param {string} url - Image URL to load
   * @returns {Promise<HTMLImageElement>} Loaded image element
   */
  async loadImage(url) {
    console.log('[CanvasEditor.loadImage] Loading image from URL:', url);

    // Check cache first
    if (this.imageCache.has(url)) {
      console.log('[CanvasEditor.loadImage] Image found in cache');
      return this.imageCache.get(url);
    }

    return new Promise((resolve, reject) => {
      const img = new Image();

      // Set crossOrigin before src to handle CORS
      img.crossOrigin = 'anonymous';
      console.log('[CanvasEditor.loadImage] Set crossOrigin to anonymous');

      img.onload = () => {
        console.log('[CanvasEditor.loadImage] Image loaded successfully:', {
          url,
          width: img.width,
          height: img.height,
          naturalWidth: img.naturalWidth,
          naturalHeight: img.naturalHeight
        });

        // Validate that image actually loaded with dimensions
        if (img.naturalWidth === 0 || img.naturalHeight === 0) {
          const error = new Error(`Image loaded but has invalid dimensions: ${url}`);
          console.error('[CanvasEditor.loadImage] Invalid image dimensions:', error);
          reject(error);
          return;
        }

        // Cache the loaded image
        this.imageCache.set(url, img);
        resolve(img);
      };

      img.onerror = (event) => {
        const errorDetails = {
          url,
          crossOrigin: img.crossOrigin,
          eventType: event?.type,
          message: 'Image failed to load - possible CORS issue, network error, or invalid URL'
        };
        console.error('[CanvasEditor.loadImage] Image load error:', errorDetails);

        // Try to provide more specific error message
        let errorMessage = `Failed to load image from ${url}`;
        if (url.includes('http://')) {
          errorMessage += ' (HTTP URLs may cause CORS issues, ensure HTTPS)';
        } else if (!url.startsWith('http://') && !url.startsWith('https://') && !url.startsWith('/')) {
          errorMessage += ' (Invalid URL format)';
        }

        reject(new Error(errorMessage));
      };

      console.log('[CanvasEditor.loadImage] Setting img.src to:', url);
      img.src = url;
    });
  }

  /**
   * Load and cache background image
   * @param {string} s3Url - S3 URL of background image
   * @returns {Promise<void>}
   */
  async loadBackground(s3Url) {
    console.log('[CanvasEditor.loadBackground] Starting background load:', s3Url);
    try {
      this.backgroundImage = await this.loadImage(s3Url);
      console.log('[CanvasEditor.loadBackground] Background loaded successfully');
    } catch (error) {
      console.error('[CanvasEditor.loadBackground] Failed to load background:', {
        url: s3Url,
        error: error.message,
        stack: error.stack
      });
      throw new Error(`Background load failed: ${error.message}`);
    }
  }

  /**
   * Load and cache asset image
   * @param {string} s3Url - S3 URL of asset image
   * @returns {Promise<void>}
   */
  async loadAsset(s3Url) {
    console.log('[CanvasEditor.loadAsset] Starting asset load:', s3Url);
    try {
      this.assetImage = await this.loadImage(s3Url);
      console.log('[CanvasEditor.loadAsset] Asset loaded successfully');
    } catch (error) {
      console.error('[CanvasEditor.loadAsset] Failed to load asset:', {
        url: s3Url,
        error: error.message,
        stack: error.stack
      });
      throw new Error(`Asset load failed: ${error.message}`);
    }
  }

  /**
   * Calculate dimensions for centered, auto-scaled asset
   * @param {HTMLImageElement} img - Asset image to scale
   * @returns {{x: number, y: number, width: number, height: number}} Position and dimensions
   */
  calculateAssetDimensions(img) {
    // Maximum dimensions for asset (leave space for text)
    const maxWidth = this.CANVAS_WIDTH * 0.8; // 80% of canvas width
    const maxHeight = this.CANVAS_HEIGHT * 0.6; // 60% of canvas height

    // Calculate scale to fit within max dimensions
    const scaleX = maxWidth / img.width;
    const scaleY = maxHeight / img.height;
    const scale = Math.min(scaleX, scaleY, 1); // Cap at 1 to avoid upscaling

    // Calculate scaled dimensions
    const width = img.width * scale;
    const height = img.height * scale;

    // Center the asset
    const x = (this.CANVAS_WIDTH - width) / 2;
    const y = (this.CANVAS_HEIGHT - height) / 2;

    return { x, y, width, height };
  }

  /**
   * Update text overlay
   * @param {string} type - Text type: 'title', 'description', or 'cta'
   * @param {string} text - Text content to display
   */
  updateText(type, text) {
    if (!['title', 'description', 'cta'].includes(type)) {
      throw new Error(`Invalid text type: ${type}. Must be 'title', 'description', or 'cta'`);
    }

    this.textOverlays[type] = text;
    this.render();
  }

  /**
   * Update brand font
   * @param {string} fontFamily - Font family name (e.g., 'DM Sans', 'Clash Display')
   */
  updateFont(fontFamily) {
    this.brandFont = fontFamily;
    this.render();
  }

  /**
   * Update text color
   * @param {string} color - Hex color code (e.g., '#00C1A2')
   */
  updateColor(color) {
    this.brandColor = color;
    this.render();
  }

  /**
   * Update logo
   * @param {string} logoPath - Logo file path (e.g., '/assets/logos/icon-only.svg')
   */
  async updateLogo(logoPath) {
    this.logoPath = logoPath;

    // Load logo image if path is provided
    if (logoPath) {
      try {
        this.logoImage = await this.loadImage(logoPath);
      } catch (error) {
        console.error('Failed to load logo:', error);
        this.logoImage = null;
      }
    } else {
      this.logoImage = null;
    }

    this.render();
  }

  /**
   * Wrap text to fit within specified width
   * @param {string} text - Text to wrap
   * @param {number} maxWidth - Maximum width in pixels
   * @returns {string[]} Array of text lines
   */
  wrapText(text, maxWidth) {
    if (!text) return [];

    const words = text.split(' ');
    const lines = [];
    let currentLine = '';

    for (const word of words) {
      const testLine = currentLine ? `${currentLine} ${word}` : word;
      const metrics = this.ctx.measureText(testLine);

      if (metrics.width > maxWidth && currentLine) {
        lines.push(currentLine);
        currentLine = word;
      } else {
        currentLine = testLine;
      }
    }

    if (currentLine) {
      lines.push(currentLine);
    }

    return lines;
  }

  /**
   * Render text overlay with background
   * @param {string} text - Text to render
   * @param {number} x - X position (center)
   * @param {number} y - Y position (top of text)
   * @param {number} fontSize - Font size in pixels
   * @param {string} fontWeight - Font weight ('normal' or 'bold')
   * @param {number} maxWidth - Maximum text width
   */
  renderTextOverlay(text, x, y, fontSize, fontWeight, maxWidth) {
    if (!text) return;

    // Set font using brand font family
    this.ctx.font = `${fontWeight} ${fontSize}px '${this.brandFont}', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif`;
    this.ctx.textAlign = 'center';
    this.ctx.textBaseline = 'top';

    // Wrap text
    const lines = this.wrapText(text, maxWidth);
    if (lines.length === 0) return;

    // Calculate total text block height
    const lineHeight = fontSize * 1.3;
    const totalHeight = lines.length * lineHeight;
    const padding = 20;

    // Calculate background dimensions
    let maxLineWidth = 0;
    for (const line of lines) {
      const metrics = this.ctx.measureText(line);
      maxLineWidth = Math.max(maxLineWidth, metrics.width);
    }

    const bgWidth = maxLineWidth + padding * 2;
    const bgHeight = totalHeight + padding * 2;
    const bgX = x - bgWidth / 2;
    const bgY = y - padding;

    // Draw semi-transparent dark background
    this.ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
    this.ctx.fillRect(bgX, bgY, bgWidth, bgHeight);

    // Draw text using brand color
    this.ctx.fillStyle = this.brandColor;

    for (let i = 0; i < lines.length; i++) {
      const lineY = y + i * lineHeight;
      this.ctx.fillText(lines[i], x, lineY);
    }
  }

  /**
   * Render all layers to canvas
   * Composition order: background → asset → logo → text layers
   */
  render() {
    console.log('[CanvasEditor.render] Starting canvas render');
    try {
      // Clear canvas
      this.ctx.clearRect(0, 0, this.CANVAS_WIDTH, this.CANVAS_HEIGHT);
      console.log('[CanvasEditor.render] Canvas cleared');

    // Layer 1: Background
    if (this.backgroundImage) {
      this.ctx.drawImage(
        this.backgroundImage,
        0,
        0,
        this.CANVAS_WIDTH,
        this.CANVAS_HEIGHT
      );
    } else {
      // Fallback: white background
      this.ctx.fillStyle = '#FFFFFF';
      this.ctx.fillRect(0, 0, this.CANVAS_WIDTH, this.CANVAS_HEIGHT);
    }

    // Layer 2: Asset (centered and auto-scaled)
    if (this.assetImage) {
      const { x, y, width, height } = this.calculateAssetDimensions(this.assetImage);
      this.ctx.drawImage(this.assetImage, x, y, width, height);
    }

    // Layer 3: Logo (top-right corner, within safe zone)
    if (this.logoImage) {
      const logoMaxWidth = 240; // Max logo width in px
      const logoMaxHeight = 80; // Max logo height in px
      const logoPadding = 40; // Padding from edges

      // Calculate logo scale
      const scaleX = logoMaxWidth / this.logoImage.width;
      const scaleY = logoMaxHeight / this.logoImage.height;
      const scale = Math.min(scaleX, scaleY, 1); // Cap at 1 to avoid upscaling

      const logoWidth = this.logoImage.width * scale;
      const logoHeight = this.logoImage.height * scale;

      // Position in top-right corner, within safe zone
      const logoX = this.CANVAS_WIDTH - logoWidth - logoPadding;
      const logoY = this.SAFE_ZONE_TOP + logoPadding;

      this.ctx.drawImage(this.logoImage, logoX, logoY, logoWidth, logoHeight);
    }

    // Layer 4: Text overlays
    const centerX = this.CANVAS_WIDTH / 2;
    const textMaxWidth = this.CANVAS_WIDTH * 0.9; // 90% of canvas width for text

    // Title: large, bold, top center (below safe zone)
    if (this.textOverlays.title) {
      const titleY = this.SAFE_ZONE_TOP + 40; // 40px below safe zone
      this.renderTextOverlay(
        this.textOverlays.title,
        centerX,
        titleY,
        80, // --text-3xl is 40px, scale up for 1080px canvas (40px * 2 = 80px)
        'bold',
        textMaxWidth
      );
    }

    // Description: medium, regular, center
    if (this.textOverlays.description) {
      const descriptionY = this.CANVAS_HEIGHT / 2;
      this.renderTextOverlay(
        this.textOverlays.description,
        centerX,
        descriptionY,
        36, // --text-lg is 18px, scale up (18px * 2 = 36px)
        'normal',
        textMaxWidth
      );
    }

    // CTA: medium, bold, bottom center (above safe zone)
    if (this.textOverlays.cta) {
      const ctaY = this.SAFE_ZONE_BOTTOM - 120; // 120px above safe zone to account for text height
      this.renderTextOverlay(
        this.textOverlays.cta,
        centerX,
        ctaY,
        48, // --text-xl is 24px, scale up (24px * 2 = 48px)
        'bold',
        textMaxWidth
      );
    }

      console.log('[CanvasEditor.render] Render completed successfully');
    } catch (error) {
      console.error('[CanvasEditor.render] Error during canvas rendering:', {
        message: error.message,
        stack: error.stack,
        hasBackground: !!this.backgroundImage,
        hasAsset: !!this.assetImage,
        hasLogo: !!this.logoImage
      });
      throw new Error(`Canvas rendering failed: ${error.message}`);
    }
  }

  /**
   * Clean up resources and event listeners
   */
  destroy() {
    window.removeEventListener('resize', this.handleResize);
    this.imageCache.clear();
    this.backgroundImage = null;
    this.assetImage = null;
    this.logoImage = null;
    this.textOverlays = {
      title: '',
      description: '',
      cta: ''
    };
    this.brandFont = 'DM Sans';
    this.brandColor = '#FFFFFF';
    this.logoPath = '';
  }
}
