const bgCanvas = document.getElementById('bgCanvas');
const bgCtx = bgCanvas.getContext('2d');

const portraitCanvas = document.getElementById('portraitCanvas');
const pCtx = portraitCanvas.getContext('2d');

const beginBtn = document.getElementById('beginBtn');
const introOverlay = document.getElementById('introOverlay');
const experienceHud = document.getElementById('experienceHud');
const hudSubtitle = document.getElementById('hudSubtitle');
const photoIndicator = document.getElementById('photoIndicator');
const nextBtn = document.getElementById('nextBtn');
const replayBtn = document.getElementById('replayBtn');
const audioToggleBtn = document.getElementById('audioToggleBtn');
const bgMusic = document.getElementById('bgMusic');

// =========================================================================
// PHOTO GALLERY CONFIGURATION (3 Photos One After Another)
// Put sania1.jpg, sania2.jpg, and sania3.jpg inside the 'public' folder!
// =========================================================================
const PHOTO_LIST = [
  {
    src: 'public/image1.jpg',
    gatheringText: 'Gathering the stars for our first chapter...',
    revealedText: 'Where strangers slowly turned into something unforgettable.'
  },
  {
    src: 'public/image2.jpg',
    gatheringText: 'Aligning the night sky once again...',
    revealedText: 'Every little moment with you feels effortless.'
  },
  {
    src: 'public/image3.jpg',
    gatheringText: 'A final constellation written just for you...',
    revealedText: 'You have officially become my favorite habit.'
  }
];

let loadedImages = [];
let currentPhotoIndex = 0;

let width = (bgCanvas.width = portraitCanvas.width = window.innerWidth);
let height = (bgCanvas.height = portraitCanvas.height = window.innerHeight);

let ambientStars = [];
let shootingStars = [];
let portraitParticles = [];

// State machine for each photo:
// 'idle' -> 'scattering' -> 'converging' -> 'revealing' -> 'clear'
let stage = 'idle';
let clearImageOpacity = 0;
let activeBounds = { x: 0, y: 0, w: 0, h: 0, source: null };
let stageTimers = [];
let hasStarted = false;
let mouse = { x: -9999, y: -9999, radius: 95 };

// Preload all 3 images cleanly
function preloadPhotos() {
  PHOTO_LIST.forEach((item, index) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.src = item.src;
    loadedImages[index] = img;
  });
}

function buildIndicatorDots() {
  photoIndicator.innerHTML = '';
  PHOTO_LIST.forEach((_, idx) => {
    const dot = document.createElement('span');
    dot.className = 'dot' + (idx === currentPhotoIndex ? ' active' : '');
    photoIndicator.appendChild(dot);
  });
}

function clearStageTimers() {
  stageTimers.forEach((id) => clearTimeout(id));
  stageTimers = [];
}

// Handle window resize
window.addEventListener('resize', () => {
  width = bgCanvas.width = portraitCanvas.width = window.innerWidth;
  height = bgCanvas.height = portraitCanvas.height = window.innerHeight;
  initAmbientStars();
  if (hasStarted) {
    prepareStarsForPhoto(currentPhotoIndex, true);
  }
});

// Interactive mouse / touch star ripple
window.addEventListener('mousemove', (e) => {
  mouse.x = e.clientX;
  mouse.y = e.clientY;
});

window.addEventListener('touchmove', (e) => {
  if (e.touches.length > 0) {
    mouse.x = e.touches[0].clientX;
    mouse.y = e.touches[0].clientY;
  }
}, { passive: true });

window.addEventListener('touchend', () => {
  mouse.x = -9999;
  mouse.y = -9999;
});

// 1. Deep Sky Ambient Twinkling Stars & Shooting Stars
function initAmbientStars() {
  ambientStars = [];
  const count = Math.min(340, Math.floor((width * height) / 4200));
  for (let i = 0; i < count; i++) {
    ambientStars.push({
      x: Math.random() * width,
      y: Math.random() * height,
      r: Math.random() * 1.6 + 0.3,
      alpha: Math.random(),
      speed: (Math.random() * 0.015 + 0.004) * (Math.random() < 0.5 ? 1 : -1),
      color: Math.random() < 0.25 ? '#ffe7a6' : Math.random() < 0.5 ? '#b8d4ff' : '#ffffff'
    });
  }
}

function spawnShootingStar() {
  if (Math.random() < 0.014 && shootingStars.length < 2) {
    shootingStars.push({
      x: Math.random() * width * 0.8,
      y: Math.random() * height * 0.35,
      len: Math.random() * 90 + 60,
      speed: Math.random() * 9 + 7,
      angle: Math.PI / 4 + (Math.random() * 0.2 - 0.1),
      life: 1
    });
  }
}

