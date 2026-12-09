const video = document.getElementById('video');
const canvas = document.getElementById('canvas');
const photoPreview = document.getElementById('photo-preview');
const viewfinder = document.getElementById('viewfinder');
const screenFlash = document.getElementById('screen-flash');
const errorMsg = document.getElementById('error-msg');
const statusToast = document.getElementById('status-toast');

const ratioButtons = document.querySelectorAll('.ratio-btn');
const settingsBtn = document.getElementById('settings-btn');
const closeSettingsBtn = document.getElementById('close-settings-btn');
const settingsPanel = document.getElementById('settings-panel');
const filterChips = document.querySelectorAll('.filter-chip');
const mirrorToggle = document.getElementById('mirror-toggle');

const flashBtn = document.getElementById('flash-btn');
const flashLabel = document.getElementById('flash-label');
const switchBtn = document.getElementById('switch-btn');
const captureBtn = document.getElementById('capture-btn');

const liveControls = document.getElementById('live-controls');
const previewControls = document.getElementById('preview-controls');
const editorPanel = document.getElementById('editor-panel');
const retakeBtn = document.getElementById('retake-btn');
const shareBtn = document.getElementById('share-btn');
const saveBtn = document.getElementById('save-btn');

const brightnessRange = document.getElementById('brightness-range');
const contrastRange = document.getElementById('contrast-range');
const saturationRange = document.getElementById('saturation-range');
const brightnessVal = document.getElementById('brightness-val');
const contrastVal = document.getElementById('contrast-val');
const saturationVal = document.getElementById('saturation-val');
const rotateBtn = document.getElementById('rotate-btn');
const resetEditBtn = document.getElementById('reset-edit-btn');

let stream = null;
let facingMode = 'environment';
let aspectRatio = 'full';
let activeFilter = 'none';
let flashEnabled = false;
let rawCapturedDataUrl = '';
let rotationDeg = 0;

const FILTER_CSS_MAP = {
  none: 'none',
  vivid: 'saturate(1.45) contrast(1.1)',
  bw: 'grayscale(1) contrast(1.15)',
  sepia: 'sepia(0.85) contrast(1.05)',
  cool: 'hue-rotate(18deg) saturate(1.15) brightness(1.03)',
  warm: 'sepia(0.35) saturate(1.3) brightness(1.04)'
};

function showToast(text) {
  statusToast.textContent = text;
  statusToast.classList.remove('hidden');
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => statusToast.classList.add('hidden'), 2200);
}

function showError(text) {
  errorMsg.textContent = text;
  errorMsg.classList.remove('hidden');
}

function updateMirrorClass() {
  const shouldMirror = facingMode === 'user' && mirrorToggle.checked;
  video.classList.toggle('mirrored', shouldMirror);
}

function applyFilterClass() {
  Object.keys(FILTER_CSS_MAP).forEach((name) => {
    video.classList.remove(`filter-${name}`);
    photoPreview.classList.remove(`filter-${name}`);
  });
  video.classList.add(`filter-${activeFilter}`);
  photoPreview.classList.add(`filter-${activeFilter}`);
}

async function applyTorchConstraint(enabled) {
  if (!stream) return false;
  const [track] = stream.getVideoTracks();
  if (!track || typeof track.applyConstraints !== 'function') return false;
  const caps = typeof track.getCapabilities === 'function' ? track.getCapabilities() : {};
  if (!caps.torch) return false;
  try {
    await track.applyConstraints({ advanced: [{ torch: enabled }] });
    return true;
  } catch {
    return false;
  }
}

async function startCamera() {
  if (stream) {
    stream.getTracks().forEach((t) => t.stop());
  }
  errorMsg.classList.add('hidden');

  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: { ideal: facingMode },
        width: { ideal: 1920 },
        height: { ideal: 1080 }
      },
      audio: false
    });
    video.srcObject = stream;
    updateMirrorClass();
    applyFilterClass();
    if (flashEnabled) {
      await applyTorchConstraint(true);
    }
  } catch {
    showError('Camera access failed. Grant permission and open over HTTPS or localhost.');
  }
}

/* Aspect Ratio Switcher */
ratioButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    ratioButtons.forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    aspectRatio = btn.dataset.ratio;

    viewfinder.classList.remove('ratio-full', 'ratio-3-4', 'ratio-16-9');
    if (aspectRatio === 'full') viewfinder.classList.add('ratio-full');
    if (aspectRatio === '3/4') viewfinder.classList.add('ratio-3-4');
    if (aspectRatio === '16/9') viewfinder.classList.add('ratio-16-9');
  });
});

/* Settings & Filters */
settingsBtn.addEventListener('click', () => {
  settingsPanel.classList.toggle('hidden');
});

closeSettingsBtn.addEventListener('click', () => {
  settingsPanel.classList.add('hidden');
});

filterChips.forEach((chip) => {
  chip.addEventListener('click', () => {
    filterChips.forEach((c) => c.classList.remove('active'));
    chip.classList.add('active');
    activeFilter = chip.dataset.filter;
    applyFilterClass();
    if (!photoPreview.classList.contains('hidden')) {
      renderEditedImage();
    }
  });
});

mirrorToggle.addEventListener('change', updateMirrorClass);

/* Flash Toggle (On/Off) */
flashBtn.addEventListener('click', async () => {
  flashEnabled = !flashEnabled;
  flashBtn.classList.toggle('active', flashEnabled);
  flashBtn.setAttribute('aria-pressed', String(flashEnabled));
  flashLabel.textContent = flashEnabled ? 'Flash On' : 'Flash Off';

  const torchApplied = await applyTorchConstraint(flashEnabled);
  if (flashEnabled && !torchApplied) {
    showToast('Flash On (screen flash will fire on capture)');
  } else {
    showToast(flashEnabled ? 'Flash On' : 'Flash Off');
  }
});

