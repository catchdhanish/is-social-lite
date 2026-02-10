// Import CanvasEditor, ExportManager, ErrorHandler, and LoadingOverlay modules
import { CanvasEditor } from './js/modules/canvas.js';
import { ExportManager } from './js/modules/export.js';
import { ErrorHandler } from './js/modules/errorHandler.js';
import { LoadingOverlay } from './js/modules/loadingOverlay.js';

// Configuration
const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB in bytes
const ALLOWED_FILE_TYPES = ['image/png', 'image/jpeg', 'image/svg+xml'];
const ALLOWED_EXTENSIONS = ['.png', '.jpg', '.jpeg', '.svg'];

// DOM elements
const dropZone = document.getElementById('dropZone');
const fileInput = document.getElementById('fileInput');
const uploadSection = document.getElementById('uploadSection');
const editorSection = document.getElementById('editorSection');
const historySection = document.getElementById('historySection');
const errorMessage = document.getElementById('errorMessage');
const assetIdElement = document.getElementById('assetId');
const collectionNameElement = document.getElementById('collectionName');
const renameCollectionBtn = document.getElementById('renameCollectionBtn');
const downloadAllBtn = document.getElementById('downloadAllBtn');
const thumbnailGrid = document.getElementById('thumbnailGrid');
const assetCountElement = document.getElementById('assetCount');
const editorPlaceholder = document.getElementById('editorPlaceholder');
const filePreviewSection = document.getElementById('filePreviewSection');
const filePreviewGrid = document.getElementById('filePreviewGrid');
const fileCountElement = document.getElementById('fileCount');
const totalSizeElement = document.getElementById('totalSize');
const previewErrors = document.getElementById('previewErrors');
const uploadMoreBtn = document.getElementById('uploadMoreBtn');
const uploadAllBtn = document.getElementById('uploadAllBtn');
const cancelUploadBtn = document.getElementById('cancelUploadBtn');
const uploadAnotherBtn = document.getElementById('uploadAnother');
const uploadTab = document.getElementById('uploadTab');
const historyTab = document.getElementById('historyTab');
const historySearch = document.getElementById('historySearch');
const showArchivedCheckbox = document.getElementById('showArchivedCheckbox');
const collectionsGrid = document.getElementById('collectionsGrid');
const loadMoreBtn = document.getElementById('loadMoreBtn');
const loadMoreContainer = document.getElementById('loadMoreContainer');
const emptyState = document.getElementById('emptyState');
const historyLoadingMessage = document.getElementById('historyLoadingMessage');
const historyErrorMessage = document.getElementById('historyErrorMessage');
const aiLoadingMessage = document.getElementById('aiLoadingMessage');
const aiErrorMessage = document.getElementById('aiErrorMessage');
const descriptionSection = document.getElementById('descriptionSection');
const assetDescriptionTextarea = document.getElementById('assetDescription');
const bgLoadingMessage = document.getElementById('bgLoadingMessage');
const bgErrorMessage = document.getElementById('bgErrorMessage');
const bgSuccessSection = document.getElementById('bgSuccessSection');
const canvasSection = document.getElementById('canvasSection');
const showSafeZonesCheckbox = document.getElementById('showSafeZones');
const safeZoneGuides = document.getElementById('safeZoneGuides');
const aiDescriptionView = document.getElementById('aiDescriptionView');
const backgroundPromptView = document.getElementById('backgroundPromptView');
const titleInput = document.getElementById('titleInput');
const descriptionInput = document.getElementById('descriptionInput');
const ctaInput = document.getElementById('ctaInput');
const fontSelector = document.getElementById('fontSelector');
const colorPicker = document.getElementById('colorPicker');
const logoSelector = document.getElementById('logoSelector');
const exportStoryBtn = document.getElementById('exportStoryBtn');
const exportBtn = document.getElementById('exportBtn');
const regenerateBackgroundBtn = document.getElementById('regenerateBackgroundBtn');
const aiDescriptionCharCount = document.getElementById('aiDescriptionCharCount');
const customPromptInput = document.getElementById('customPromptInput');
const defaultTitleInput = document.getElementById('defaultTitleInput');
const defaultDescriptionInput = document.getElementById('defaultDescriptionInput');
const defaultCtaInput = document.getElementById('defaultCtaInput');
const applyDefaultsBtn = document.getElementById('applyDefaultsBtn');
const customDateLabelInput = document.getElementById('customDateLabelInput');
const customDateLabelSection = document.querySelector('.custom-date-label-section');
const customDateLabelDisplay = document.getElementById('customDateLabelDisplay');

// Canvas editor instance
let canvasEditor = null;

// Export manager instance
const exportManager = new ExportManager();

// Debounce timer for text input
let textInputDebounceTimer = null;

// Debounce timer for AI description input
let aiDescriptionDebounceTimer = null;

// Brand assets data
let brandAssets = {
  fonts: [],
  colors: [],
  logos: []
};

// Story data for saving and regeneration
const storyData = {
  assetId: null,
  backgroundS3Key: null,
  assetS3Url: null,
  storyId: null
};

// Multi-file upload state
let selectedFiles = [];

// Collection state
let currentCollection = null;
let collectionAssets = [];
let selectedAssetId = null;

// Load collection assets and show split view
async function loadCollectionAssets(collectionId) {
  try {
    const response = await fetch(`/api/collections/${collectionId}/assets`);

    if (!response.ok) {
      throw new Error('Failed to load collection assets');
    }

    const data = await response.json();
    currentCollection = data.collection;
    collectionAssets = data.assets;

    // Update UI
    showSplitView();
    renderThumbnails();

    // Select first asset by default if available
    if (collectionAssets.length > 0) {
      selectAsset(collectionAssets[0].id);
    }
  } catch (error) {
    console.error('Error loading collection assets:', error);
    ErrorHandler.showError('Failed to load collection assets');
  }
}

// Show split view interface
function showSplitView() {
  uploadSection.style.display = 'none';
  editorSection.style.display = 'flex';
  document.body.classList.add('editor-mode');

  // Update collection name in header
  if (currentCollection) {
    collectionNameElement.textContent = currentCollection.name;
    renameCollectionBtn.style.display = 'inline-flex';
    downloadAllBtn.style.display = 'inline-flex';

    // Load default text values
    defaultTitleInput.value = currentCollection.default_title || '';
    defaultDescriptionInput.value = currentCollection.default_description || '';
    defaultCtaInput.value = currentCollection.default_cta || '';

    // Load and show custom date label
    customDateLabelInput.value = currentCollection.custom_date_label || '';
    customDateLabelSection.style.display = 'flex';

    // Display custom date label if set
    updateCustomDateLabelDisplay();

    // Update download all button state
    updateDownloadAllButtonState();
  }
}

// Update custom date label display
function updateCustomDateLabelDisplay() {
  if (!currentCollection) return;

  if (currentCollection.custom_date_label && currentCollection.custom_date_label.trim() !== '') {
    customDateLabelDisplay.textContent = `Custom Date: ${currentCollection.custom_date_label}`;
    customDateLabelDisplay.style.display = 'block';
  } else {
    customDateLabelDisplay.style.display = 'none';
  }
}

// Update download all button state based on completed stories
function updateDownloadAllButtonState() {
  if (!currentCollection) {
    downloadAllBtn.disabled = true;
    return;
  }

  // Check if there are any completed assets with backgrounds
  // Per US-074: "Button only enabled if at least 1 story is completed"
  // We check client-side by looking for assets with generated backgrounds
  const hasCompletedStories = collectionAssets.some(asset =>
    asset.status === 'completed' && asset.ai_description
  );

  downloadAllBtn.disabled = !hasCompletedStories;
}