function renderBackgroundSky() {
  bgCtx.clearRect(0, 0, width, height);

  for (const s of ambientStars) {
    s.alpha += s.speed;
    if (s.alpha >= 1) {
      s.alpha = 1;
      s.speed *= -1;
    } else if (s.alpha <= 0.15) {
      s.alpha = 0.15;
      s.speed *= -1;
    }

    bgCtx.beginPath();
    bgCtx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    bgCtx.fillStyle = s.color;
    bgCtx.globalAlpha = s.alpha;
    bgCtx.fill();
  }

  spawnShootingStar();
  for (let i = shootingStars.length - 1; i >= 0; i--) {
    const st = shootingStars[i];
    const endX = st.x - Math.cos(st.angle) * st.len;
    const endY = st.y - Math.sin(st.angle) * st.len;

    const grad = bgCtx.createLinearGradient(st.x, st.y, endX, endY);
    grad.addColorStop(0, `rgba(255, 250, 230, ${st.life})`);
    grad.addColorStop(1, 'rgba(255, 250, 230, 0)');

    bgCtx.beginPath();
    bgCtx.moveTo(st.x, st.y);
    bgCtx.lineTo(endX, endY);
    bgCtx.strokeStyle = grad;
    bgCtx.lineWidth = 1.6;
    bgCtx.globalAlpha = st.life;
    bgCtx.stroke();

    st.x += Math.cos(st.angle) * st.speed;
    st.y += Math.sin(st.angle) * st.speed;
    st.life -= 0.018;

    if (st.life <= 0) {
      shootingStars.splice(i, 1);
    }
  }

  bgCtx.globalAlpha = 1;
}

// 2. Star Particle Class
class StarParticle {
  constructor(startX, startY, targetX, targetY, color, size, brightness) {
    this.x = startX;
    this.y = startY;
    this.targetX = targetX;
    this.targetY = targetY;
    this.vx = (Math.random() - 0.5) * 6;
    this.vy = (Math.random() - 0.5) * 6;
    this.color = color;
    this.baseSize = size;
    this.brightness = brightness;
    this.twinkleOffset = Math.random() * Math.PI * 2;
    this.ease = 0.02 + Math.random() * 0.026;
  }

  scatter() {
    const angle = Math.random() * Math.PI * 2;
    const force = Math.random() * 20 + 6;
    this.vx = Math.cos(angle) * force;
    this.vy = Math.sin(angle) * force;
  }

  update(time) {
    if (stage === 'converging' || stage === 'revealing' || stage === 'clear') {
      const dx = this.targetX - this.x;
      const dy = this.targetY - this.y;

      this.vx += dx * this.ease * 0.15;
      this.vy += dy * this.ease * 0.15;

      this.vx *= 0.83;
      this.vy *= 0.83;

      // Pointer interaction works during star formation
      const mdx = this.x - mouse.x;
      const mdy = this.y - mouse.y;
      const dist = Math.hypot(mdx, mdy);
      if (dist < mouse.radius && dist > 0) {
        const push = (mouse.radius - dist) / mouse.radius;
        this.vx += (mdx / dist) * push * 3.0;
        this.vy += (mdy / dist) * push * 3.0;
      }

      const shimmerX = Math.cos(time * 0.002 + this.twinkleOffset) * 0.1;
      const shimmerY = Math.sin(time * 0.002 + this.twinkleOffset) * 0.1;

      this.x += this.vx + shimmerX;
      this.y += this.vy + shimmerY;
    } else if (stage === 'scattering') {
      this.vx *= 0.96;
      this.vy *= 0.96;
      this.x += this.vx;
      this.y += this.vy;

      if (this.x < 0) this.x = width;
      if (this.x > width) this.x = 0;
      if (this.y < 0) this.y = height;
      if (this.y > height) this.y = 0;
    }
  }

  draw(ctx, time, alphaScale) {
    if (alphaScale <= 0.01) return;
    const twinkle = 0.78 + 0.22 * Math.sin(time * 0.004 + this.twinkleOffset);
    const radius = this.baseSize * twinkle;

    ctx.globalAlpha = alphaScale;
    ctx.beginPath();
    ctx.arc(this.x, this.y, radius, 0, Math.PI * 2);
    ctx.fillStyle = this.color;
    ctx.fill();

    if (this.brightness > 0.78 && radius > 1.5) {
      ctx.strokeStyle = this.color;
      ctx.lineWidth = 0.6;
      ctx.beginPath();
      ctx.moveTo(this.x - radius * 2.1, this.y);
      ctx.lineTo(this.x + radius * 2.1, this.y);
      ctx.moveTo(this.x, this.y - radius * 2.1);
      ctx.lineTo(this.x, this.y + radius * 2.1);
      ctx.stroke();
    }
  }
}