/* Flip Camera */
switchBtn.addEventListener('click', () => {
  facingMode = facingMode === 'environment' ? 'user' : 'environment';
  startCamera();
});

/* Crop Source Frame to Selected Aspect Ratio */
function getCroppedDimensions(vw, vh, ratioMode) {
  if (ratioMode === 'full') {
    return { sx: 0, sy: 0, sw: vw, sh: vh };
  }
  const [rw, rh] = ratioMode === '3/4' ? [3, 4] : [16, 9];
  const targetRatio = rw / rh;
  const currentRatio = vw / vh;

  if (currentRatio > targetRatio) {
    const sw = Math.round(vh * targetRatio);
    return { sx: Math.round((vw - sw) / 2), sy: 0, sw, sh: vh };
  }
  const sh = Math.round(vw / targetRatio);
  return { sx: 0, sy: Math.round((vh - sh) / 2), sw: vw, sh };
}

function triggerScreenFlash() {
  screenFlash.classList.remove('hidden');
  setTimeout(() => screenFlash.classList.add('hidden'), 180);
}

/* Capture Photo */
captureBtn.addEventListener('click', async () => {
  if (!stream || !video.videoWidth || !video.videoHeight) return;

  if (flashEnabled) {
    const hasTorch = await applyTorchConstraint(true);
    if (!hasTorch) {
      triggerScreenFlash();
      await new Promise((r) => setTimeout(r, 120));
    }
  }

  const vw = video.videoWidth;
  const vh = video.videoHeight;
  const { sx, sy, sw, sh } = getCroppedDimensions(vw, vh, aspectRatio);

  const tempCanvas = document.createElement('canvas');
  tempCanvas.width = sw;
  tempCanvas.height = sh;
  const tctx = tempCanvas.getContext('2d');

  if (facingMode === 'user' && mirrorToggle.checked) {
    tctx.translate(sw, 0);
    tctx.scale(-1, 1);
  }
  tctx.drawImage(video, sx, sy, sw, sh, 0, 0, sw, sh);
  rawCapturedDataUrl = tempCanvas.toDataURL('image/png');

  resetEditorValues();
  await renderEditedImage();

  settingsPanel.classList.add('hidden');
  video.classList.add('hidden');
  photoPreview.classList.remove('hidden');
  liveControls.classList.add('hidden');
  previewControls.classList.remove('hidden');
  editorPanel.classList.remove('hidden');
});

/* Image Editing */
function resetEditorValues() {
  brightnessRange.value = 100;
  contrastRange.value = 100;
  saturationRange.value = 100;
  rotationDeg = 0;
  syncSliderLabels();
}

function syncSliderLabels() {
  brightnessVal.textContent = `${brightnessRange.value}%`;
  contrastVal.textContent = `${contrastRange.value}%`;
  saturationVal.textContent = `${saturationRange.value}%`;
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

async function renderEditedImage() {
  if (!rawCapturedDataUrl) return;
  syncSliderLabels();

  const img = await loadImage(rawCapturedDataUrl);
  const rad = (rotationDeg * Math.PI) / 180;
  const swapSides = rotationDeg % 180 !== 0;
  const outW = swapSides ? img.height : img.width;
  const outH = swapSides ? img.width : img.height;

  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d');

  const presetCss = FILTER_CSS_MAP[activeFilter] || 'none';
  const adjCss = `brightness(${brightnessRange.value}%) contrast(${contrastRange.value}%) saturate(${saturationRange.value}%)`;
  ctx.filter = presetCss === 'none' ? adjCss : `${presetCss} ${adjCss}`;

  ctx.save();
  ctx.translate(outW / 2, outH / 2);
  ctx.rotate(rad);
  ctx.drawImage(img, -img.width / 2, -img.height / 2);
  ctx.restore();

  const editedUrl = canvas.toDataURL('image/png');
  photoPreview.className = '';
  photoPreview.src = editedUrl;
}

[brightnessRange, contrastRange, saturationRange].forEach((slider) => {
  slider.addEventListener('input', renderEditedImage);
});

rotateBtn.addEventListener('click', () => {
  rotationDeg = (rotationDeg + 90) % 360;
  renderEditedImage();
});

resetEditBtn.addEventListener('click', () => {
  resetEditorValues();
  renderEditedImage();
});

/* Retake */
retakeBtn.addEventListener('click', () => {
  photoPreview.classList.add('hidden');
  editorPanel.classList.add('hidden');
  previewControls.classList.add('hidden');
  video.classList.remove('hidden');
  liveControls.classList.remove('hidden');
  applyFilterClass();
});

/* Save Photo */
saveBtn.addEventListener('click', () => {
  if (!photoPreview.src) return;
  const link = document.createElement('a');
  link.href = photoPreview.src;
  link.download = `camera-${Date.now()}.png`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  showToast('Photo saved');
});

/* Share Photo */
shareBtn.addEventListener('click', async () => {
  if (!photoPreview.src) return;
  try {
    const res = await fetch(photoPreview.src);
    const blob = await res.blob();
    const file = new File([blob], `camera-${Date.now()}.png`, { type: 'image/png' });

    if (navigator.canShare && navigator.canShare({ files: [file] }) && navigator.share) {
      await navigator.share({
        title: 'Captured Photo',
        files: [file]
      });
      showToast('Shared');
    } else if (navigator.share) {
      await navigator.share({
        title: 'Captured Photo',
        url: photoPreview.src
      });
    } else {
      showToast('Sharing not supported on this browser — use Save instead');
    }
  } catch (err) {
    if (err && err.name !== 'AbortError') {
      showToast('Could not share photo');
    }
  }
});

window.addEventListener('DOMContentLoaded', startCamera);