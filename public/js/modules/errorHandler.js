/**
 * ErrorHandler - Centralized client-side error handling with user-friendly messages
 * Displays errors as toast notifications with 3-second duration
 */

export class ErrorHandler {
  /**
   * Show toast notification
   * @private
   */
  static showToast(message, type = 'error') {
    const errorElement = document.getElementById('errorMessage');
    if (!errorElement) {
      console.error('Error message element not found');
      return;
    }

    errorElement.textContent = message;
    errorElement.style.display = 'block';

    // Apply success styling if type is success
    if (type === 'success') {
      errorElement.style.background = 'linear-gradient(135deg, #10B981 0%, #059669 100%)';
      errorElement.style.color = 'white';
      errorElement.style.border = 'none';
    } else {
      // Reset to default error styling
      errorElement.style.background = '';
      errorElement.style.color = '';
      errorElement.style.border = '';
    }

    // Auto-hide after 3 seconds
    setTimeout(() => {
      errorElement.style.display = 'none';
      // Reset styling after hide
      errorElement.style.background = '';
      errorElement.style.color = '';
      errorElement.style.border = '';
    }, 3000);
  }

  /**
   * Handle file upload errors
   * @param {Error|string} error - The error object or message
   * @param {Response} [response] - Optional response object for status code checking
   */
  static handleUploadError(error, response = null) {
    const errorMessage = typeof error === 'string' ? error : error.message;
    const status = response?.status;

    // NETWORK_ERROR (fetch failed, no response)
    if (error instanceof TypeError && errorMessage.toLowerCase().includes('fetch')) {
      this.showToast('Connection issue, please check your internet and try again.');
      return;
    }

    // FILE_TOO_LARGE
    if (errorMessage.includes('exceeds the maximum allowed size') ||
        errorMessage.toLowerCase().includes('file size') ||
        errorMessage.toLowerCase().includes('too large')) {
      this.showToast('Your file is too large. Please choose a file under 10MB.');
      return;
    }

    // INVALID_FILE_TYPE
    if (errorMessage.includes('Invalid file type') ||
        errorMessage.includes('Invalid file extension') ||
        errorMessage.toLowerCase().includes('file type')) {
      this.showToast('This file type is not supported. Please upload a PNG, JPG, JPEG, or SVG file.');
      return;
    }

    // 4xx CLIENT ERRORS (400-499)
    if (status && status >= 400 && status < 500) {
      this.showToast('Invalid request, please check your file and try again.');
      return;
    }

    // 5xx SERVER ERRORS (500-599)
    if (status && status >= 500) {
      this.showToast('Server error, please retry in a moment.');
      return;
    }

    // UPLOAD_FAILED (S3 upload, pre-signed URL, or database record)
    if (errorMessage.includes('Failed to upload') ||
        errorMessage.includes('Failed to get upload URL') ||
        errorMessage.includes('Failed to record asset') ||
        errorMessage.toLowerCase().includes('s3')) {
      this.showToast('Upload failed. Please check your connection and try again.');
      return;
    }

    // Generic upload error
    this.showToast('Something went wrong with the upload. Please try again.');
  }

