import { useEffect, useRef } from "react";
import { imageToParticles } from "../utils/imageToParticles.js";

const DOG_IMAGE_SOURCES = ["/dogs/dog1.jpg", "/dogs/dog2.jpg"];
const DEFAULT_CONTROLS = {
  glowStrength: 4,
  imageSize: "large",
  overlayOpacity: 0.3,
  particleRadius: 1,
  performanceLevel: "high",
  renderMode: "hybrid",
  samplingMode: "uniform",
  scatterStrength: "medium",
  showOriginalOverlay: false,
};

const RENDER_MODES = {
  clearImageAssist: "clear-image-assist",
  debugTargetPoints: "debug-target-points",
  hybrid: "hybrid",
  particlesOnly: "particles-only",
  pixelMosaic: "pixel-mosaic",
};

const PERFORMANCE_PRESETS = {
  low: {
    count: 2400,
    glowEvery: 14,
    maxDpr: 1,
  },
  medium: {
    count: 4500,
    glowEvery: 12,
    maxDpr: 1,
  },
  high: {
    count: 7800,
    glowEvery: 10,
    maxDpr: 1,
  },
};

const SCATTER_PRESETS = {
  low: {
    drift: 7,
    insetRatio: 0.02,
    overflowRatio: 0,
    refreshPortion: 0.015,
  },
  medium: {
    drift: 9,
    insetRatio: 0,
    overflowRatio: 0.025,
    refreshPortion: 0.02,
  },
  high: {
    drift: 11,
    insetRatio: 0,
    overflowRatio: 0.08,
    refreshPortion: 0.026,
  },
};

function randomBetween(min, max) {
  return min + Math.random() * (max - min);
}

function clampNumber(value, min, max, fallback) {
  const number = Number(value);

  if (!Number.isFinite(number)) {
    return fallback;
  }

  return Math.min(max, Math.max(min, number));
}

function getPerformancePreset(performanceLevel) {
  return PERFORMANCE_PRESETS[performanceLevel] ?? PERFORMANCE_PRESETS[DEFAULT_CONTROLS.performanceLevel];
}

function getSafeParticleRadius(value) {
  return clampNumber(value, 0.8, 3, DEFAULT_CONTROLS.particleRadius);
}

function getSafeGlowStrength(value) {
  return clampNumber(value, 0, 20, DEFAULT_CONTROLS.glowStrength);
}

function getScatterPreset(scatterStrength) {
  return SCATTER_PRESETS[scatterStrength] ?? SCATTER_PRESETS[DEFAULT_CONTROLS.scatterStrength];
}

function getScatterPoint(width, height, scatterStrength) {
  const preset = getScatterPreset(scatterStrength);
  const insetX = width * preset.insetRatio;
  const insetY = height * preset.insetRatio;
  const overflowX = width * preset.overflowRatio;
  const overflowY = height * preset.overflowRatio;

  return {
    x: randomBetween(insetX - overflowX, width - insetX + overflowX),
    y: randomBetween(insetY - overflowY, height - insetY + overflowY),
  };
}

function makeParticle(width, height) {
  const scatter = getScatterPoint(width, height, DEFAULT_CONTROLS.scatterStrength);

  return {
    a: 255,
    b: 255,
    g: 255,
    phase: randomBetween(0, Math.PI * 2),
    r: 255,
    scatterX: scatter.x,
    scatterY: scatter.y,
    targetA: 255,
    targetB: 255,
    targetG: 255,
    targetR: 255,
    targetX: width * 0.5,
    targetY: height * 0.5,
    vx: randomBetween(-0.8, 0.8),
    vy: randomBetween(-0.8, 0.8),
    x: scatter.x,
    y: scatter.y,
  };
}

function resizeParticlePool(particles, count, width, height) {
  while (particles.length < count) {
    particles.push(makeParticle(width, height));
  }

  if (particles.length > count) {
    particles.length = count;
  }
}

