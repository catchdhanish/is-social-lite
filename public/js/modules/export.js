/**
 * ExportManager class for exporting canvas to downloadable PNG files
 */
export class ExportManager {
  /**
   * Export canvas to PNG Blob
   * @param {HTMLCanvasElement} canvas - Canvas element to export
   * @returns {Promise<Blob>} PNG Blob of canvas content
   */
  async exportCanvas(canvas) {
    if (!canvas || !(canvas instanceof HTMLCanvasElement)) {
      throw new Error('Invalid canvas element provided');
    }

    return new Promise((resolve, reject) => {
      canvas.toBlob(
        (blob) => {
          if (blob) {
            resolve(blob);
          } else {
            reject(new Error('Failed to convert canvas to Blob'));
          }
        },
        'image/png' // Lossless PNG format (no quality parameter needed)
      );
    });
  }

  /**
   * Download Blob as a file
   * @param {Blob} blob - Blob to download
   * @param {string} filename - Name of the file to download
   */
  downloadBlob(blob, filename) {
    if (!blob || !(blob instanceof Blob)) {
      throw new Error('Invalid blob provided');
    }

    if (!filename || typeof filename !== 'string') {
      throw new Error('Invalid filename provided');
    }

    // Create temporary anchor element
    const anchor = document.createElement('a');

    // Create Blob URL
    const blobUrl = URL.createObjectURL(blob);

    // Set download attributes
    anchor.href = blobUrl;
    anchor.download = filename;

    // Trigger download
    anchor.click();

    // Clean up: revoke Blob URL to free memory
    URL.revokeObjectURL(blobUrl);
  }

  /**
   * Export and download canvas as PNG file
   * @param {HTMLCanvasElement} canvas - Canvas element to export
   * @param {string} filename - Name of the file to download (default: 'instagram-story.png')
   * @returns {Promise<void>}
   */
  async exportAndDownload(canvas, filename = 'instagram-story.png') {
    try {
      const blob = await this.exportCanvas(canvas);
      this.downloadBlob(blob, filename);
    } catch (error) {
      console.error('Export failed:', error);
      throw new Error(`Export failed: ${error.message}`);
    }
  }
}