// Render thumbnail grid
function renderThumbnails() {
  thumbnailGrid.innerHTML = '';

  // Update asset count
  assetCountElement.textContent = `${collectionAssets.length} image${collectionAssets.length !== 1 ? 's' : ''}`;

  collectionAssets.forEach(asset => {
    const thumbnailItem = document.createElement('div');
    thumbnailItem.className = 'thumbnail-item';
    thumbnailItem.dataset.assetId = asset.id;

    // Add selected class if this is the current asset
    if (asset.id === selectedAssetId) {
      thumbnailItem.classList.add('selected');
    }

    // Create image element
    const img = document.createElement('img');
    img.className = 'thumbnail-image';
    img.src = asset.file_path;
    img.alt = asset.original_filename;

    // Create status badge
    const statusBadge = document.createElement('div');
    statusBadge.className = `status-badge ${asset.status || 'completed'}`;

    if (asset.status === 'processing') {
      statusBadge.innerHTML = '<div class="spinner-small"></div>';
    } else if (asset.status === 'error') {
      statusBadge.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" /></svg>';
    } else {
      statusBadge.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7" /></svg>';
    }

    thumbnailItem.appendChild(img);
    thumbnailItem.appendChild(statusBadge);

    // Add click handler
    thumbnailItem.addEventListener('click', () => {
      selectAsset(asset.id);
    });

    thumbnailGrid.appendChild(thumbnailItem);
  });
}

// Select an asset and load it into the editor
async function selectAsset(assetId) {
  selectedAssetId = assetId;

  // Update thumbnail selection
  const thumbnails = thumbnailGrid.querySelectorAll('.thumbnail-item');
  thumbnails.forEach(thumb => {
    if (parseInt(thumb.dataset.assetId) === assetId) {
      thumb.classList.add('selected');
    } else {
      thumb.classList.remove('selected');
    }
  });

  // Find asset data
  const asset = collectionAssets.find(a => a.id === assetId);
  if (!asset) {
    ErrorHandler.showError('Asset not found');
    return;
  }

  // Hide placeholder and show loading
  editorPlaceholder.style.display = 'none';

  // Store asset info
  storyData.assetId = asset.id;
  storyData.assetS3Url = asset.file_path;

  // Check if asset has existing story data
  if (asset.story) {
    // Load existing story without making API calls
    loadExistingStory(asset, asset.story);
  } else {
    // Generate new story with AI analysis and background generation
    await analyzeAsset(asset.id, asset.file_path);
  }
}