function refreshScatterTargets(particles, width, height, scatterStrength, portion, cursorRef) {
  if (!particles.length || width <= 0 || height <= 0) {
    return;
  }

  const updateCount = Math.max(1, Math.floor(particles.length * portion));

  for (let offset = 0; offset < updateCount; offset += 1) {
    const index = cursorRef.current % particles.length;
    const particle = particles[index];
    const scatter = getScatterPoint(width, height, scatterStrength);

    particle.scatterX = scatter.x;
    particle.scatterY = scatter.y;
    cursorRef.current = (index + 1) % particles.length;
  }
}

function applyTargetSet(
  particles,
  targetSet,
  width,
  height,
  scatterStrength,
  reset,
  refreshScatter = reset,
) {
  if (!targetSet?.points?.length || width <= 0 || height <= 0) {
    return;
  }

  for (let index = 0; index < particles.length; index += 1) {
    const particle = particles[index];
    const target = targetSet.points[index % targetSet.points.length];

    if (refreshScatter) {
      const scatter = getScatterPoint(width, height, scatterStrength);

      particle.scatterX = scatter.x;
      particle.scatterY = scatter.y;
    }

    particle.targetX = target.x;
    particle.targetY = target.y;
    particle.targetR = target.r;
    particle.targetG = target.g;
    particle.targetB = target.b;
    particle.targetA = target.a;

    if (reset) {
      particle.x = particle.scatterX;
      particle.y = particle.scatterY;
      particle.r = target.r;
      particle.g = target.g;
      particle.b = target.b;
      particle.a = target.a;
      particle.vx = randomBetween(-0.55, 0.55);
      particle.vy = randomBetween(-0.55, 0.55);
    }
  }
}

function setTargetFromLandmark(target, landmark, width, height, mirrored) {
  if (!landmark) {
    target.active = false;
    return;
  }

  target.active = true;
  target.x = (mirrored ? 1 - landmark.x : landmark.x) * width;
  target.y = landmark.y * height;
}

function applyRepulsion(particle, target, strength, radius) {
  if (!target.active) {
    return;
  }

  const dx = particle.x - target.x;
  const dy = particle.y - target.y;
  const distanceSquared = dx * dx + dy * dy;

  if (distanceSquared > radius * radius) {
    return;
  }

  const distance = Math.sqrt(distanceSquared) || 1;
  const falloff = 1 - distance / radius;
  particle.vx += (dx / distance) * strength * falloff;
  particle.vy += (dy / distance) * strength * falloff;
}

function clampVelocity(particle, maxSpeed) {
  const speed = Math.hypot(particle.vx, particle.vy);

  if (speed > maxSpeed) {
    particle.vx = (particle.vx / speed) * maxSpeed;
    particle.vy = (particle.vy / speed) * maxSpeed;
  }
}

function getMosaicSize(targetSet, radius) {
  const safeRadius = getSafeParticleRadius(radius);

  if (!targetSet?.bounds || !targetSet?.points?.length) {
    return clampNumber(safeRadius * 1.45, 1, 2, 1.45);
  }

  return clampNumber(safeRadius * 1.45, 1, 2, 1.45);
}

