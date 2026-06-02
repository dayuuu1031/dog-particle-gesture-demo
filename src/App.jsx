import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import HandTracker from "./components/HandTracker.jsx";
import ParticleCanvas from "./components/ParticleCanvas.jsx";
import { useGestureSwitch } from "./hooks/useGestureSwitch.js";
import { EMPTY_GESTURE } from "./utils/gestureDetection.js";

const DEFAULT_CONTROLS = {
  detectionFps: 15,
  glowEnabled: false,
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
const DOG_IMAGE_SOURCES = ["/dogs/dog1.jpg", "/dogs/dog2.jpg"];
const DETECTION_FPS_OPTIONS = [15, 24];
const IMAGE_SIZE_OPTIONS = ["small", "medium", "large"];
const PERFORMANCE_LEVELS = ["low", "medium", "high"];
const RENDER_MODE_OPTIONS = [
  "hybrid",
  "particles-only",
  "clear-image-assist",
  "pixel-mosaic",
  "debug-target-points",
];
const SAMPLING_MODE_OPTIONS = ["uniform", "weighted", "no-background-filter"];
const SCATTER_STRENGTH_OPTIONS = ["low", "medium", "high"];

const initialHandData = {
  landmarks: null,
  handedness: null,
  gesture: EMPTY_GESTURE,
  timestamp: 0,
};

function clampNumber(value, min, max, fallback) {
  const number = Number(value);

  if (!Number.isFinite(number)) {
    return fallback;
  }

  return Math.min(max, Math.max(min, number));
}

function getAllowedValue(value, allowedValues, fallback) {
  return allowedValues.includes(value) ? value : fallback;
}

function App() {
  const videoRef = useRef(null);
  const [canvasDebug, setCanvasDebug] = useState({
    alpha: 0.7,
    currentImagePath: DOG_IMAGE_SOURCES[0],
    glowStrength: DEFAULT_CONTROLS.glowStrength,
    imageLoaded: false,
    lastError: "none",
    particleCount: 0,
    particleRadius: DEFAULT_CONTROLS.particleRadius,
    particleState: "scattered",
    renderMode: DEFAULT_CONTROLS.renderMode,
    samplingMode: DEFAULT_CONTROLS.samplingMode,
  });
  const [controlWarning, setControlWarning] = useState("");
  const [detectionFps, setDetectionFps] = useState(DEFAULT_CONTROLS.detectionFps);
  const [forcedMode, setForcedMode] = useState("auto");
  const [fps, setFps] = useState(0);
  const [glowEnabled, setGlowEnabled] = useState(DEFAULT_CONTROLS.glowEnabled);
  const [glowStrength, setGlowStrength] = useState(DEFAULT_CONTROLS.glowStrength);
  const [handData, setHandData] = useState(initialHandData);
  const [imageSize, setImageSize] = useState(DEFAULT_CONTROLS.imageSize);
  const [cameraMode, setCameraMode] = useState("hidden");
  const [currentDogIndex, setCurrentDogIndex] = useState(0);
  const [overlayOpacity, setOverlayOpacity] = useState(DEFAULT_CONTROLS.overlayOpacity);
  const [particleRadius, setParticleRadius] = useState(DEFAULT_CONTROLS.particleRadius);
  const [particleState, setParticleState] = useState("scattered");
  const [performanceLevel, setPerformanceLevel] = useState(DEFAULT_CONTROLS.performanceLevel);
  const [regenerationKey, setRegenerationKey] = useState(0);
  const [renderMode, setRenderMode] = useState(DEFAULT_CONTROLS.renderMode);
  const [samplingMode, setSamplingMode] = useState(DEFAULT_CONTROLS.samplingMode);
  const [scatterStrength, setScatterStrength] = useState(DEFAULT_CONTROLS.scatterStrength);
  const [showOriginalOverlay, setShowOriginalOverlay] = useState(
    DEFAULT_CONTROLS.showOriginalOverlay,
  );

  const handleHandData = useCallback((nextHandData) => {
    setHandData(nextHandData);
  }, []);

  const handleFpsChange = useCallback((nextFps) => {
    setFps(nextFps);
  }, []);

  const handleParticleStateChange = useCallback((nextParticleState) => {
    setParticleState(nextParticleState);
  }, []);

  const handleSwitchDog = useCallback(() => {
    setCurrentDogIndex((index) => (index === 0 ? 1 : 0));
  }, []);

  const handleCanvasDebugChange = useCallback((nextDebug) => {
    setCanvasDebug(nextDebug);
  }, []);

  const handleDetectionFpsChange = useCallback((value) => {
    setDetectionFps(getAllowedValue(value, DETECTION_FPS_OPTIONS, DEFAULT_CONTROLS.detectionFps));
  }, []);

  const handleGlowStrengthChange = useCallback((value) => {
    setGlowStrength(clampNumber(value, 0, 20, DEFAULT_CONTROLS.glowStrength));
  }, []);

  const handleImageSizeChange = useCallback((value) => {
    setImageSize(getAllowedValue(value, IMAGE_SIZE_OPTIONS, DEFAULT_CONTROLS.imageSize));
  }, []);

  const handleParticleRadiusChange = useCallback((value) => {
    setParticleRadius(clampNumber(value, 0.8, 3, DEFAULT_CONTROLS.particleRadius));
  }, []);

  const handleOverlayOpacityChange = useCallback((value) => {
    setOverlayOpacity(clampNumber(value, 0, 1, DEFAULT_CONTROLS.overlayOpacity));
  }, []);

  const handlePerformanceLevelChange = useCallback((value) => {
    setPerformanceLevel(
      getAllowedValue(value, PERFORMANCE_LEVELS, DEFAULT_CONTROLS.performanceLevel),
    );
  }, []);

  const handleScatterStrengthChange = useCallback((value) => {
    setScatterStrength(
      getAllowedValue(value, SCATTER_STRENGTH_OPTIONS, DEFAULT_CONTROLS.scatterStrength),
    );
  }, []);

  const handleRenderModeChange = useCallback((value) => {
    setRenderMode(getAllowedValue(value, RENDER_MODE_OPTIONS, DEFAULT_CONTROLS.renderMode));
  }, []);

  const handleSamplingModeChange = useCallback((value) => {
    setSamplingMode(getAllowedValue(value, SAMPLING_MODE_OPTIONS, DEFAULT_CONTROLS.samplingMode));
  }, []);

  const handleResetControls = useCallback(() => {
    setControlWarning("");
    setDetectionFps(DEFAULT_CONTROLS.detectionFps);
    setForcedMode("auto");
    setGlowEnabled(DEFAULT_CONTROLS.glowEnabled);
    setGlowStrength(DEFAULT_CONTROLS.glowStrength);
    setImageSize(DEFAULT_CONTROLS.imageSize);
    setOverlayOpacity(DEFAULT_CONTROLS.overlayOpacity);
    setParticleRadius(DEFAULT_CONTROLS.particleRadius);
    setPerformanceLevel(DEFAULT_CONTROLS.performanceLevel);
    setRenderMode(DEFAULT_CONTROLS.renderMode);
    setSamplingMode(DEFAULT_CONTROLS.samplingMode);
    setScatterStrength(DEFAULT_CONTROLS.scatterStrength);
    setShowOriginalOverlay(DEFAULT_CONTROLS.showOriginalOverlay);
    setRegenerationKey((key) => key + 1);
  }, []);

  const handleForceFormDog = useCallback(() => {
    setForcedMode("formed");
  }, []);

  const handleForceScatter = useCallback(() => {
    setForcedMode("scattered");
  }, []);

  const toggleCameraMode = useCallback(() => {
    setCameraMode((mode) => (mode === "hidden" ? "ghost" : "hidden"));
  }, []);

  const gestureLabel = useMemo(() => {
    if (!handData?.gesture) {
      return EMPTY_GESTURE.label;
    }

    return handData.gesture.label;
  }, [handData]);

  const gestureStatus = useMemo(() => {
    const type = handData?.gesture?.type;

    if (type === "fist" || type === "pointing" || type === "open_palm") {
      return type;
    }

    return "idle";
  }, [handData]);
  const {
    cooldownRemaining,
    indexTipX,
    isCoolingDown,
    switchDetected,
    swingDistance,
  } = useGestureSwitch({
    gestureStatus,
    handData,
    onSwitch: handleSwitchDog,
  });
  const currentImageLabel = currentDogIndex === 0 ? "Dog 1" : "Dog 2";

  useEffect(() => {
    const issues = [];
    const safeParticleRadius = clampNumber(
      particleRadius,
      0.8,
      3,
      DEFAULT_CONTROLS.particleRadius,
    );
    const safeGlowStrength = clampNumber(glowStrength, 0, 20, DEFAULT_CONTROLS.glowStrength);
    const safePerformanceLevel = getAllowedValue(
      performanceLevel,
      PERFORMANCE_LEVELS,
      DEFAULT_CONTROLS.performanceLevel,
    );
    const safeImageSize = getAllowedValue(imageSize, IMAGE_SIZE_OPTIONS, DEFAULT_CONTROLS.imageSize);
    const safeScatterStrength = getAllowedValue(
      scatterStrength,
      SCATTER_STRENGTH_OPTIONS,
      DEFAULT_CONTROLS.scatterStrength,
    );
    const safeRenderMode = getAllowedValue(
      renderMode,
      RENDER_MODE_OPTIONS,
      DEFAULT_CONTROLS.renderMode,
    );
    const safeSamplingMode = getAllowedValue(
      samplingMode,
      SAMPLING_MODE_OPTIONS,
      DEFAULT_CONTROLS.samplingMode,
    );
    const safeDetectionFps = getAllowedValue(
      detectionFps,
      DETECTION_FPS_OPTIONS,
      DEFAULT_CONTROLS.detectionFps,
    );
    const safeOverlayOpacity = clampNumber(
      overlayOpacity,
      0,
      1,
      DEFAULT_CONTROLS.overlayOpacity,
    );

    if (safeParticleRadius !== particleRadius) {
      issues.push("Particle Radius");
      setParticleRadius(DEFAULT_CONTROLS.particleRadius);
    }

    if (safeGlowStrength !== glowStrength) {
      issues.push("Glow Strength");
      setGlowStrength(DEFAULT_CONTROLS.glowStrength);
    }

    if (safePerformanceLevel !== performanceLevel) {
      issues.push("Density");
      setPerformanceLevel(DEFAULT_CONTROLS.performanceLevel);
    }

    if (safeImageSize !== imageSize) {
      issues.push("Image Size");
      setImageSize(DEFAULT_CONTROLS.imageSize);
    }

    if (safeScatterStrength !== scatterStrength) {
      issues.push("Scatter Strength");
      setScatterStrength(DEFAULT_CONTROLS.scatterStrength);
    }

    if (safeDetectionFps !== detectionFps) {
      issues.push("Detection FPS");
      setDetectionFps(DEFAULT_CONTROLS.detectionFps);
    }

    if (safeRenderMode !== renderMode) {
      issues.push("Render Mode");
      setRenderMode(DEFAULT_CONTROLS.renderMode);
    }

    if (safeSamplingMode !== samplingMode) {
      issues.push("Sampling Mode");
      setSamplingMode(DEFAULT_CONTROLS.samplingMode);
    }

    if (safeOverlayOpacity !== overlayOpacity) {
      issues.push("Overlay Opacity");
      setOverlayOpacity(DEFAULT_CONTROLS.overlayOpacity);
    }

    if (issues.length) {
      setDetectionFps(DEFAULT_CONTROLS.detectionFps);
      setGlowEnabled(DEFAULT_CONTROLS.glowEnabled);
      setGlowStrength(DEFAULT_CONTROLS.glowStrength);
      setImageSize(DEFAULT_CONTROLS.imageSize);
      setOverlayOpacity(DEFAULT_CONTROLS.overlayOpacity);
      setParticleRadius(DEFAULT_CONTROLS.particleRadius);
      setPerformanceLevel(DEFAULT_CONTROLS.performanceLevel);
      setRenderMode(DEFAULT_CONTROLS.renderMode);
      setSamplingMode(DEFAULT_CONTROLS.samplingMode);
      setScatterStrength(DEFAULT_CONTROLS.scatterStrength);
      setShowOriginalOverlay(DEFAULT_CONTROLS.showOriginalOverlay);
      setControlWarning(`Invalid controls restored: ${issues.join(", ")}`);
      setRegenerationKey((key) => key + 1);
    }
  }, [
    detectionFps,
    glowStrength,
    imageSize,
    overlayOpacity,
    particleRadius,
    performanceLevel,
    renderMode,
    samplingMode,
    scatterStrength,
  ]);

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key.toLowerCase() !== "n") {
        return;
      }

      const target = event.target;

      if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) {
        return;
      }

      handleSwitchDog();
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [handleSwitchDog]);

  return (
    <main className="app-shell">
      <ParticleCanvas
        currentImageIndex={currentDogIndex}
        forcedMode={forcedMode}
        glowEnabled={glowEnabled}
        glowStrength={glowStrength}
        handData={handData}
        imageSize={imageSize}
        cameraMirrored
        onDebugChange={handleCanvasDebugChange}
        onFpsChange={handleFpsChange}
        onParticleStateChange={handleParticleStateChange}
        overlayOpacity={overlayOpacity}
        particleRadius={particleRadius}
        performanceLevel={performanceLevel}
        regenerationKey={regenerationKey}
        renderMode={renderMode}
        samplingMode={samplingMode}
        scatterStrength={scatterStrength}
        showOriginalOverlay={showOriginalOverlay}
      />
      <div className="interface-layer">
        <HandTracker
          canvasDebug={canvasDebug}
          cameraMode={cameraMode}
          controlWarning={controlWarning}
          currentImageLabel={currentImageLabel}
          cooldownRemaining={cooldownRemaining}
          detectionFps={detectionFps}
          forcedMode={forcedMode}
          fps={fps}
          gestureStatus={gestureStatus}
          gestureLabel={gestureLabel}
          glowEnabled={glowEnabled}
          glowStrength={glowStrength}
          imageSize={imageSize}
          indexTipX={indexTipX}
          isCoolingDown={isCoolingDown}
          onHandData={handleHandData}
          onDetectionFpsChange={handleDetectionFpsChange}
          onForceFormDog={handleForceFormDog}
          onForceScatter={handleForceScatter}
          onGlowChange={setGlowEnabled}
          onGlowStrengthChange={handleGlowStrengthChange}
          onImageSizeChange={handleImageSizeChange}
          onNextDog={handleSwitchDog}
          onOverlayOpacityChange={handleOverlayOpacityChange}
          onParticleRadiusChange={handleParticleRadiusChange}
          onPerformanceLevelChange={handlePerformanceLevelChange}
          onResetControls={handleResetControls}
          onRenderModeChange={handleRenderModeChange}
          onSamplingModeChange={handleSamplingModeChange}
          onScatterStrengthChange={handleScatterStrengthChange}
          onShowOriginalOverlayChange={setShowOriginalOverlay}
          onToggleCameraMode={toggleCameraMode}
          overlayOpacity={overlayOpacity}
          particleState={particleState}
          particleRadius={particleRadius}
          performanceLevel={performanceLevel}
          renderMode={renderMode}
          samplingMode={samplingMode}
          scatterStrength={scatterStrength}
          showOriginalOverlay={showOriginalOverlay}
          swingDistance={swingDistance}
          switchDetected={switchDetected}
          videoRef={videoRef}
        />
      </div>
    </main>
  );
}

export default App;