function createFallbackCard(index) {
  const off = document.createElement('canvas');
  off.width = 420;
  off.height = 500;
  const octx = off.getContext('2d');

  const palettes = [
    ['#ffe8a3', '#f5b041', '#5dade2'],
    ['#fadbd8', '#f1948a', '#85c1e9'],
    ['#fcf3cf', '#f7dc6f', '#a3e4d7']
  ];
  const pal = palettes[index % palettes.length];

  const grad = octx.createLinearGradient(0, 0, 420, 500);
  grad.addColorStop(0, pal[0]);
  grad.addColorStop(0.5, pal[1]);
  grad.addColorStop(1, pal[2]);
  octx.fillStyle = grad;
  octx.fillRect(20, 20, 380, 460);

  octx.fillStyle = '#0b1022';
  octx.font = 'bold 34px Georgia';
  octx.textAlign = 'center';
  octx.fillText(`Add sania${index + 1}.jpg`, 210, 235);
  octx.font = '20px Georgia';
  octx.fillText('inside public/ folder', 210, 275);
  return off;
}

// Sample a given photo into star particles, reusing existing star positions for smooth transitions!
function prepareStarsForPhoto(photoIdx, keepCurrentPositions = false) {
  const imgObj = loadedImages[photoIdx];
  const isReady = imgObj && imgObj.complete && imgObj.naturalWidth > 0;
  const source = isReady ? imgObj : createFallbackCard(photoIdx);
  const imgW = isReady ? imgObj.naturalWidth : 420;
  const imgH = isReady ? imgObj.naturalHeight : 500;

  // Leave clean space at top for title and bottom for buttons + Arsalan signature
  const maxW = Math.min(width * 0.82, 500);
  const maxH = Math.min(height * 0.58, 540);
  const scale = Math.min(maxW / imgW, maxH / imgH);

  const drawW = Math.floor(imgW * scale);
  const drawH = Math.floor(imgH * scale);
  const offsetX = Math.floor((width - drawW) / 2);
  const offsetY = Math.floor((height - drawH) / 2 - 8);

  activeBounds = { x: offsetX, y: offsetY, w: drawW, h: drawH, source };

  const offCanvas = document.createElement('canvas');
  offCanvas.width = drawW;
  offCanvas.height = drawH;
  const offCtx = offCanvas.getContext('2d');
  offCtx.drawImage(source, 0, 0, drawW, drawH);

  const imageData = offCtx.getImageData(0, 0, drawW, drawH).data;
  const step = width < 600 ? 4 : 5;
  const newParticles = [];

  for (let y = 0; y < drawH; y += step) {
    for (let x = 0; x < drawW; x += step) {
      const idx = (y * drawW + x) * 4;
      const r = imageData[idx];
      const g = imageData[idx + 1];
      const b = imageData[idx + 2];
      const a = imageData[idx + 3];

      if (a < 110) continue;

      const brightness = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      if (brightness < 0.06) continue;

      const boost = 1.18;
      const sr = Math.min(255, Math.floor(r * boost + 18));
      const sg = Math.min(255, Math.floor(g * boost + 16));
      const sb = Math.min(255, Math.floor(b * boost + 22));

      const color = `rgb(${sr}, ${sg}, ${sb})`;
      const starSize = 0.85 + brightness * 1.45;
      const jitterX = (Math.random() - 0.5) * (step * 0.55);
      const jitterY = (Math.random() - 0.5) * (step * 0.55);

      // Reuse previous star's current coordinates if available so stars morph seamlessly
      const prev = portraitParticles[newParticles.length];
      const startX = prev ? prev.x : Math.random() * width;
      const startY = prev ? prev.y : Math.random() * height;

      const particle = new StarParticle(
        startX,
        startY,
        offsetX + x + jitterX,
        offsetY + y + jitterY,
        color,
        starSize,
        brightness
      );

      if (prev && !keepCurrentPositions) {
        particle.vx = prev.vx;
        particle.vy = prev.vy;
      }

      newParticles.push(particle);
    }
  }

  portraitParticles = newParticles;
}