  /**
   * Handle AI service errors
   * @param {Error|string} error - The error object or message
   * @param {Response} [response] - Optional response object for status code checking
   */
  static handleAIError(error, response = null) {
    const errorMessage = typeof error === 'string' ? error : error.message;
    const status = response?.status;

    // NETWORK_ERROR (fetch failed, no response)
    if (error instanceof TypeError && errorMessage.toLowerCase().includes('fetch')) {
      this.showToast('Connection issue, please check your internet and try again.');
      return;
    }

    // RATE_LIMIT (429 status or rate limit message)
    if (status === 429 ||
        errorMessage.toLowerCase().includes('rate limit') ||
        errorMessage.toLowerCase().includes('quota') ||
        errorMessage.toLowerCase().includes('too many requests')) {
      this.showToast('Too many requests. Please wait a moment and try again.');
      return;
    }

    // 4xx CLIENT ERRORS (400-499)
    if (status && status >= 400 && status < 500) {
      this.showToast('Invalid request, please check your input and try again.');
      return;
    }

    // 5xx SERVER ERRORS (500-599)
    if (status && status >= 500) {
      this.showToast('Server error, please retry in a moment.');
      return;
    }

    // TIMEOUT (request timeout or network timeout)
    if (errorMessage.toLowerCase().includes('timeout') ||
        errorMessage.toLowerCase().includes('timed out')) {
      this.showToast('Connection issue, please check your internet and try again.');
      return;
    }

    // Generic network errors
    if (errorMessage.toLowerCase().includes('network')) {
      this.showToast('Connection issue, please check your internet and try again.');
      return;
    }

    // API_ERROR (AI analysis, background generation, or API failures)
    if (errorMessage.includes('AI analysis failed') ||
        errorMessage.includes('Failed to analyze') ||
        errorMessage.includes('Background generation failed') ||
        errorMessage.includes('Failed to generate') ||
        errorMessage.includes('Failed to regenerate')) {
      this.showToast('Server error, please retry in a moment.');
      return;
    }

    // Generic AI error
    this.showToast('Server error, please retry in a moment.');
  }

  /**
   * Handle canvas-related errors
   * @param {Error|string} error - The error object or message
   */
  static handleCanvasError(error) {
    const errorMessage = typeof error === 'string' ? error : error.message;

    // CANVAS_NOT_SUPPORTED
    if (errorMessage.toLowerCase().includes('canvas') &&
        (errorMessage.toLowerCase().includes('not supported') ||
         errorMessage.toLowerCase().includes('not available'))) {
      this.showToast('Your browser does not support canvas. Please use a modern browser.');
      return;
    }

    // IMAGE_LOAD_FAILED
    if (errorMessage.includes('Failed to load image') ||
        errorMessage.includes('Image load failed') ||
        errorMessage.toLowerCase().includes('image') &&
        errorMessage.toLowerCase().includes('load')) {
      this.showToast('Failed to load image. Please try uploading again.');
      return;
    }

    // Canvas rendering or initialization errors
    if (errorMessage.toLowerCase().includes('render') ||
        errorMessage.toLowerCase().includes('draw')) {
      this.showToast('Canvas rendering failed. Please refresh and try again.');
      return;
    }

    // Generic canvas error
    this.showToast('Canvas error occurred. Please refresh and try again.');
  }

  /**
   * Handle export/download errors
   * @param {Error|string} error - The error object or message
   */
  static handleExportError(error) {
    const errorMessage = typeof error === 'string' ? error : error.message;

    // EXPORT_FAILED (PNG conversion, blob creation)
    if (errorMessage.includes('Export failed') ||
        errorMessage.includes('Failed to export') ||
        errorMessage.toLowerCase().includes('blob') ||
        errorMessage.toLowerCase().includes('topng') ||
        errorMessage.toLowerCase().includes('toblob')) {
      this.showToast('Failed to create download file. Please try again.');
      return;
    }

    // DOWNLOAD_BLOCKED (browser security, popup blocked)
    if (errorMessage.toLowerCase().includes('download') &&
        (errorMessage.toLowerCase().includes('blocked') ||
         errorMessage.toLowerCase().includes('prevented') ||
         errorMessage.toLowerCase().includes('denied'))) {
      this.showToast('Download was blocked. Please check your browser settings and allow downloads.');
      return;
    }

    // No canvas available
    if (errorMessage.includes('No canvas available')) {
      this.showToast('Nothing to download yet. Please create a story first.');
      return;
    }

    // Generic export error
    this.showToast('Download failed. Please try again.');
  }

  /**
   * Show success message (convenience method)
   * @param {string} message - Success message to display
   */
  static showSuccess(message) {
    this.showToast(message, 'success');
  }

  /**
   * Show generic error message
   * @param {string} message - Error message to display
   */
  static showError(message) {
    this.showToast(message, 'error');
  }
}