function drawParticle(
  ctx,
  particle,
  radius,
  alphaScale,
  minimumAlpha,
  glowEnabled,
  glowStrength,
  glowEvery,
  index,
  drawMode,
  pixelSize,
) {
  const red = clampNumber(particle.r, 0, 255, 255) | 0;
  const green = clampNumber(particle.g, 0, 255, 255) | 0;
  const blue = clampNumber(particle.b, 0, 255, 255) | 0;
  const baseAlpha = clampNumber(particle.a / 255, minimumAlpha, 1, 1);
  const alpha = Math.min(1, Math.max(minimumAlpha, baseAlpha * alphaScale));
  const color = `rgb(${red}, ${green}, ${blue})`;
  const safeRadius = getSafeParticleRadius(radius);
  const safeGlowStrength = getSafeGlowStrength(glowStrength);
  const glowScale = safeGlowStrength / 20;

  if (glowEnabled && safeGlowStrength > 0 && index % glowEvery === 0) {
    ctx.shadowBlur = safeGlowStrength;
    ctx.shadowColor = color;
    ctx.globalAlpha = Math.min(0.2, alpha * 0.12 * glowScale);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(particle.x, particle.y, safeRadius * (2.2 + glowScale * 4.2), 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.shadowBlur = 0;
  ctx.shadowColor = "transparent";
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;

  if (drawMode === RENDER_MODES.pixelMosaic) {
    const size = clampNumber(pixelSize, 1, 8, Math.max(1, safeRadius * 1.85));

    ctx.fillRect(particle.x - size * 0.5, particle.y - size * 0.5, size, size);
  } else {
    ctx.beginPath();
    ctx.arc(particle.x, particle.y, safeRadius, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawTargetPoints(ctx, targetSet, radius, drawMode) {
  if (!targetSet?.points?.length) {
    return 0;
  }

  const safeRadius = getSafeParticleRadius(radius);
  const size = getMosaicSize(targetSet, safeRadius);

  ctx.shadowBlur = 0;
  ctx.shadowColor = "transparent";
  ctx.globalAlpha = 1;

  for (let index = 0; index < targetSet.points.length; index += 1) {
    const point = targetSet.points[index];

    ctx.fillStyle = `rgb(${point.r | 0}, ${point.g | 0}, ${point.b | 0})`;

    if (drawMode === RENDER_MODES.particlesOnly) {
      ctx.beginPath();
      ctx.arc(point.x, point.y, safeRadius, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillRect(point.x - size * 0.5, point.y - size * 0.5, size, size);
    }
  }

  ctx.globalAlpha = 1;
  return targetSet.points.length;
}

function drawOriginalOverlay(ctx, targetSet, opacity) {
  if (!targetSet?.image || !targetSet?.bounds || opacity <= 0) {
    return;
  }

  const safeOpacity = clampNumber(opacity, 0, 1, 0.25);
  const { bounds, image } = targetSet;

  ctx.save();
  ctx.globalAlpha = safeOpacity;
  ctx.shadowBlur = 0;
  ctx.shadowColor = "transparent";
  ctx.drawImage(image, bounds.x, bounds.y, bounds.width, bounds.height);
  ctx.restore();
}

function getTargetDiagnostics(targetSet) {
  return targetSet?.diagnostics ?? {};
}

function getTargetBounds(targetSet) {
  return getTargetDiagnostics(targetSet).targetBounds ?? null;
}

function getFrameDrawMode(renderModeValue, particleState, isFist) {
  if (renderModeValue === RENDER_MODES.pixelMosaic) {
    return RENDER_MODES.pixelMosaic;
  }

  if (renderModeValue === RENDER_MODES.hybrid && isFist && particleState === "formed") {
    return RENDER_MODES.pixelMosaic;
  }

  return RENDER_MODES.particlesOnly;
}

function shouldUseImageAssist(renderModeValue, showOriginalOverlay, isFist) {
  if (!isFist) {
    return false;
  }

  return (
    showOriginalOverlay ||
    renderModeValue === RENDER_MODES.clearImageAssist ||
    renderModeValue === RENDER_MODES.hybrid
  );
}

function getNextParticleState(isSwitching, isFist, wasFist, averageImageError, averageScatterError) {
  if (isSwitching) {
    return "switching";
  }

  if (isFist) {
    return averageImageError < 3.8 ? "formed" : "forming";
  }

  if (wasFist || averageScatterError > 18) {
    return "dispersing";
  }

  return "scattered";
}

function ParticleCanvas({
  cameraMirrored = true,
  currentImageIndex = 0,
  forcedMode = "auto",
  glowEnabled = true,
  glowStrength = DEFAULT_CONTROLS.glowStrength,
  handData,
  imageSize = DEFAULT_CONTROLS.imageSize,
  onDebugChange,
  onFpsChange,
  onParticleStateChange,
  overlayOpacity = DEFAULT_CONTROLS.overlayOpacity,
  particleRadius = DEFAULT_CONTROLS.particleRadius,
  performanceLevel = DEFAULT_CONTROLS.performanceLevel,
  regenerationKey = 0,
  renderMode = DEFAULT_CONTROLS.renderMode,
  samplingMode = DEFAULT_CONTROLS.samplingMode,
  scatterStrength = DEFAULT_CONTROLS.scatterStrength,
  showOriginalOverlay = DEFAULT_CONTROLS.showOriginalOverlay,
}) {
  const canvasRef = useRef(null);
  const currentImageIndexRef = useRef(currentImageIndex);
  const dimensionsRef = useRef({ dpr: 1, height: 0, width: 0 });
  const forcedModeRef = useRef(forcedMode);
  const glowEnabledRef = useRef(glowEnabled);
  const glowStrengthRef = useRef(getSafeGlowStrength(glowStrength));
  const handDataRef = useRef(handData);
  const imagesReadyRef = useRef(false);
  const isRegeneratingRef = useRef(false);
  const imageSizeRef = useRef(imageSize);
  const lastTimeRef = useRef(0);
  const lastDebugReportRef = useRef(0);
  const lastErrorRef = useRef("none");
  const lastRetryRef = useRef(0);
  const loadTokenRef = useRef(0);
  const onDebugChangeRef = useRef(onDebugChange);
  const onFpsChangeRef = useRef(onFpsChange);
  const onParticleStateChangeRef = useRef(onParticleStateChange);
  const overlayAlphaRef = useRef(0);
  const overlayOpacityRef = useRef(clampNumber(overlayOpacity, 0, 1, DEFAULT_CONTROLS.overlayOpacity));
  const particleRadiusRef = useRef(getSafeParticleRadius(particleRadius));
  const particleStateRef = useRef("scattered");
  const particlesRef = useRef([]);
  const previousFistRef = useRef(false);
  const renderModeRef = useRef(renderMode);
  const samplingModeRef = useRef(samplingMode);
  const scatterCursorRef = useRef(0);
  const scatterRefreshTimeRef = useRef(0);
  const scatterStrengthRef = useRef(scatterStrength);
  const showOriginalOverlayRef = useRef(showOriginalOverlay);
  const switchStartedAtRef = useRef(-Infinity);
  const targetSetsRef = useRef([]);
  const targetsRef = useRef({
    index: { active: false, x: 0, y: 0 },
    palm: { active: false, x: 0, y: 0 },
  });
  const fpsRef = useRef({ frames: 0, lastReport: 0 });

  useEffect(() => {
    forcedModeRef.current = forcedMode;
  }, [forcedMode]);

  useEffect(() => {
    currentImageIndexRef.current = currentImageIndex;
    const { height, width } = dimensionsRef.current;
    const targetSet = targetSetsRef.current[currentImageIndex];

    if (targetSet && particlesRef.current.length) {
      switchStartedAtRef.current = performance.now();
      applyTargetSet(
        particlesRef.current,
        targetSet,
        width,
        height,
        scatterStrengthRef.current,
        false,
        false,
      );
    }
  }, [currentImageIndex]);

  useEffect(() => {
    imageSizeRef.current = imageSize;
  }, [imageSize]);

  useEffect(() => {
    renderModeRef.current = renderMode;
  }, [renderMode]);

  useEffect(() => {
    samplingModeRef.current = samplingMode;
  }, [samplingMode]);

  useEffect(() => {
    overlayOpacityRef.current = clampNumber(
      overlayOpacity,
      0,
      1,
      DEFAULT_CONTROLS.overlayOpacity,
    );
  }, [overlayOpacity]);

  useEffect(() => {
    showOriginalOverlayRef.current = showOriginalOverlay;
  }, [showOriginalOverlay]);

  useEffect(() => {
    scatterStrengthRef.current = scatterStrength;
    const { height, width } = dimensionsRef.current;
    const targetSet = targetSetsRef.current[currentImageIndexRef.current];

    if (targetSet && particlesRef.current.length) {
      applyTargetSet(particlesRef.current, targetSet, width, height, scatterStrength, false, true);
    }
  }, [scatterStrength]);

  useEffect(() => {
    glowEnabledRef.current = glowEnabled;
  }, [glowEnabled]);

  useEffect(() => {
    glowStrengthRef.current = getSafeGlowStrength(glowStrength);
  }, [glowStrength]);

  useEffect(() => {
    handDataRef.current = handData;
  }, [handData]);

  useEffect(() => {
    particleRadiusRef.current = getSafeParticleRadius(particleRadius);
  }, [particleRadius]);

  useEffect(() => {
    onDebugChangeRef.current = onDebugChange;
  }, [onDebugChange]);

  useEffect(() => {
    onFpsChangeRef.current = onFpsChange;
  }, [onFpsChange]);

  useEffect(() => {
    onParticleStateChangeRef.current = onParticleStateChange;
  }, [onParticleStateChange]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d", { alpha: true });
    const preset = getPerformancePreset(performanceLevel);
    let animationFrame = 0;
    let canceled = false;

    const publishParticleState = (nextState) => {
      if (particleStateRef.current === nextState) {
        return;
      }

      particleStateRef.current = nextState;
      onParticleStateChangeRef.current?.(nextState);
    };

    const publishDebug = (time, frameDebug = {}) => {
      if (!frameDebug.immediate && time - lastDebugReportRef.current < 300) {
        return;
      }

      lastDebugReportRef.current = time;
      const targetSet = targetSetsRef.current[currentImageIndexRef.current];
      const diagnostics = getTargetDiagnostics(targetSet);
      const colorStats = diagnostics.colorStats ?? {};
      const { dpr, height, width } = dimensionsRef.current;
      onDebugChangeRef.current?.({
        actualSampleCount: diagnostics.actualSampleCount ?? targetSet?.points?.length ?? 0,
        alpha: frameDebug.alpha ?? 0.7,
        averageDistanceToScatter: frameDebug.averageDistanceToScatter ?? 0,
        averageDistanceToTarget: frameDebug.averageDistanceToTarget ?? 0,
        canvasHeight: height,
        canvasWidth: width,
        colorStats,
        currentImagePath: diagnostics.src ?? DOG_IMAGE_SOURCES[currentImageIndexRef.current] ?? "unknown",
        devicePixelRatio: dpr,
        drawMode: frameDebug.drawMode ?? renderModeRef.current,
        forceMode: forcedModeRef.current,
        generatedParticlesCount: diagnostics.generatedParticlesCount ?? targetSet?.points?.length ?? 0,
        glowStrength: glowStrengthRef.current,
        imageLoaded: imagesReadyRef.current,
        isRegenerating: isRegeneratingRef.current,
        lastError: lastErrorRef.current,
        loadError: diagnostics.loadError ?? lastErrorRef.current,
        maxDistanceToTarget: frameDebug.maxDistanceToTarget ?? 0,
        naturalHeight: diagnostics.naturalHeight ?? 0,
        naturalWidth: diagnostics.naturalWidth ?? 0,
        overlayAlpha: frameDebug.overlayAlpha ?? overlayAlphaRef.current,
        particleCount: particlesRef.current.length,
        particleRadius: particleRadiusRef.current,
        particleState: particleStateRef.current,
        particlesDrawnThisFrame: frameDebug.particlesDrawnThisFrame ?? 0,
        requestedDensity: diagnostics.requestedDensity ?? preset.count,
        renderMode: renderModeRef.current,
        sampleStrategy: diagnostics.sampleStrategy ?? "pending",
        samplingMode: samplingModeRef.current,
        showOriginalOverlay: showOriginalOverlayRef.current,
        targetBounds: getTargetBounds(targetSet),
        targetRenderHeight: diagnostics.targetRenderHeight ?? targetSet?.bounds?.height ?? 0,
        targetRenderWidth: diagnostics.targetRenderWidth ?? targetSet?.bounds?.width ?? 0,
      });
    };

    const prepareTargets = async (width, height) => {
      const token = loadTokenRef.current + 1;
      loadTokenRef.current = token;
      isRegeneratingRef.current = true;

      if (!targetSetsRef.current.length || !particlesRef.current.length) {
        imagesReadyRef.current = false;
      }

      try {
        const targetSets = await Promise.all(
          DOG_IMAGE_SOURCES.map((src) =>
            imageToParticles(src, {
              count: preset.count,
              height,
              imageSize: imageSizeRef.current,
              samplingMode: samplingModeRef.current,
              width,
            }),
          ),
        );

        if (canceled || token !== loadTokenRef.current) {
          return;
        }

        if (!targetSets.every((targetSet) => targetSet?.points?.length)) {
          throw new Error("Particles empty, regenerating...");
        }

        targetSetsRef.current = targetSets;
        imagesReadyRef.current = true;
        isRegeneratingRef.current = false;
        lastErrorRef.current = "none";
        previousFistRef.current = false;
        scatterCursorRef.current = 0;
        scatterRefreshTimeRef.current = 0;
        switchStartedAtRef.current = -Infinity;
        overlayAlphaRef.current = 0;
        resizeParticlePool(particlesRef.current, preset.count, width, height);
        applyTargetSet(
          particlesRef.current,
          targetSets[currentImageIndexRef.current],
          width,
          height,
          scatterStrengthRef.current,
          true,
          true,
        );
        publishParticleState("scattered");
        publishDebug(performance.now(), {
          alpha: 0.55,
          immediate: true,
          particlesDrawnThisFrame: particlesRef.current.length,
        });
      } catch (error) {
        console.error(error);
        isRegeneratingRef.current = false;
        lastErrorRef.current = error instanceof Error ? error.message : "Particles empty, regenerating...";

        if (!particlesRef.current.length) {
          resizeParticlePool(particlesRef.current, preset.count, width, height);
          publishParticleState("scattered");
        }

        publishDebug(performance.now(), {
          alpha: 0.55,
          immediate: true,
          particlesDrawnThisFrame: particlesRef.current.length,
        });
      }
    };

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, preset.maxDpr);
      const width = window.innerWidth;
      const height = window.innerHeight;

      dimensionsRef.current = { dpr, height, width };
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      if (!particlesRef.current.length) {
        resizeParticlePool(particlesRef.current, preset.count, width, height);
      }

      prepareTargets(width, height);
    };

    const render = (time) => {
      const particles = particlesRef.current;
      const { height, width } = dimensionsRef.current;
      const dt = Math.min(2, (time - (lastTimeRef.current || time)) / 16.67 || 1);
      const currentHand = handDataRef.current;
      const gesture = currentHand?.gesture;
      const gestureType = gesture?.type ?? "idle";
      const isForcedForm = forcedModeRef.current === "formed";
      const isForcedScatter = forcedModeRef.current === "scattered";
      const isFist = isForcedForm || (!isForcedScatter && gestureType === "fist");
      const wasFist = previousFistRef.current;
      const isOpenPalm = gestureType === "open_palm";
      const isSwitching = time - switchStartedAtRef.current < 900;
      const scatterPreset = getScatterPreset(scatterStrengthRef.current);
      const stiffness = isFist ? 0.22 : 0.062;
      const friction = isFist ? 0.74 : 0.89;
      const colorEase = isSwitching ? 0.12 : 0.045;
      const radiusSetting = getSafeParticleRadius(particleRadiusRef.current);
      const radius = isFist ? radiusSetting : Math.min(3, Math.max(1.5, radiusSetting + 0.35));
      const minimumAlpha = isFist ? 0.9 : isSwitching ? 0.7 : 0.55;
      const alphaScale = isFist ? 1 : isSwitching ? 0.82 : isOpenPalm ? 0.62 : 0.7;
      const effectiveGlowStrength = isFist
        ? Math.min(4, glowStrengthRef.current)
        : glowStrengthRef.current;
      const targets = targetsRef.current;
      const targetSet = targetSetsRef.current[currentImageIndexRef.current];
      const renderModeValue = renderModeRef.current;
      const fallbackDrawMode = getFrameDrawMode(renderModeValue, particleStateRef.current, isFist);
      const pixelSize = getMosaicSize(targetSet, radius);
      let imageErrorSum = 0;
      let scatterErrorSum = 0;
      let maxDistanceToTarget = 0;
      let particlesDrawnThisFrame = 0;
      let frameDrawMode = fallbackDrawMode;

      lastTimeRef.current = time;
      setTargetFromLandmark(
        targets.index,
        gesture?.indexTip ?? currentHand?.landmarks?.[8],
        width,
        height,
        cameraMirrored,
      );
      setTargetFromLandmark(
        targets.palm,
        gesture?.palmCenter ?? currentHand?.landmarks?.[9],
        width,
        height,
        cameraMirrored,
      );

      ctx.clearRect(0, 0, width, height);
      ctx.globalCompositeOperation = "source-over";

      if (renderModeValue === RENDER_MODES.debugTargetPoints) {
        const drawn = drawTargetPoints(ctx, targetSet, radiusSetting, RENDER_MODES.pixelMosaic);

        if (showOriginalOverlayRef.current) {
          drawOriginalOverlay(ctx, targetSet, overlayOpacityRef.current);
        }

        ctx.shadowBlur = 0;
        ctx.shadowColor = "transparent";
        ctx.globalAlpha = 1;
        publishParticleState("formed");
        publishDebug(time, {
          alpha: 1,
          averageDistanceToScatter: 0,
          averageDistanceToTarget: 0,
          drawMode: RENDER_MODES.debugTargetPoints,
          maxDistanceToTarget: 0,
          particlesDrawnThisFrame: drawn,
        });

        const fpsState = fpsRef.current;
        fpsState.frames += 1;

        if (!fpsState.lastReport) {
          fpsState.lastReport = time;
        } else if (time - fpsState.lastReport >= 500) {
          const fps = Math.round((fpsState.frames * 1000) / (time - fpsState.lastReport));
          fpsState.frames = 0;
          fpsState.lastReport = time;
          onFpsChangeRef.current?.(fps);
        }

        animationFrame = requestAnimationFrame(render);
        return;
      }

      if (!particles.length) {
        lastErrorRef.current = "Particles empty, regenerating...";
        resizeParticlePool(particlesRef.current, preset.count, width, height);

        if (!isRegeneratingRef.current && time - lastRetryRef.current > 800) {
          lastRetryRef.current = time;
          prepareTargets(width, height);
        }

        ctx.globalAlpha = 1;
        publishDebug(time, {
          alpha: minimumAlpha,
          drawMode: fallbackDrawMode,
          particlesDrawnThisFrame,
        });
        animationFrame = requestAnimationFrame(render);
        return;
      }

      if (!imagesReadyRef.current && !isRegeneratingRef.current && time - lastRetryRef.current > 1200) {
        lastRetryRef.current = time;
        prepareTargets(width, height);
      }

      if (!isFist && !isSwitching && time - scatterRefreshTimeRef.current > 1400) {
        refreshScatterTargets(
          particles,
          width,
          height,
          scatterStrengthRef.current,
          scatterPreset.refreshPortion,
          scatterCursorRef,
        );
        scatterRefreshTimeRef.current = time;
      }

      for (let index = 0; index < particles.length; index += 1) {
        const particle = particles[index];
        const drift = isFist ? 0 : scatterPreset.drift;
        const driftX = Math.sin(time * 0.001 + particle.phase) * drift;
        const driftY = Math.cos(time * 0.0008 + particle.phase) * drift;
        const desiredX = isFist ? particle.targetX : particle.scatterX + driftX;
        const desiredY = isFist ? particle.targetY : particle.scatterY + driftY;
        const dx = desiredX - particle.x;
        const dy = desiredY - particle.y;

        particle.vx += dx * stiffness * dt;
        particle.vy += dy * stiffness * dt;

        if (isOpenPalm) {
          applyRepulsion(particle, targets.palm, 0.22, Math.max(width, height) * 0.42);
        }

        particle.vx *= friction;
        particle.vy *= friction;
        clampVelocity(particle, isFist ? 24 : 11);
        particle.x += particle.vx * dt;
        particle.y += particle.vy * dt;
        particle.r += (particle.targetR - particle.r) * colorEase;
        particle.g += (particle.targetG - particle.g) * colorEase;
        particle.b += (particle.targetB - particle.b) * colorEase;
        particle.a += (particle.targetA - particle.a) * colorEase;
        const targetDistance = Math.hypot(particle.targetX - particle.x, particle.targetY - particle.y);
        const scatterDistance = Math.hypot(
          particle.scatterX - particle.x,
          particle.scatterY - particle.y,
        );

        imageErrorSum += targetDistance;
        scatterErrorSum += scatterDistance;
        maxDistanceToTarget = Math.max(maxDistanceToTarget, targetDistance);
      }

      ctx.shadowBlur = 0;
      ctx.shadowColor = "transparent";
      ctx.globalAlpha = 1;

      const divisor = Math.max(1, particles.length);
      const averageImageError = imageErrorSum / divisor;
      const averageScatterError = scatterErrorSum / divisor;
      const nextParticleState = getNextParticleState(
        isSwitching,
        isFist,
        wasFist,
        averageImageError,
        averageScatterError,
      );

      frameDrawMode = getFrameDrawMode(renderModeValue, nextParticleState, isFist);

      for (let index = 0; index < particles.length; index += 1) {
        drawParticle(
          ctx,
          particles[index],
          radius,
          alphaScale,
          minimumAlpha,
          glowEnabledRef.current && frameDrawMode !== RENDER_MODES.pixelMosaic,
          effectiveGlowStrength,
          preset.glowEvery,
          index,
          frameDrawMode,
          pixelSize,
        );
        particlesDrawnThisFrame += 1;
      }

      const targetOverlayAlpha = shouldUseImageAssist(
        renderModeValue,
        showOriginalOverlayRef.current,
        isFist,
      )
        ? overlayOpacityRef.current
        : 0;
      const overlayEase = targetOverlayAlpha > overlayAlphaRef.current ? 0.055 : 0.16;

      overlayAlphaRef.current +=
        (targetOverlayAlpha - overlayAlphaRef.current) * Math.min(1, overlayEase * dt);

      if (targetSet && overlayAlphaRef.current > 0.005) {
        drawOriginalOverlay(ctx, targetSet, overlayAlphaRef.current);
      }

      publishParticleState(nextParticleState);
      previousFistRef.current = isFist;
      publishDebug(time, {
        alpha: minimumAlpha,
        averageDistanceToScatter: averageScatterError,
        averageDistanceToTarget: averageImageError,
        drawMode: frameDrawMode,
        maxDistanceToTarget,
        overlayAlpha: overlayAlphaRef.current,
        particlesDrawnThisFrame,
      });

      const fpsState = fpsRef.current;
      fpsState.frames += 1;

      if (!fpsState.lastReport) {
        fpsState.lastReport = time;
      } else if (time - fpsState.lastReport >= 500) {
        const fps = Math.round((fpsState.frames * 1000) / (time - fpsState.lastReport));
        fpsState.frames = 0;
        fpsState.lastReport = time;
        onFpsChangeRef.current?.(fps);
      }

      animationFrame = requestAnimationFrame(render);
    };

    resize();
    window.addEventListener("resize", resize);
    animationFrame = requestAnimationFrame(render);

    return () => {
      canceled = true;
      window.removeEventListener("resize", resize);
      cancelAnimationFrame(animationFrame);
    };
  }, [cameraMirrored, imageSize, performanceLevel, regenerationKey, samplingMode]);

  return <canvas className="particle-canvas" ref={canvasRef} />;
}

export default ParticleCanvas;
