const video = document.getElementById('video');
const canvas = document.getElementById('canvas');
const photoPreview = document.getElementById('photo-preview');
const captureBtn = document.getElementById('capture-btn');
const switchBtn = document.getElementById('switch-btn');
const retakeBtn = document.getElementById('retake-btn');
const downloadBtn = document.getElementById('download-btn');
const liveControls = document.getElementById('live-controls');
const previewControls = document.getElementById('preview-controls');
const errorMsg = document.getElementById('error-msg');

let currentStream = null;
// Default to 'environment' (rear camera) on mobile, falls back to webcam on desktop
let facingMode = 'environment';

async function startCamera() {
  // Stop any existing camera stream before requesting a new one (essential for Android)
  if (currentStream) {
    currentStream.getTracks().forEach(track => track.stop());
  }

  const constraints = {
    video: {
      facingMode: { ideal: facingMode },
      width: { ideal: 1920 },
      height: { ideal: 1080 }
    },
    audio: false
  };

  try {
    currentStream = await navigator.mediaDevices.getUserMedia(constraints);
    video.srcObject = currentStream;
    errorMsg.classList.add('hidden');

    // Mirror the video only when using the front/selfie camera
    const isFrontCamera = facingMode === 'user';
    video.classList.toggle('mirrored', isFrontCamera);
  } catch (err) {
    showError(
      'Unable to access camera. Make sure you granted camera permissions and are running this site over HTTPS.'
    );
  }
}

function showError(message) {
  errorMsg.textContent = message;
  errorMsg.classList.remove('hidden');
}

// Take Photo
captureBtn.addEventListener('click', () => {
  if (!currentStream) return;

  // Match canvas dimensions to the actual camera feed resolution
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  const ctx = canvas.getContext('2d');

  // Flip image horizontally if taken with front camera
  if (facingMode === 'user') {
    ctx.translate(canvas.width, 0);
    ctx.scale(-1, 1);
  }

  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

  // Convert to PNG and display preview
  const imageDataUrl = canvas.toDataURL('image/png');
  photoPreview.src = imageDataUrl;
  downloadBtn.href = imageDataUrl;
  downloadBtn.download = `photo-${Date.now()}.png`;

  // Switch UI to preview mode
  video.classList.add('hidden');
  photoPreview.classList.remove('hidden');
  liveControls.classList.add('hidden');
  previewControls.classList.remove('hidden');
});

// Retake Photo
retakeBtn.addEventListener('click', () => {
  photoPreview.classList.add('hidden');
  video.classList.remove('hidden');
  previewControls.classList.add('hidden');
  liveControls.classList.remove('hidden');
});

// Switch Front / Back Camera
switchBtn.addEventListener('click', () => {
  facingMode = facingMode === 'environment' ? 'user' : 'environment';
  startCamera();
});

// Start camera on load
window.addEventListener('DOMContentLoaded', startCamera);