// Draw the clear, high-resolution photograph inside a glowing celestial frame
function drawClearPortrait(ctx, opacity) {
  if (opacity <= 0.005 || !activeBounds.source) return;

  const { x, y, w, h, source } = activeBounds;
  const radius = 18;

  ctx.save();
  ctx.globalAlpha = opacity;

  // Soft golden-celestial outer aura around the clear photo
  ctx.shadowColor = 'rgba(245, 208, 118, 0.48)';
  ctx.shadowBlur = 32;

  // Rounded clip path for the clear image
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();

  ctx.fillStyle = '#070b19';
  ctx.fill();
  ctx.clip();

  // Draw crisp, clear photo
  ctx.drawImage(source, x, y, w, h);

  // Subtle inner vignette / border shine
  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(245, 208, 118, 0.55)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.restore();
}

// Run the full sequence for a photo:
// 1. Stars scatter / swirl
// 2. Stars converge into her likeness
// 3. Once stars have mixed & aligned, crossfade into the crystal-clear photo
// 4. Automatically advance to the next photo after viewing
function playPhotoSequence(photoIdx, withInitialScatter = true) {
  clearStageTimers();
  currentPhotoIndex = photoIdx;
  buildIndicatorDots();

  const meta = PHOTO_LIST[photoIdx];
  clearImageOpacity = 0;

  prepareStarsForPhoto(photoIdx, false);

  if (withInitialScatter) {
    stage = 'scattering';
    hudSubtitle.textContent = meta.gatheringText;
    for (const p of portraitParticles) {
      p.scatter();
    }

    // Step 2: Pull scattered stars together into the portrait constellation
    stageTimers.push(
      setTimeout(() => {
        stage = 'converging';
      }, 900)
    );
  } else {
    stage = 'converging';
    hudSubtitle.textContent = meta.gatheringText;
  }

  // Step 3: After stars have come together, transition smoothly into the clear photo
  stageTimers.push(
    setTimeout(() => {
      stage = 'revealing';
      hudSubtitle.textContent = meta.revealedText;
    }, withInitialScatter ? 4600 : 3800)
  );

  // Step 4: Automatically move to the next photo one after another (loops 1 -> 2 -> 3 -> 1)
  stageTimers.push(
    setTimeout(() => {
      const nextIdx = (currentPhotoIndex + 1) % PHOTO_LIST.length;
      playPhotoSequence(nextIdx, true);
    }, withInitialScatter ? 11200 : 10400)
  );
}

// 3. Main Render Loop
function animate(time) {
  renderBackgroundSky();

  pCtx.clearRect(0, 0, width, height);

  // Smoothly animate clear image opacity during reveal vs scatter
  if (stage === 'revealing' || stage === 'clear') {
    clearImageOpacity = Math.min(1, clearImageOpacity + 0.016);
    if (clearImageOpacity >= 1) stage = 'clear';
  } else {
    clearImageOpacity = Math.max(0, clearImageOpacity - 0.035);
  }

  // Draw the clear image underneath/emerging as stars lock into place
  drawClearPortrait(pCtx, clearImageOpacity);

  // Draw glowing star particles (fade stars gently as clear image reaches 100%, keeping a faint sparkle)
  const starLayerAlpha = 1 - clearImageOpacity * 0.85;
  pCtx.globalCompositeOperation = 'lighter';

  for (let i = 0; i < portraitParticles.length; i++) {
    const p = portraitParticles[i];
    p.update(time);
    p.draw(pCtx, time, starLayerAlpha);
  }

  pCtx.globalCompositeOperation = 'source-over';
  pCtx.globalAlpha = 1;

  requestAnimationFrame(animate);
}

// 4. User Controls
beginBtn.addEventListener('click', () => {
  if (hasStarted) return;
  hasStarted = true;

  introOverlay.classList.add('fade-out');

  bgMusic.volume = 0.85;
  bgMusic.play().catch((err) => {
    console.warn('Audio playback waiting for user gesture or missing public/song.mp3:', err);
    audioToggleBtn.innerHTML = '&#128263; Play Music';
  });

  experienceHud.classList.remove('hidden');
  playPhotoSequence(0, false);
});

nextBtn.addEventListener('click', () => {
  const nextIdx = (currentPhotoIndex + 1) % PHOTO_LIST.length;
  playPhotoSequence(nextIdx, true);
});

replayBtn.addEventListener('click', () => {
  playPhotoSequence(currentPhotoIndex, true);
});

audioToggleBtn.addEventListener('click', () => {
  if (bgMusic.paused) {
    bgMusic.play();
    audioToggleBtn.innerHTML = '&#127925; Pause Music';
  } else {
    bgMusic.pause();
    audioToggleBtn.innerHTML = '&#128263; Play Music';
  }
});

// Boot up
preloadPhotos();
initAmbientStars();
requestAnimationFrame(animate);