// Rename collection
async function renameCollection() {
  if (!currentCollection) return;

  // eslint-disable-next-line no-undef
  const newName = prompt('Enter new collection name:', currentCollection.name);
  if (!newName || newName.trim() === '' || newName === currentCollection.name) {
    return;
  }

  try {
    const response = await fetch(`/api/collections/${currentCollection.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ name: newName.trim() }),
    });

    if (!response.ok) {
      throw new Error('Failed to rename collection');
    }

    const updatedCollection = await response.json();
    currentCollection = updatedCollection;
    collectionNameElement.textContent = updatedCollection.name;

    ErrorHandler.showSuccess('Collection renamed successfully!');
  } catch (error) {
    console.error('Error renaming collection:', error);
    ErrorHandler.showError('Failed to rename collection');
  }
}

// File validation
function validateFile(file) {
  // Check file type
  if (!ALLOWED_FILE_TYPES.includes(file.type)) {
    return `Invalid file type. Please upload PNG, JPG, JPEG, or SVG files only.`;
  }

  // Check file extension (additional validation)
  const fileName = file.name.toLowerCase();
  const hasValidExtension = ALLOWED_EXTENSIONS.some(ext => fileName.endsWith(ext));
  if (!hasValidExtension) {
    return `Invalid file extension. Please upload files with ${ALLOWED_EXTENSIONS.join(', ')} extensions.`;
  }

  // Check file size
  if (file.size > MAX_FILE_SIZE) {
    const sizeMB = (file.size / (1024 * 1024)).toFixed(2);
    return `File size (${sizeMB}MB) exceeds the maximum allowed size of 10MB.`;
  }

  return null; // No errors
}

// Show AI error message
function showAIError(message) {
  aiErrorMessage.textContent = message;
  aiErrorMessage.style.display = 'block';
}

// Show background generation error message
function showBGError(message, showRetryButton = false) {
  bgErrorMessage.innerHTML = message;

  // Add retry button if requested (for retryable errors like S3 upload failures)
  if (showRetryButton) {
    const retryButton = document.createElement('button');
    retryButton.className = 'retry-button';
    retryButton.textContent = 'Retry';
    retryButton.style.marginLeft = '10px';
    retryButton.addEventListener('click', async () => {
      // Clear error message on retry
      bgErrorMessage.style.display = 'none';

      // Re-trigger background generation with current description
      const assetDescription = aiDescriptionView.value || assetDescriptionTextarea.value;
      if (assetDescription && storyData.assetS3Url) {
        await generateBackground(assetDescription, storyData.assetS3Url);
      }
    });
    bgErrorMessage.appendChild(retryButton);
  }

  bgErrorMessage.style.display = 'block';
}

// Initialize canvas editor
function initializeCanvas() {
  if (!canvasEditor) {
    canvasEditor = new CanvasEditor('storyCanvas');
  }
}

// Save story to database
async function saveStory() {
  // Validate required data
  if (!storyData.assetId || !storyData.backgroundS3Key) {
    console.warn('Cannot save story: missing assetId or backgroundS3Key');
    return false;
  }

  try {
    // Collect text config from canvas editor
    const textConfig = canvasEditor ? {
      font: canvasEditor.brandFont,
      color: canvasEditor.brandColor,
      positions: {
        title: { y: canvasEditor.SAFE_ZONE_TOP + 40 },
        description: { y: canvasEditor.CANVAS_HEIGHT / 2 },
        cta: { y: canvasEditor.SAFE_ZONE_BOTTOM - 120 }
      }
    } : null;

    // Prepare request body
    const requestBody = {
      assetId: storyData.assetId,
      backgroundS3Key: storyData.backgroundS3Key,
      title: titleInput.value || null,
      description: descriptionInput.value || null,
      ctaText: ctaInput.value || null,
      textConfig: textConfig
    };

    const response = await fetch('/api/stories', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(requestBody),
    });

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(errorData.message || 'Failed to save story');
    }

    const { storyId } = await response.json();
    console.log('Story saved successfully with ID:', storyId);

    // Store story ID for future updates (e.g., background regeneration)
    storyData.storyId = storyId;

    // Update download all button state (non-blocking)
    updateDownloadAllButtonState().catch(err => {
      console.warn('Failed to update download button state:', err);
    });

    return true;
  } catch (error) {
    console.warn('Failed to save story (non-blocking):', error);
    return false;
  }
}

// Fetch brand assets from API
async function fetchBrandAssets() {
  try {
    const response = await fetch('/api/brand/assets');
    if (!response.ok) {
      throw new Error('Failed to fetch brand assets');
    }
    brandAssets = await response.json();
    populateBrandSelectors();
  } catch (error) {
    console.error('Failed to fetch brand assets:', error);
    ErrorHandler.showError('Failed to load brand assets. Please refresh the page.');
  }
}

// Populate brand asset selectors
function populateBrandSelectors() {
  // Populate font selector
  fontSelector.innerHTML = '';
  brandAssets.fonts.forEach((font, index) => {
    const option = document.createElement('option');
    option.value = font.value;
    option.textContent = font.name;
    // Default to DM Sans (first option)
    if (index === 0) {
      option.selected = true;
    }
    fontSelector.appendChild(option);
  });

  // Populate color picker with swatches
  colorPicker.innerHTML = '';
  brandAssets.colors.forEach((color, index) => {
    const swatch = document.createElement('div');
    swatch.className = 'color-swatch';
    swatch.style.backgroundColor = color.value;
    swatch.setAttribute('data-color-value', color.value);
    swatch.setAttribute('data-color-name', color.name);
    swatch.setAttribute('title', color.name);
    // Default to Teal (first color)
    if (index === 0) {
      swatch.classList.add('selected');
    }
    swatch.addEventListener('click', () => {
      selectColor(color.value);
    });
    colorPicker.appendChild(swatch);
  });

  // Populate logo selector
  logoSelector.innerHTML = '<option value="">None</option>';
  brandAssets.logos.forEach((logo) => {
    const option = document.createElement('option');
    option.value = logo.filePath;
    option.textContent = logo.name;
    logoSelector.appendChild(option);
  });
}

// Handle color selection
function selectColor(colorValue) {
  // Update selected state
  const swatches = colorPicker.querySelectorAll('.color-swatch');
  swatches.forEach(swatch => {
    if (swatch.getAttribute('data-color-value') === colorValue) {
      swatch.classList.add('selected');
    } else {
      swatch.classList.remove('selected');
    }
  });

  // Update canvas
  if (canvasEditor) {
    canvasEditor.updateColor(colorValue);
  }
}

// Debounced text input handler
function handleTextInput(type, text) {
  if (textInputDebounceTimer) {
    clearTimeout(textInputDebounceTimer);
  }

  textInputDebounceTimer = setTimeout(async () => {
    // Update canvas
    if (canvasEditor) {
      canvasEditor.updateText(type, text);
    }

    // Save text changes to database if story exists
    if (storyData.storyId) {
      try {
        const response = await fetch(`/api/stories/${storyData.storyId}/text`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            title: titleInput.value || null,
            description: descriptionInput.value || null,
            ctaText: ctaInput.value || null,
          }),
        });

        if (!response.ok) {
          console.warn('Failed to update story text:', response.statusText);
        }
      } catch (error) {
        console.warn('Failed to save text changes (non-blocking):', error);
      }
    }
  }, 300); // 300ms debounce
}

// Update character count for AI description
function updateAIDescriptionCharCount() {
  const currentLength = aiDescriptionView.value.length;
  aiDescriptionCharCount.textContent = currentLength;
}

// Debounced AI description input handler
function handleAIDescriptionInput() {
  // Update character count immediately
  updateAIDescriptionCharCount();

  // Debounce the actual update (if any processing is needed in future)
  if (aiDescriptionDebounceTimer) {
    clearTimeout(aiDescriptionDebounceTimer);
  }

  aiDescriptionDebounceTimer = setTimeout(() => {
    // Description changes don't automatically regenerate background
    // User must click "Regenerate Background" button to apply changes
    console.log('AI description updated:', aiDescriptionView.value);
  }, 300); // 300ms debounce
}

// Update progress bar
function updateProgress(percentage) {
  const progressBarElement = document.getElementById('progressBar');
  const progressPercentageElement = document.getElementById('progressPercentage');

  if (progressBarElement && progressPercentageElement) {
    progressBarElement.style.width = `${percentage}%`;
    progressPercentageElement.textContent = `${percentage}%`;
  }
}

// Show canvas section
function showCanvas(assetS3Url, backgroundS3Url) {
  console.log('[showCanvas] Starting canvas initialization');
  console.log('[showCanvas] Asset URL:', assetS3Url);
  console.log('[showCanvas] Background URL:', backgroundS3Url);

  // Get progress bar elements
  const canvasLoadingProgress = document.getElementById('canvasLoadingProgress');

  try {
    // Show progress bar at 0%
    if (canvasLoadingProgress) {
      canvasLoadingProgress.style.display = 'block';
      updateProgress(0);
    }

    initializeCanvas();
    console.log('[showCanvas] Canvas initialized successfully');

    // Apply default brand settings
    const defaultFont = brandAssets.fonts[0]?.value || 'DM Sans';
    const defaultColor = brandAssets.colors[0]?.value || '#00C1A2';
    console.log('[showCanvas] Applying brand settings:', { defaultFont, defaultColor });

    canvasEditor.updateFont(defaultFont);
    canvasEditor.updateColor(defaultColor);

    // Load images into canvas with progress tracking
    console.log('[showCanvas] Starting image loading with progress tracking');

    // Track loading progress
    let assetsLoaded = 0;
    const totalAssets = 2; // asset + background

    // Load asset image
    const assetPromise = canvasEditor.loadAsset(assetS3Url).then(() => {
      assetsLoaded++;
      const progress = Math.round((assetsLoaded / totalAssets) * 100);
      updateProgress(progress);
      console.log('[showCanvas] Asset loaded, progress:', progress + '%');
    });

    // Load background image
    const backgroundPromise = canvasEditor.loadBackground(backgroundS3Url).then(() => {
      assetsLoaded++;
      const progress = Math.round((assetsLoaded / totalAssets) * 100);
      updateProgress(progress);
      console.log('[showCanvas] Background loaded, progress:', progress + '%');
    });

    Promise.all([assetPromise, backgroundPromise])
      .then(() => {
        console.log('[showCanvas] All images loaded successfully');
        console.log('[showCanvas] Calling canvas render()');

        canvasEditor.render();
        console.log('[showCanvas] Canvas rendered successfully');

        // Hide progress bar after successful render
        if (canvasLoadingProgress) {
          canvasLoadingProgress.style.display = 'none';
        }

        console.log('[showCanvas] Setting canvasSection display to block');
        canvasSection.style.display = 'block';
        console.log('[showCanvas] Canvas section is now visible');

        // Enable export buttons once canvas is loaded
        exportStoryBtn.disabled = false;
        exportBtn.disabled = false;
        console.log('[showCanvas] Export buttons enabled');
      })
      .catch(error => {
        console.error('[showCanvas] Promise.all rejected with error:', error);
        console.error('[showCanvas] Error details:', {
          message: error.message,
          stack: error.stack,
          assetUrl: assetS3Url,
          backgroundUrl: backgroundS3Url
        });

        // Hide progress bar on error
        if (canvasLoadingProgress) {
          canvasLoadingProgress.style.display = 'none';
        }

        ErrorHandler.handleCanvasError(error);
      });
  } catch (error) {
    console.error('[showCanvas] Synchronous error during canvas initialization:', error);
    console.error('[showCanvas] Error details:', {
      message: error.message,
      stack: error.stack
    });

    // Hide progress bar on error
    if (canvasLoadingProgress) {
      canvasLoadingProgress.style.display = 'none';
    }

    ErrorHandler.handleCanvasError(error);
  }
}

// Generate background using AI
async function generateBackground(assetDescription, assetS3Url) {
  try {
    LoadingOverlay.showLoading('Generating background...');
    bgErrorMessage.style.display = 'none';
    bgSuccessSection.style.display = 'none';

    const response = await fetch('/api/ai/generate-background', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        assetDescription: assetDescription,
      }),
    });

    LoadingOverlay.hideLoading();

    if (!response.ok) {
      const errorData = await response.json();
      const error = new Error(errorData.message || 'Failed to generate background');
      ErrorHandler.handleAIError(error, response);

      // Check if this is a retryable storage error
      const isRetryable = errorData.retryable === true;
      showBGError('Failed to generate background. ', isRetryable);

      console.error('Background generation error:', {
        status: response.status,
        message: errorData.message,
        error: errorData.error,
      });
      return null;
    }

    const { backgroundS3Url, backgroundS3Key, generatedPrompt } = await response.json();

    // Store background S3 key for story saving
    storyData.backgroundS3Key = backgroundS3Key;

    // Populate background prompt view
    if (generatedPrompt) {
      backgroundPromptView.value = generatedPrompt;
    }

    // Show success section
    bgSuccessSection.style.display = 'block';

    // Show canvas with asset and background
    showCanvas(assetS3Url, backgroundS3Url);

    // Enable regenerate button
    regenerateBackgroundBtn.disabled = false;

    // Store background data for later use
    return { backgroundS3Url, backgroundS3Key, generatedPrompt };

  } catch (error) {
    LoadingOverlay.hideLoading();
    ErrorHandler.handleAIError(error);

    showBGError('Failed to generate background. Please try again.', false);

    console.error('Background generation error:', error);
    return null;
  }
}

// Load existing story data without making API calls
function loadExistingStory(asset, story) {
  console.log('[loadExistingStory] Loading existing story for asset:', asset.id);

  // Update storyData object with existing story information
  storyData.storyId = story.id;
  storyData.backgroundS3Key = story.background_s3_url; // Store URL in backgroundS3Key field

  // Populate editor fields with story data
  titleInput.value = story.title || '';
  descriptionInput.value = story.description || '';
  ctaInput.value = story.cta_text || '';

  // Populate AI description view with the original AI description
  if (story.description) {
    aiDescriptionView.value = story.description;
    updateAIDescriptionCharCount();
  }

  // Show description section with existing data
  descriptionSection.style.display = 'block';
  assetDescriptionTextarea.value = asset.ai_description || story.description || '';

  // Populate background prompt view if available
  if (story.background_prompt) {
    backgroundPromptView.value = story.background_prompt;
  }

  // Show success section for background
  bgSuccessSection.style.display = 'block';

  // Enable regenerate button
  regenerateBackgroundBtn.disabled = false;

  // Render canvas with existing asset and background
  if (story.background_s3_url) {
    showCanvas(asset.file_path, story.background_s3_url);
  }

  // Enable export buttons
  exportStoryBtn.disabled = false;
  exportBtn.disabled = false;

  console.log('[loadExistingStory] Story loaded successfully');
}

// Analyze asset with AI
async function analyzeAsset(assetId, s3Url) {
  try {
    // Store asset S3 URL for regeneration
    storyData.assetS3Url = s3Url;

    LoadingOverlay.showLoading('AI analyzing asset...');
    aiErrorMessage.style.display = 'none';
    descriptionSection.style.display = 'none';

    const response = await fetch('/api/ai/analyze-asset', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        assetId: assetId,
        s3Url: s3Url,
      }),
    });

    LoadingOverlay.hideLoading();

    if (!response.ok) {
      const errorData = await response.json();
      const error = new Error(errorData.message || 'Failed to analyze asset');
      ErrorHandler.handleAIError(error, response);
      showAIError(`You can still enter a description manually below.`);
      // Show description section even on error to allow manual entry
      descriptionSection.style.display = 'block';
      assetDescriptionTextarea.value = '';
      console.error('AI analysis error:', {
        status: response.status,
        message: errorData.message,
        error: errorData.error,
      });
      return;
    }

    const { description } = await response.json();

    // Show description section and populate textarea
    descriptionSection.style.display = 'block';
    assetDescriptionTextarea.value = description;

    // Populate AI description in sidebar (for later use)
    aiDescriptionView.value = description;

    // Update character count after setting value
    updateAIDescriptionCharCount();

    // Automatically trigger background generation after AI analysis succeeds
    await generateBackground(description, s3Url);

  } catch (error) {
    LoadingOverlay.hideLoading();
    ErrorHandler.handleAIError(error);
    showAIError(`You can still enter a description manually below.`);
    // Show description section even on error to allow manual entry
    descriptionSection.style.display = 'block';
    assetDescriptionTextarea.value = '';
    console.error('AI analysis error:', error);
  }
}

// Upload file with retry logic (for batch processing)
async function uploadFileWithRetry(file, collectionId, maxRetries = 1) {
  let lastError;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      // Step 1: Get pre-signed URL
      const uploadUrlResponse = await fetch('/api/assets/upload-url', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          filename: file.name,
          fileType: file.type,
        }),
      });

      if (!uploadUrlResponse.ok) {
        const errorData = await uploadUrlResponse.json();
        throw new Error(errorData.message || 'Failed to get upload URL');
      }

      const { uploadUrl, s3Key } = await uploadUrlResponse.json();

      // Step 2: Upload file to S3
      const s3Response = await fetch(uploadUrl, {
        method: 'PUT',
        headers: {
          'Content-Type': file.type,
        },
        body: file,
      });

      if (!s3Response.ok) {
        throw new Error('Failed to upload file to S3');
      }

      // Step 3: Record asset in database with status
      const s3Url = uploadUrl.split('?')[0];

      const recordResponse = await fetch('/api/assets', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          s3Key: s3Key,
          s3Url: s3Url,
          filename: file.name,
          fileType: file.type,
          collectionId: collectionId,
          status: 'completed',
        }),
      });

      if (!recordResponse.ok) {
        const errorData = await recordResponse.json();
        throw new Error(errorData.message || 'Failed to record asset');
      }

      const { assetId } = await recordResponse.json();

      // Success - return result
      return { assetId, s3Url };

    } catch (error) {
      lastError = error;
      console.error(`Upload attempt ${attempt + 1} failed for ${file.name}:`, error);

      // If this was the last retry, break
      if (attempt === maxRetries) {
        break;
      }

      // Wait briefly before retry
      await new Promise(resolve => setTimeout(resolve, 1000));
    }
  }

  // All retries failed - throw error
  throw lastError || new Error('Upload failed after retries');
}

// Upload file to S3 and record asset
async function uploadFile(file) {
  try {
    LoadingOverlay.showLoading('Uploading asset...');
    errorMessage.style.display = 'none';

    // Step 1: Get pre-signed URL
    const uploadUrlResponse = await fetch('/api/assets/upload-url', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        filename: file.name,
        fileType: file.type,
      }),
    });

    if (!uploadUrlResponse.ok) {
      const errorData = await uploadUrlResponse.json();
      const error = new Error(errorData.message || 'Failed to get upload URL');
      LoadingOverlay.hideLoading();
      ErrorHandler.handleUploadError(error, uploadUrlResponse);
      console.error('Upload URL error:', {
        status: uploadUrlResponse.status,
        message: errorData.message,
        error: errorData.error,
      });
      return;
    }

    const { uploadUrl, s3Key } = await uploadUrlResponse.json();

    // Step 2: Upload file to S3
    const s3Response = await fetch(uploadUrl, {
      method: 'PUT',
      headers: {
        'Content-Type': file.type,
      },
      body: file,
    });

    if (!s3Response.ok) {
      const error = new Error('Failed to upload file to S3');
      LoadingOverlay.hideLoading();
      ErrorHandler.handleUploadError(error, s3Response);
      console.error('S3 upload error:', {
        status: s3Response.status,
        statusText: s3Response.statusText,
      });
      return;
    }

    // Step 3: Record asset in database
    // Construct S3 URL from upload URL (remove query parameters)
    const s3Url = uploadUrl.split('?')[0];

    const recordResponse = await fetch('/api/assets', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        s3Key: s3Key,
        s3Url: s3Url,
        filename: file.name,
        fileType: file.type,
        status: 'completed',
      }),
    });

    if (!recordResponse.ok) {
      const errorData = await recordResponse.json();
      const error = new Error(errorData.message || 'Failed to record asset');
      LoadingOverlay.hideLoading();
      ErrorHandler.handleUploadError(error, recordResponse);
      console.error('Record asset error:', {
        status: recordResponse.status,
        message: errorData.message,
        error: errorData.error,
      });
      return;
    }

    const { assetId } = await recordResponse.json();

    // Store asset ID for story saving
    storyData.assetId = assetId;

    // Step 4: Show success and transition to editor
    LoadingOverlay.hideLoading();
    uploadSection.style.display = 'none';
    editorSection.style.display = 'block';
    document.body.classList.add('editor-mode');
    assetIdElement.textContent = assetId;

    // Step 5: Trigger AI analysis
    await analyzeAsset(assetId, s3Url);

  } catch (error) {
    LoadingOverlay.hideLoading();
    ErrorHandler.handleUploadError(error);
    console.error('Upload error:', error);
  }
}

// Format file size for display
function formatFileSize(bytes) {
  if (bytes === 0) return '0 MB';
  const mb = bytes / (1024 * 1024);
  return mb.toFixed(2) + ' MB';
}

// Generate thumbnail for file preview
function generateThumbnail(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        resolve(e.target.result);
      };
      img.onerror = () => {
        reject(new Error('Failed to load image'));
      };
      img.src = e.target.result;
    };
    reader.onerror = () => {
      reject(new Error('Failed to read file'));
    };
    reader.readAsDataURL(file);
  });
}

// Handle multiple files selection
async function handleMultipleFiles(files) {
  if (!files || files.length === 0) return;

  // Convert FileList to Array
  const fileArray = Array.from(files);

  // Validate each file and store validation results
  const validatedFiles = fileArray.map(file => {
    const error = validateFile(file);
    return {
      file,
      error,
      isValid: !error,
      thumbnail: null
    };
  });

  // Store selected files
  selectedFiles = validatedFiles;

  // Show preview section
  await displayFilePreview();
}

// Handle upload more (append to existing files)
async function handleUploadMore(files) {
  if (!files || files.length === 0) return;

  // Convert FileList to Array
  const fileArray = Array.from(files);

  const errors = [];

  // Process each new file
  for (const file of fileArray) {
    // Check for duplicate filename
    const isDuplicate = selectedFiles.some(f => f.file.name === file.name);
    if (isDuplicate) {
      errors.push(`File already in queue: ${file.name}`);
      continue;
    }

    // Check if adding this file would exceed the limit
    if (selectedFiles.length >= 20) {
      errors.push('Maximum 20 files allowed. Remove some files to add more.');
      break; // Stop processing remaining files
    }

    // Validate file
    const error = validateFile(file);

    if (error) {
      // File is invalid - will be shown in preview errors
      selectedFiles.push({
        file,
        error,
        isValid: false,
        thumbnail: null
      });
    } else {
      // File is valid - add to queue
      selectedFiles.push({
        file,
        error: null,
        isValid: true,
        thumbnail: null
      });
    }
  }

  // Show errors for duplicates and limit exceeded
  if (errors.length > 0) {
    // Display errors in the preview errors section
    const errorDiv = document.createElement('div');
    errorDiv.className = 'upload-more-errors';
    errorDiv.innerHTML = '<strong>Upload More errors:</strong>';
    const errorList = document.createElement('ul');
    errors.forEach(error => {
      const li = document.createElement('li');
      li.textContent = error;
      errorList.appendChild(li);
    });
    errorDiv.appendChild(errorList);

    // Prepend to preview errors section
    previewErrors.insertAdjacentElement('afterbegin', errorDiv);
    previewErrors.style.display = 'block';

    // Auto-hide after 5 seconds
    setTimeout(() => {
      errorDiv.remove();
      // Hide preview errors if no other errors exist
      if (previewErrors.children.length === 0) {
        previewErrors.style.display = 'none';
      }
    }, 5000);
  }

  // Refresh preview grid with updated file list
  await displayFilePreview();
}

// Display file preview with thumbnails
async function displayFilePreview() {
  // Clear previous preview
  filePreviewGrid.innerHTML = '';
  previewErrors.style.display = 'none';
  previewErrors.innerHTML = '';

  // Calculate stats
  const validFiles = selectedFiles.filter(f => f.isValid);
  const totalSize = selectedFiles.reduce((sum, f) => sum + f.file.size, 0);

  // Update stats
  fileCountElement.textContent = `${validFiles.length} file${validFiles.length !== 1 ? 's' : ''}`;
  totalSizeElement.textContent = formatFileSize(totalSize);

  // Show errors if any
  const invalidFiles = selectedFiles.filter(f => !f.isValid);
  if (invalidFiles.length > 0) {
    previewErrors.style.display = 'block';
    const errorList = document.createElement('ul');
    invalidFiles.forEach(({ file, error }) => {
      const li = document.createElement('li');
      li.textContent = `${file.name}: ${error}`;
      errorList.appendChild(li);
    });
    previewErrors.innerHTML = '<strong>Some files are invalid and will not be uploaded:</strong>';
    previewErrors.appendChild(errorList);
  }

  // Generate thumbnails and display preview items
  for (let i = 0; i < selectedFiles.length; i++) {
    const fileData = selectedFiles[i];
    const { file, isValid, error } = fileData;

    // Create preview item
    const previewItem = document.createElement('div');
    previewItem.className = 'file-preview-item';
    if (!isValid) {
      previewItem.classList.add('invalid');
    }

    // Generate thumbnail
    let thumbnailUrl = null;
    if (isValid) {
      try {
        thumbnailUrl = await generateThumbnail(file);
        fileData.thumbnail = thumbnailUrl;
      } catch (err) {
        console.warn('Failed to generate thumbnail for', file.name, err);
      }
    }

    // Create thumbnail element
    const thumbnail = document.createElement('img');
    thumbnail.className = 'file-thumbnail';
    thumbnail.src = thumbnailUrl || 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><rect width="100" height="100" fill="%23f0f0f0"/><text x="50%" y="50%" text-anchor="middle" dy=".3em" fill="%23999" font-size="12">No preview</text></svg>';
    thumbnail.alt = file.name;

    // Create file info
    const fileInfo = document.createElement('div');
    fileInfo.className = 'file-info';

    const fileName = document.createElement('div');
    fileName.className = 'file-name';
    fileName.textContent = file.name;
    fileName.title = file.name;

    const fileSize = document.createElement('div');
    fileSize.className = 'file-size';
    fileSize.textContent = formatFileSize(file.size);

    fileInfo.appendChild(fileName);
    fileInfo.appendChild(fileSize);

    // Add error message if invalid
    if (!isValid) {
      const fileError = document.createElement('div');
      fileError.className = 'file-error';
      fileError.textContent = error;
      fileInfo.appendChild(fileError);
    }

    // Create remove button (only for valid files or to remove invalid files from list)
    const removeBtn = document.createElement('button');
    removeBtn.className = 'remove-file-btn';
    removeBtn.innerHTML = '×';
    removeBtn.title = 'Remove file';
    removeBtn.addEventListener('click', () => {
      removeFileFromPreview(i);
    });

    // Assemble preview item
    previewItem.appendChild(thumbnail);
    previewItem.appendChild(fileInfo);
    previewItem.appendChild(removeBtn);

    filePreviewGrid.appendChild(previewItem);
  }

  // Show preview section and hide drop zone
  dropZone.style.display = 'none';
  filePreviewSection.style.display = 'block';

  // Enable/disable upload button based on valid files
  uploadAllBtn.disabled = validFiles.length === 0;
}

// Remove file from preview
async function removeFileFromPreview(index) {
  selectedFiles.splice(index, 1);

  // If no files left, reset to drop zone
  if (selectedFiles.length === 0) {
    resetToDropZone();
    return;
  }

  // Re-display preview
  await displayFilePreview();
}

// Reset to drop zone view
function resetToDropZone() {
  selectedFiles = [];
  filePreviewSection.style.display = 'none';
  dropZone.style.display = 'block';
  errorMessage.style.display = 'none';
}

// Upload all valid files
async function uploadAllFiles() {
  const validFiles = selectedFiles.filter(f => f.isValid);

  if (validFiles.length === 0) {
    ErrorHandler.showError('No valid files to upload');
    return;
  }

  // Create a collection for this batch
  const collectionName = `Upload ${new Date().toLocaleString('en-US', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  })}`;

  let collectionId;
  try {
    const collectionResponse = await fetch('/api/collections', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ name: collectionName }),
    });

    if (!collectionResponse.ok) {
      throw new Error('Failed to create collection');
    }

    const collectionData = await collectionResponse.json();
    collectionId = collectionData.id;
  } catch (error) {
    ErrorHandler.showError('Failed to create collection for batch upload');
    console.error('Collection creation error:', error);
    return;
  }

  // Hide preview section and show loading with progress
  filePreviewSection.style.display = 'none';
  LoadingOverlay.showLoading('Starting batch upload...');

  // Process files sequentially
  const results = [];
  const totalFiles = validFiles.length;

  for (let i = 0; i < validFiles.length; i++) {
    const file = validFiles[i].file;
    const currentIndex = i + 1;

    // Update progress message
    LoadingOverlay.showLoading(`Processing ${currentIndex} of ${totalFiles} images...`);

    try {
      // Upload with retry logic
      const result = await uploadFileWithRetry(file, collectionId);
      results.push({
        filename: file.name,
        success: true,
        assetId: result.assetId,
      });
    } catch (error) {
      console.error(`Failed to upload ${file.name}:`, error);
      results.push({
        filename: file.name,
        success: false,
        error: error.message,
      });
      // Continue to next file even if this one failed
    }
  }

  // All uploads complete
  LoadingOverlay.hideLoading();

  // Show summary
  const successCount = results.filter(r => r.success).length;
  const failureCount = results.filter(r => !r.success).length;

  if (successCount === 0) {
    ErrorHandler.showError(`All ${failureCount} uploads failed. Please try again.`);
    resetToDropZone();
    return;
  }

  // Show success notification briefly
  if (failureCount > 0) {
    ErrorHandler.showSuccess(`Uploaded ${successCount} of ${totalFiles} images. ${failureCount} failed.`);
  } else {
    ErrorHandler.showSuccess(`Successfully uploaded ${successCount} image${successCount !== 1 ? 's' : ''}!`);
  }

  // Load collection view with uploaded assets
  await loadCollectionAssets(collectionId);
}

// Handle single file selection (legacy support)
// eslint-disable-next-line @typescript-eslint/no-unused-vars
function handleFile(file) {
  if (!file) return;

  // Validate file
  const validationError = validateFile(file);
  if (validationError) {
    ErrorHandler.handleUploadError(validationError);
    return;
  }

  // Upload file
  uploadFile(file);
}

// Event listeners
dropZone.addEventListener('click', () => {
  fileInput.click();
});

fileInput.addEventListener('change', async (e) => {
  const files = e.target.files;

  // Always use multi-upload flow for consistency
  if (files.length > 0) {
    // Check if we're in "Upload More" mode (preview section is visible)
    const isUploadMore = filePreviewSection.style.display === 'block';

    if (isUploadMore) {
      // Append to existing selectedFiles with validation
      await handleUploadMore(files);
    } else {
      // Initial selection - replace selectedFiles
      await handleMultipleFiles(files);
    }
  }

  // Reset input to allow selecting the same files again
  e.target.value = '';
});

// Drag and drop event listeners
dropZone.addEventListener('dragover', (e) => {
  e.preventDefault();
  e.stopPropagation();
  dropZone.classList.add('drag-over');
});

dropZone.addEventListener('dragleave', (e) => {
  e.preventDefault();
  e.stopPropagation();
  dropZone.classList.remove('drag-over');
});

dropZone.addEventListener('drop', async (e) => {
  e.preventDefault();
  e.stopPropagation();
  dropZone.classList.remove('drag-over');

  const files = e.dataTransfer.files;

  // Always use multi-upload flow for consistency
  if (files.length > 0) {
    await handleMultipleFiles(files);
  }
});

// Text input event listeners with debouncing
titleInput.addEventListener('input', (e) => {
  handleTextInput('title', e.target.value);
});

descriptionInput.addEventListener('input', (e) => {
  handleTextInput('description', e.target.value);
});

ctaInput.addEventListener('input', (e) => {
  handleTextInput('cta', e.target.value);
});

// AI description input event listener
aiDescriptionView.addEventListener('input', () => {
  handleAIDescriptionInput();
});

// Safe zone toggle
showSafeZonesCheckbox.addEventListener('change', (e) => {
  if (e.target.checked) {
    safeZoneGuides.classList.remove('hidden');
  } else {
    safeZoneGuides.classList.add('hidden');
  }
});

// Font selector
fontSelector.addEventListener('change', (e) => {
  if (canvasEditor) {
    canvasEditor.updateFont(e.target.value);
  }
});

// Logo selector
logoSelector.addEventListener('change', (e) => {
  if (canvasEditor) {
    canvasEditor.updateLogo(e.target.value);
  }
});

// Rename collection button
renameCollectionBtn.addEventListener('click', () => {
  renameCollection();
});

// Download all stories as ZIP button
downloadAllBtn.addEventListener('click', async () => {
  if (!currentCollection) {
    ErrorHandler.showError('No collection selected');
    return;
  }

  try {
    // Show loading state
    LoadingOverlay.showLoading('Preparing ZIP download...');
    downloadAllBtn.disabled = true;

    // Download ZIP directly from server
    LoadingOverlay.showLoading('Preparing download...');

    // Create a temporary anchor to trigger download
    const anchor = document.createElement('a');
    anchor.href = `/api/collections/${currentCollection.id}/download`;
    anchor.download = `${currentCollection.name}-${Date.now()}.zip`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);

    // Hide loading and restore button state
    setTimeout(() => {
      LoadingOverlay.hideLoading();
      downloadAllBtn.disabled = false;
      ErrorHandler.showSuccess('Download started successfully');
    }, 500);
  } catch (error) {
    // Hide loading and restore button state on error
    LoadingOverlay.hideLoading();
    downloadAllBtn.disabled = false;

    ErrorHandler.showError(error.message || 'Failed to download stories');
    console.error('Download all error:', error);
  }
});

// Upload another asset button
uploadAnotherBtn.addEventListener('click', () => {
  uploadSection.style.display = 'block';
  editorSection.style.display = 'none';
  document.body.classList.remove('editor-mode');

  // Reset collection state
  currentCollection = null;
  collectionAssets = [];
  selectedAssetId = null;
  collectionNameElement.textContent = 'Instagram Story Generator';
  renameCollectionBtn.style.display = 'none';
  downloadAllBtn.style.display = 'none';
  thumbnailGrid.innerHTML = '';
  assetCountElement.textContent = '0 images';

  // Show placeholder
  editorPlaceholder.style.display = 'flex';
  // Reset editor section state
  aiLoadingMessage.style.display = 'none';
  aiErrorMessage.style.display = 'none';
  descriptionSection.style.display = 'none';
  assetDescriptionTextarea.value = '';
  bgLoadingMessage.style.display = 'none';
  bgErrorMessage.style.display = 'none';
  bgSuccessSection.style.display = 'none';
  canvasSection.style.display = 'none';
  // Hide progress bar
  const canvasLoadingProgress = document.getElementById('canvasLoadingProgress');
  if (canvasLoadingProgress) {
    canvasLoadingProgress.style.display = 'none';
  }
  // Reset safe zone checkbox
  showSafeZonesCheckbox.checked = true;
  safeZoneGuides.classList.remove('hidden');
  // Reset sidebar inputs
  aiDescriptionView.value = '';
  aiDescriptionCharCount.textContent = '0';
  customPromptInput.value = '';
  backgroundPromptView.value = '';
  titleInput.value = '';
  descriptionInput.value = '';
  ctaInput.value = '';
  // Reset brand selectors to defaults
  if (brandAssets.fonts.length > 0) {
    fontSelector.value = brandAssets.fonts[0].value;
  }
  if (brandAssets.colors.length > 0) {
    selectColor(brandAssets.colors[0].value);
  }
  logoSelector.value = '';
  // Reset export buttons
  exportStoryBtn.textContent = 'Export Story';
  exportStoryBtn.disabled = true;
  exportBtn.textContent = 'Download IG Story';
  exportBtn.disabled = true;
  // Reset story data
  storyData.assetId = null;
  storyData.backgroundS3Key = null;
  storyData.assetS3Url = null;
  storyData.storyId = null;
  // Reset regenerate button
  regenerateBackgroundBtn.textContent = 'Regenerate Background';
  regenerateBackgroundBtn.disabled = true;
  // Clear debounce timers
  if (textInputDebounceTimer) {
    clearTimeout(textInputDebounceTimer);
    textInputDebounceTimer = null;
  }
  if (aiDescriptionDebounceTimer) {
    clearTimeout(aiDescriptionDebounceTimer);
    aiDescriptionDebounceTimer = null;
  }
  // Clean up canvas editor
  if (canvasEditor) {
    canvasEditor.destroy();
    canvasEditor = null;
  }
});

// Prevent default drag behavior on the entire document
['dragenter', 'dragover', 'dragleave', 'drop'].forEach(eventName => {
  document.body.addEventListener(eventName, (e) => {
    e.preventDefault();
    e.stopPropagation();
  });
});

// Export Story button - exports without regeneration
exportStoryBtn.addEventListener('click', async () => {
  if (!canvasEditor || !canvasEditor.canvas) {
    ErrorHandler.handleExportError('No canvas available to export');
    return;
  }

  try {
    // Show loading state
    LoadingOverlay.showLoading('Preparing download...');
    exportStoryBtn.disabled = true;

    // Generate filename: [collection-name]-[asset-id].png
    let filename = 'instagram-story.png';
    if (currentCollection && storyData.assetId) {
      // Sanitize collection name for filename (replace spaces and special chars with dashes)
      const sanitizedCollectionName = currentCollection.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, ''); // Remove leading/trailing dashes
      filename = `${sanitizedCollectionName}-${storyData.assetId}.png`;
    }

    // Export and download
    await exportManager.exportAndDownload(canvasEditor.canvas, filename);

    // Hide loading and restore button state
    LoadingOverlay.hideLoading();
    exportStoryBtn.disabled = false;

    // Show success message with download link
    ErrorHandler.showSuccess(`Story exported successfully as ${filename}!`);
  } catch (error) {
    // Hide loading and restore button state on error
    LoadingOverlay.hideLoading();
    exportStoryBtn.disabled = false;

    ErrorHandler.handleExportError(error);
    console.error('Export error:', error);
  }
});

// Export button
exportBtn.addEventListener('click', async () => {
  if (!canvasEditor || !canvasEditor.canvas) {
    ErrorHandler.handleExportError('No canvas available to export');
    return;
  }

  try {
    // Show loading state
    LoadingOverlay.showLoading('Preparing download...');
    exportBtn.disabled = true;

    // Save story before export (non-blocking)
    await saveStory();

    // Generate filename with timestamp
    const timestamp = new Date().toISOString().slice(0, 19).replace(/[:-]/g, '');
    const filename = `instagram-story-${timestamp}.png`;

    // Export and download
    await exportManager.exportAndDownload(canvasEditor.canvas, filename);

    // Hide loading and restore button state
    LoadingOverlay.hideLoading();
    exportBtn.disabled = false;

    // Show success message
    ErrorHandler.showSuccess('Story downloaded successfully!');
  } catch (error) {
    // Hide loading and restore button state on error
    LoadingOverlay.hideLoading();
    exportBtn.disabled = false;

    ErrorHandler.handleExportError(error);
    console.error('Export error:', error);
  }
});

// Regenerate background button
regenerateBackgroundBtn.addEventListener('click', async () => {
  // Read values from textareas
  const assetDescription = aiDescriptionView.value;
  const customPrompt = customPromptInput.value.trim();

  if (!assetDescription) {
    ErrorHandler.handleAIError('Asset description is required to regenerate background');
    return;
  }

  if (!storyData.assetS3Url) {
    ErrorHandler.handleUploadError('Asset URL not found. Please upload an asset first.');
    return;
  }

  try {
    // Show loading state
    LoadingOverlay.showLoading('Regenerating background...');
    regenerateBackgroundBtn.disabled = true;

    // Hide previous success/error messages (clear on retry)
    bgErrorMessage.style.display = 'none';
    bgSuccessSection.style.display = 'none';

    // Hide progress bar if visible
    const canvasLoadingProgress = document.getElementById('canvasLoadingProgress');
    if (canvasLoadingProgress) {
      canvasLoadingProgress.style.display = 'none';
    }

    // Call API to generate new background with optional custom prompt
    const response = await fetch('/api/ai/generate-background', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        assetDescription: assetDescription,
        prompt: customPrompt || undefined,
      }),
    });

    if (!response.ok) {
      const errorData = await response.json();
      const error = new Error(errorData.message || 'Failed to regenerate background');

      // Hide loading and restore button state
      LoadingOverlay.hideLoading();
      regenerateBackgroundBtn.disabled = false;

      ErrorHandler.handleAIError(error, response);

      // Check if this is a retryable storage error
      const isRetryable = errorData.retryable === true;
      showBGError('Failed to regenerate background. ', isRetryable);

      console.error('Background regeneration error:', {
        status: response.status,
        message: errorData.message,
        error: errorData.error,
      });
      return;
    }

    const { backgroundS3Url, backgroundS3Key, generatedPrompt } = await response.json();

    // Update stored background S3 key
    storyData.backgroundS3Key = backgroundS3Key;

    // Update background prompt view with new prompt
    if (generatedPrompt) {
      backgroundPromptView.value = generatedPrompt;
    }

    // Update story background_s3_url if story exists
    if (storyData.storyId) {
      try {
        const updateResponse = await fetch(`/api/stories/${storyData.storyId}/background`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            backgroundS3Url: backgroundS3Url,
          }),
        });

        if (!updateResponse.ok) {
          console.warn('Failed to update story background URL (non-blocking):', await updateResponse.text());
        } else {
          console.log('Story background URL updated successfully');
        }
      } catch (updateError) {
        console.warn('Failed to update story background URL (non-blocking):', updateError);
      }
    }

    // Show success section
    bgSuccessSection.style.display = 'block';

    // Update canvas with new background
    if (canvasEditor) {
      await canvasEditor.loadBackground(backgroundS3Url);
      canvasEditor.render();
    }

    // Hide loading and restore button state
    LoadingOverlay.hideLoading();
    regenerateBackgroundBtn.disabled = false;

    ErrorHandler.showSuccess('Background regenerated successfully!');
  } catch (error) {
    // Hide loading and restore button state on error
    LoadingOverlay.hideLoading();
    regenerateBackgroundBtn.disabled = false;

    ErrorHandler.handleAIError(error);

    showBGError('Failed to regenerate background. Please try again.', false);

    console.error('Background regeneration error:', error);
  }
});

// Upload all button
uploadAllBtn.addEventListener('click', async () => {
  await uploadAllFiles();
});

// Upload more button
uploadMoreBtn.addEventListener('click', () => {
  fileInput.click();
});

// Cancel upload button
cancelUploadBtn.addEventListener('click', () => {
  resetToDropZone();
});

// Debounce timer for default text inputs
let defaultTextDebounceTimer = null;
let customDateLabelDebounceTimer = null;

// Update collection default text (debounced)
function updateDefaultText() {
  if (!currentCollection) return;

  if (defaultTextDebounceTimer) {
    clearTimeout(defaultTextDebounceTimer);
  }

  defaultTextDebounceTimer = setTimeout(async () => {
    try {
      const response = await fetch(`/api/collections/${currentCollection.id}/default-text`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          defaultTitle: defaultTitleInput.value.trim() || null,
          defaultDescription: defaultDescriptionInput.value.trim() || null,
          defaultCta: defaultCtaInput.value.trim() || null,
        }),
      });

      if (!response.ok) {
        throw new Error('Failed to update default text');
      }

      const updatedCollection = await response.json();
      currentCollection = updatedCollection;
    } catch (error) {
      console.error('Error updating default text:', error);
    }
  }, 500);
}

// Apply default text to all stories in collection
async function applyDefaultsToAllStories() {
  if (!currentCollection) return;

  try {
    LoadingOverlay.show('Applying default text to all stories...');

    const response = await fetch(`/api/collections/${currentCollection.id}/apply-defaults`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
    });

    if (!response.ok) {
      throw new Error('Failed to apply default text');
    }

    const result = await response.json();

    // Reload collection assets to get updated story data from database
    await loadCollectionAssets(currentCollection.id);

    // Re-select current asset to refresh canvas with updated text
    if (selectedAssetId) {
      selectAsset(selectedAssetId);
    }

    LoadingOverlay.hide();

    // Show success message with count
    const count = result.updatedCount || collectionAssets.length;
    errorMessage.textContent = `Applied default text to ${count} ${count === 1 ? 'story' : 'stories'}`;
    errorMessage.style.display = 'block';
    errorMessage.style.backgroundColor = '#10b981';
    errorMessage.style.color = 'white';

    setTimeout(() => {
      errorMessage.style.display = 'none';
      errorMessage.style.backgroundColor = '';
      errorMessage.style.color = '';
    }, 3000);
  } catch (error) {
    LoadingOverlay.hide();
    console.error('Error applying default text:', error);
    ErrorHandler.showError('Failed to apply default text to stories');
  }
}

// Default text input event listeners
defaultTitleInput.addEventListener('input', updateDefaultText);
defaultDescriptionInput.addEventListener('input', updateDefaultText);
defaultCtaInput.addEventListener('input', updateDefaultText);

// Apply defaults button
applyDefaultsBtn.addEventListener('click', async () => {
  await applyDefaultsToAllStories();
});

// Update collection custom date label (debounced)
function updateCustomDateLabel() {
  if (!currentCollection) return;

  if (customDateLabelDebounceTimer) {
    clearTimeout(customDateLabelDebounceTimer);
  }

  customDateLabelDebounceTimer = setTimeout(async () => {
    try {
      const response = await fetch(`/api/collections/${currentCollection.id}/custom-date-label`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          customDateLabel: customDateLabelInput.value.trim() || null,
        }),
      });

      if (!response.ok) {
        throw new Error('Failed to update custom date label');
      }

      const updatedCollection = await response.json();
      currentCollection = updatedCollection;

      // Update display
      updateCustomDateLabelDisplay();
    } catch (error) {
      console.error('Error updating custom date label:', error);
    }
  }, 500);
}

// Custom date label input event listener
customDateLabelInput.addEventListener('input', updateCustomDateLabel);

// ============================================
// History View Logic
// ============================================

// History state
const historyState = {
  currentPage: 1,
  limit: 20,
  searchQuery: '',
  hasMore: false,
  isLoading: false,
  showArchived: false,
};

// Debounce timer for search
let historySearchDebounceTimer = null;

// Switch to upload tab
function showUploadTab() {
  uploadTab.classList.add('active');
  historyTab.classList.remove('active');
  uploadSection.style.display = 'block';
  historySection.style.display = 'none';
  editorSection.style.display = 'none';
}

// Switch to history tab
function showHistoryTab() {
  uploadTab.classList.remove('active');
  historyTab.classList.add('active');
  uploadSection.style.display = 'none';
  historySection.style.display = 'block';
  editorSection.style.display = 'none';

  // Load collections when switching to history tab
  if (historyState.currentPage === 1 && !historyState.isLoading) {
    loadCollectionsHistory();
  }
}

// Load collections history from API
async function loadCollectionsHistory(append = false) {
  if (historyState.isLoading) return;

  try {
    historyState.isLoading = true;

    // Show loading state
    if (!append) {
      historyLoadingMessage.style.display = 'flex';
      collectionsGrid.innerHTML = '';
      emptyState.style.display = 'none';
      historyErrorMessage.style.display = 'none';
    }

    // Build query params
    // eslint-disable-next-line no-undef
    const params = new URLSearchParams({
      page: historyState.currentPage.toString(),
      limit: historyState.limit.toString(),
    });

    if (historyState.searchQuery) {
      params.append('search', historyState.searchQuery);
    }

    if (historyState.showArchived) {
      params.append('archived', 'true');
    }

    const response = await fetch(`/api/collections?${params}`);

    if (!response.ok) {
      throw new Error('Failed to load collections');
    }

    const data = await response.json();

    // Hide loading state
    historyLoadingMessage.style.display = 'none';

    // Update state
    historyState.hasMore = data.pagination.hasMore;

    // Render collections
    if (append) {
      renderCollections(data.collections, true);
    } else {
      renderCollections(data.collections, false);
    }

    // Show/hide load more button
    if (historyState.hasMore) {
      loadMoreContainer.style.display = 'flex';
    } else {
      loadMoreContainer.style.display = 'none';
    }

    // Show empty state if no collections
    if (data.collections.length === 0 && !append) {
      emptyState.style.display = 'flex';
      collectionsGrid.style.display = 'none';
    } else {
      emptyState.style.display = 'none';
      collectionsGrid.style.display = 'grid';
    }

  } catch (error) {
    console.error('Error loading collections:', error);
    historyLoadingMessage.style.display = 'none';
    historyErrorMessage.textContent = 'Failed to load collections. Please try again.';
    historyErrorMessage.style.display = 'block';
  } finally {
    historyState.isLoading = false;
  }
}

// Render collections grid
function renderCollections(collections, append = false) {
  if (!append) {
    collectionsGrid.innerHTML = '';
  }

  collections.forEach(collection => {
    const card = createCollectionCard(collection);
    collectionsGrid.appendChild(card);
  });
}

// Create collection card element
function createCollectionCard(collection) {
  const card = document.createElement('div');
  card.className = 'collection-card';
  card.dataset.collectionId = collection.id;

  // Thumbnail
  const thumbnail = document.createElement('div');
  thumbnail.className = 'collection-thumbnail';

  if (collection.thumbnail) {
    const img = document.createElement('img');
    img.src = collection.thumbnail;
    img.alt = collection.name;
    thumbnail.appendChild(img);
  } else {
    thumbnail.classList.add('empty');
    thumbnail.innerHTML = `
      <svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect>
        <circle cx="8.5" cy="8.5" r="1.5"></circle>
        <polyline points="21 15 16 10 5 21"></polyline>
      </svg>
    `;
  }

  // Info section
  const info = document.createElement('div');
  info.className = 'collection-info';

  const name = document.createElement('h3');
  name.className = 'collection-name';
  name.textContent = collection.name;
  name.title = collection.name;

  const meta = document.createElement('div');
  meta.className = 'collection-meta';

  const assetCount = document.createElement('span');
  assetCount.innerHTML = `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect>
      <circle cx="8.5" cy="8.5" r="1.5"></circle>
      <polyline points="21 15 16 10 5 21"></polyline>
    </svg>
    ${collection.asset_count} ${collection.asset_count === 1 ? 'image' : 'images'}
  `;

  const separator = document.createElement('span');
  separator.className = 'separator';
  separator.textContent = '•';

  const date = document.createElement('span');
  const createdDate = new Date(collection.created_at);
  date.textContent = createdDate.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });

  meta.appendChild(assetCount);
  meta.appendChild(separator);
  meta.appendChild(date);

  info.appendChild(name);
  info.appendChild(meta);

  // Custom date label if present
  if (collection.custom_date_label) {
    const customDate = document.createElement('div');
    customDate.className = 'collection-custom-date';
    customDate.textContent = collection.custom_date_label;
    info.appendChild(customDate);
  }

  // Archived badge if collection is archived
  if (collection.archived === 1) {
    const archivedBadge = document.createElement('div');
    archivedBadge.className = 'collection-archived-badge';
    archivedBadge.innerHTML = `
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M21 8v13H3V8"></path>
        <path d="M1 3h22v5H1z"></path>
        <path d="M10 12h4"></path>
      </svg>
      Archived
    `;
    info.appendChild(archivedBadge);
  }

  // Actions
  const actions = document.createElement('div');
  actions.className = 'collection-actions';

  const openBtn = document.createElement('button');
  openBtn.className = 'collection-action-btn';
  openBtn.textContent = 'Open';
  openBtn.addEventListener('click', async (e) => {
    e.stopPropagation();
    await loadCollectionAssets(collection.id);
  });

  actions.appendChild(openBtn);

  // Show Archive or Unarchive button based on archived status
  if (collection.archived === 1) {
    const unarchiveBtn = document.createElement('button');
    unarchiveBtn.className = 'collection-action-btn';
    unarchiveBtn.textContent = 'Unarchive';
    unarchiveBtn.addEventListener('click', async (e) => {
      e.stopPropagation();
      await unarchiveCollection(collection.id);
    });
    actions.appendChild(unarchiveBtn);
  } else {
    const archiveBtn = document.createElement('button');
    archiveBtn.className = 'collection-action-btn danger';
    archiveBtn.textContent = 'Archive';
    archiveBtn.addEventListener('click', async (e) => {
      e.stopPropagation();
      await archiveCollection(collection.id);
    });
    actions.appendChild(archiveBtn);
  }

  // Assemble card
  card.appendChild(thumbnail);
  card.appendChild(info);
  card.appendChild(actions);

  // Click handler for card (same as Open button)
  card.addEventListener('click', async () => {
    await loadCollectionAssets(collection.id);
  });

  return card;
}

// Archive collection
async function archiveCollection(collectionId) {
  // eslint-disable-next-line no-undef
  const confirmed = confirm('Are you sure you want to archive this collection?');
  if (!confirmed) return;

  try {
    const response = await fetch(`/api/collections/${collectionId}/archive`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ archived: true }),
    });

    if (!response.ok) {
      throw new Error('Failed to archive collection');
    }

    // Reload collections list
    historyState.currentPage = 1;
    await loadCollectionsHistory();

    ErrorHandler.showSuccess('Collection archived successfully!');
  } catch (error) {
    console.error('Error archiving collection:', error);
    ErrorHandler.showError('Failed to archive collection');
  }
}

// Unarchive collection
async function unarchiveCollection(collectionId) {
  try {
    const response = await fetch(`/api/collections/${collectionId}/archive`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ archived: false }),
    });

    if (!response.ok) {
      throw new Error('Failed to unarchive collection');
    }

    // Reload collections list
    historyState.currentPage = 1;
    await loadCollectionsHistory();

    ErrorHandler.showSuccess('Collection unarchived successfully!');
  } catch (error) {
    console.error('Error unarchiving collection:', error);
    ErrorHandler.showError('Failed to unarchive collection');
  }
}

// Search collections
function searchCollections() {
  if (historySearchDebounceTimer) {
    clearTimeout(historySearchDebounceTimer);
  }

  historySearchDebounceTimer = setTimeout(() => {
    historyState.searchQuery = historySearch.value.trim();
    historyState.currentPage = 1;
    loadCollectionsHistory();
  }, 300);
}

// Load more collections
async function loadMoreCollections() {
  historyState.currentPage++;
  await loadCollectionsHistory(true);
}

// Tab navigation event listeners
uploadTab.addEventListener('click', showUploadTab);
historyTab.addEventListener('click', showHistoryTab);

// Search input event listener
historySearch.addEventListener('input', searchCollections);

// Show archived checkbox event listener
showArchivedCheckbox.addEventListener('change', () => {
  historyState.showArchived = showArchivedCheckbox.checked;
  historyState.currentPage = 1;
  loadCollectionsHistory();
});

// Load more button event listener
loadMoreBtn.addEventListener('click', loadMoreCollections);

// Load brand assets on page load
fetchBrandAssets();
