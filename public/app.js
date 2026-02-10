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
const errorMessage = document.getElementById('errorMessage');
const assetIdElement = document.getElementById('assetId');
const uploadAnotherBtn = document.getElementById('uploadAnother');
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
const exportBtn = document.getElementById('exportBtn');
const regenerateBackgroundBtn = document.getElementById('regenerateBackgroundBtn');
const aiDescriptionCharCount = document.getElementById('aiDescriptionCharCount');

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
  assetS3Url: null
};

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
function showBGError(message) {
  bgErrorMessage.textContent = message;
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

  textInputDebounceTimer = setTimeout(() => {
    if (canvasEditor) {
      canvasEditor.updateText(type, text);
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

// Show canvas section
function showCanvas(assetS3Url, backgroundS3Url) {
  initializeCanvas();

  // Apply default brand settings
  const defaultFont = brandAssets.fonts[0]?.value || 'DM Sans';
  const defaultColor = brandAssets.colors[0]?.value || '#00C1A2';
  canvasEditor.updateFont(defaultFont);
  canvasEditor.updateColor(defaultColor);

  // Load images into canvas
  Promise.all([
    canvasEditor.loadAsset(assetS3Url),
    canvasEditor.loadBackground(backgroundS3Url)
  ])
    .then(() => {
      canvasEditor.render();
      canvasSection.style.display = 'block';
      // Enable export button once canvas is loaded
      exportBtn.disabled = false;
    })
    .catch(error => {
      console.error('Failed to load images into canvas:', error);
      ErrorHandler.handleCanvasError(error);
    });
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
      throw new Error(errorData.message || 'Failed to generate background');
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
    showBGError(`Click retry to try again.`);
    console.error('Background generation error:', error);
    return null;
  }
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
      throw new Error(errorData.message || 'Failed to analyze asset');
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
      }),
    });

    if (!recordResponse.ok) {
      const errorData = await recordResponse.json();
      throw new Error(errorData.message || 'Failed to record asset');
    }

    const { assetId } = await recordResponse.json();

    // Store asset ID for story saving
    storyData.assetId = assetId;

    // Step 4: Show success and transition to editor
    LoadingOverlay.hideLoading();
    uploadSection.style.display = 'none';
    editorSection.style.display = 'block';
    assetIdElement.textContent = assetId;

    // Step 5: Trigger AI analysis
    await analyzeAsset(assetId, s3Url);

  } catch (error) {
    LoadingOverlay.hideLoading();
    ErrorHandler.handleUploadError(error);
    console.error('Upload error:', error);
  }
}

// Handle file selection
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

fileInput.addEventListener('change', (e) => {
  const file = e.target.files[0];
  handleFile(file);
  // Reset input to allow selecting the same file again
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

dropZone.addEventListener('drop', (e) => {
  e.preventDefault();
  e.stopPropagation();
  dropZone.classList.remove('drag-over');

  const file = e.dataTransfer.files[0];
  handleFile(file);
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

// Upload another asset button
uploadAnotherBtn.addEventListener('click', () => {
  uploadSection.style.display = 'block';
  editorSection.style.display = 'none';
  // Reset editor section state
  aiLoadingMessage.style.display = 'none';
  aiErrorMessage.style.display = 'none';
  descriptionSection.style.display = 'none';
  assetDescriptionTextarea.value = '';
  bgLoadingMessage.style.display = 'none';
  bgErrorMessage.style.display = 'none';
  bgSuccessSection.style.display = 'none';
  canvasSection.style.display = 'none';
  // Reset safe zone checkbox
  showSafeZonesCheckbox.checked = true;
  safeZoneGuides.classList.remove('hidden');
  // Reset sidebar inputs
  aiDescriptionView.value = '';
  aiDescriptionCharCount.textContent = '0';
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
  // Reset export button
  exportBtn.textContent = 'Download IG Story';
  exportBtn.disabled = true;
  // Reset story data
  storyData.assetId = null;
  storyData.backgroundS3Key = null;
  storyData.assetS3Url = null;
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
  const backgroundPrompt = backgroundPromptView.value;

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

    // Hide previous success/error messages
    bgErrorMessage.style.display = 'none';
    bgSuccessSection.style.display = 'none';

    // Call API to generate new background
    const response = await fetch('/api/ai/generate-background', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        assetDescription: assetDescription,
        prompt: backgroundPrompt || undefined,
      }),
    });

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(errorData.message || 'Failed to regenerate background');
    }

    const { backgroundS3Url, backgroundS3Key, generatedPrompt } = await response.json();

    // Update stored background S3 key
    storyData.backgroundS3Key = backgroundS3Key;

    // Update background prompt view with new prompt
    if (generatedPrompt) {
      backgroundPromptView.value = generatedPrompt;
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
    showBGError(`Click retry to try again.`);
    console.error('Background regeneration error:', error);
  }
});

// Load brand assets on page load
fetchBrandAssets();
