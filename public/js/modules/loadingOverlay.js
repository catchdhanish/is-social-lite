/**
 * LoadingOverlay Module
 *
 * Provides a global loading overlay component with spinner and custom messages.
 * Used for all async operations to provide consistent user feedback.
 */

export class LoadingOverlay {
  /**
   * Shows the loading overlay with a custom message
   * @param {string} message - The loading message to display
   */
  static showLoading(message = 'Loading...') {
    let overlay = document.getElementById('loadingOverlay');

    // Create overlay if it doesn't exist
    if (!overlay) {
      overlay = this.createOverlay();
      document.body.appendChild(overlay);
    }

    // Update message
    const messageElement = overlay.querySelector('.loading-overlay-message');
    if (messageElement) {
      messageElement.textContent = message;
    }

    // Show overlay
    overlay.style.display = 'flex';

    // Prevent body scroll
    document.body.style.overflow = 'hidden';
  }

  /**
   * Hides the loading overlay
   */
  static hideLoading() {
    const overlay = document.getElementById('loadingOverlay');
    if (overlay) {
      overlay.style.display = 'none';
      // Restore body scroll
      document.body.style.overflow = '';
    }
  }

  /**
   * Creates the loading overlay DOM structure
   * @returns {HTMLElement} The overlay element
   * @private
   */
  static createOverlay() {
    const overlay = document.createElement('div');
    overlay.id = 'loadingOverlay';
    overlay.className = 'loading-overlay';

    overlay.innerHTML = `
      <div class="loading-overlay-content">
        <div class="loading-overlay-spinner"></div>
        <p class="loading-overlay-message">Loading...</p>
      </div>
    `;

    return overlay;
  }
}
