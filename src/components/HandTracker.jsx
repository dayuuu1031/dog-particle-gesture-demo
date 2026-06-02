import {
  AlertTriangle,
  Camera,
  Eye,
  EyeOff,
  Gauge,
  Hand,
  Image,
  Loader2,
  Power,
  SlidersHorizontal,
} from "lucide-react";
import { useHandTracking } from "../hooks/useHandTracking.js";

const PERFORMANCE_LEVELS = ["low", "medium", "high"];
const DETECTION_FPS_OPTIONS = [15, 24];
const IMAGE_SIZE_OPTIONS = ["small", "medium", "large"];
const RENDER_MODE_OPTIONS = [
  "hybrid",
  "particles-only",
  "clear-image-assist",
  "pixel-mosaic",
  "debug-target-points",
];
const RENDER_MODE_LABELS = {
  "clear-image-assist": "Assist",
  "debug-target-points": "Targets",
  hybrid: "Hybrid",
  "particles-only": "Dots",
  "pixel-mosaic": "Mosaic",
};
const SAMPLING_MODE_OPTIONS = ["uniform", "weighted", "no-background-filter"];
const SAMPLING_MODE_LABELS = {
  "no-background-filter": "No Filter",
  uniform: "Uniform",
  weighted: "Weighted",
};
const SCATTER_STRENGTH_OPTIONS = ["low", "medium", "high"];

function formatNumber(value, digits = 2) {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) {
    return "--";
  }

  return Number(value).toFixed(digits);
}

function formatSize(width, height, digits = 0) {
  if (!Number.isFinite(Number(width)) || !Number.isFinite(Number(height))) {
    return "--";
  }

  return `${Number(width).toFixed(digits)}x${Number(height).toFixed(digits)}`;
}

function formatBounds(bounds) {
  if (!bounds) {
    return "--";
  }

  return `${formatNumber(bounds.width, 0)}x${formatNumber(bounds.height, 0)} @ ${formatNumber(bounds.minX, 0)},${formatNumber(bounds.minY, 0)}`;
}

function formatAverageColor(color) {
  if (!color) {
    return "--";
  }

  return `rgb(${Math.round(color.r ?? 0)}, ${Math.round(color.g ?? 0)}, ${Math.round(color.b ?? 0)})`;
}

function HandTracker({
  canvasDebug,
  cameraMode,
  controlWarning,
  currentImageLabel,
  cooldownRemaining,
  detectionFps,
  forcedMode,
  fps,
  gestureStatus,
  gestureLabel,
  glowEnabled,
  glowStrength,
  imageSize,
  indexTipX,
  isCoolingDown,
  onHandData,
  onDetectionFpsChange,
  onForceFormDog,
  onForceScatter,
  onGlowChange,
  onGlowStrengthChange,
  onImageSizeChange,
  onNextDog,
  onOverlayOpacityChange,
  onParticleRadiusChange,
  onPerformanceLevelChange,
  onResetControls,
  onRenderModeChange,
  onSamplingModeChange,
  onScatterStrengthChange,
  onShowOriginalOverlayChange,
  onToggleCameraMode,
  overlayOpacity,
  particleState,
  particleRadius,
  performanceLevel,
  renderMode,
  samplingMode,
  scatterStrength,
  showOriginalOverlay,
  swingDistance,
  switchDetected,
  videoRef,
}) {
  const { error, isSupported, start, status, stop } = useHandTracking({
    detectionFps,
    onHandData,
    videoRef,
  });
  const isLoading = status === "loading";
  const isRunning = status === "running";
  const hasError = status === "error";
  const shouldOffsetStartPanel = forcedMode === "formed" || renderMode === "debug-target-points";
  const recognitionStatus = isRunning ? gestureStatus : "idle";
  const lastCanvasError = canvasDebug?.lastError && canvasDebug.lastError !== "none"
    ? canvasDebug.lastError
    : controlWarning;
  const handleGlowStrengthInput = (event) => {
    onGlowStrengthChange(Number(event.currentTarget.value));
  };

  return (
    <>
      <video
        aria-hidden="true"
        className={`camera-feed camera-feed--${isRunning ? cameraMode : "hidden"}`}
        muted
        playsInline
        ref={videoRef}
      />

      <section className="hud-panel hud-panel--top" aria-live="polite">
        <div className="status-chip">
          <Hand size={16} strokeWidth={2.2} />
          <span>{isRunning ? gestureLabel : "未启动"}</span>
        </div>
        <div className="status-chip status-chip--code">
          <span>{recognitionStatus}</span>
        </div>
        <div className="status-chip status-chip--metric">
          <Gauge size={16} strokeWidth={2.2} />
          <span>{fps || 0} FPS</span>
        </div>
        {switchDetected ? (
          <div className="status-chip status-chip--switch">
            <span>switch gesture detected</span>
          </div>
        ) : null}

        {isRunning ? (
          <div className="hud-actions">
            <button
              aria-label={cameraMode === "hidden" ? "显示半透明摄像头" : "隐藏摄像头"}
              className="icon-button"
              onClick={onToggleCameraMode}
              title={cameraMode === "hidden" ? "显示半透明摄像头" : "隐藏摄像头"}
              type="button"
            >
              {cameraMode === "hidden" ? <Eye size={18} /> : <EyeOff size={18} />}
            </button>
            <button
              aria-label="停止摄像头"
              className="icon-button icon-button--danger"
              onClick={stop}
              title="停止摄像头"
              type="button"
            >
              <Power size={18} />
            </button>
          </div>
        ) : null}
      </section>

      <section className="hud-panel performance-panel" aria-label="性能面板">
        <div className="panel-heading">
          <SlidersHorizontal size={16} strokeWidth={2.2} />
          <span>Performance</span>
        </div>

        <div className="info-grid">
          <div className="info-item">
            <span>Image</span>
            <strong>
              <Image size={14} strokeWidth={2.2} />
              {currentImageLabel}
            </strong>
          </div>
          <div className="info-item">
            <span>Gesture</span>
            <strong>{recognitionStatus}</strong>
          </div>
          <div className="info-item">
            <span>Particles</span>
            <strong>{particleState}</strong>
          </div>
          <div className="info-item">
            <span>Index X</span>
            <strong>{formatNumber(indexTipX, 3)}</strong>
          </div>
          <div className="info-item">
            <span>Swing</span>
            <strong>{formatNumber(swingDistance, 3)}</strong>
          </div>
          <div className="info-item">
            <span>Cooldown</span>
            <strong>{isCoolingDown ? `${Math.ceil(cooldownRemaining)}ms` : "ready"}</strong>
          </div>
        </div>

        <div className="debug-grid" aria-label="粒子调试信息">
          <div className="debug-item">
            <span>Count</span>
            <strong>{canvasDebug?.particleCount ?? 0}</strong>
          </div>
          <div className="debug-item">
            <span>Path</span>
            <strong>{canvasDebug?.currentImagePath ?? "--"}</strong>
          </div>
          <div className="debug-item">
            <span>Radius</span>
            <strong>{formatNumber(canvasDebug?.particleRadius ?? particleRadius, 2)}</strong>
          </div>
          <div className="debug-item">
            <span>Glow</span>
            <strong>{formatNumber(canvasDebug?.glowStrength ?? glowStrength, 1)}</strong>
          </div>
          <div className="debug-item">
            <span>Alpha</span>
            <strong>{formatNumber(canvasDebug?.alpha, 2)}</strong>
          </div>
          <div className="debug-item">
            <span>Mode</span>
            <strong>{canvasDebug?.renderMode ?? renderMode}</strong>
          </div>
          <div className="debug-item">
            <span>Loaded</span>
            <strong>{canvasDebug?.imageLoaded ? "true" : "false"}</strong>
          </div>
          <div className="debug-item">
            <span>Force</span>
            <strong>{forcedMode}</strong>
          </div>
          <div className="debug-item">
            <span>Natural</span>
            <strong>{formatSize(canvasDebug?.naturalWidth, canvasDebug?.naturalHeight)}</strong>
          </div>
          <div className="debug-item">
            <span>Generated</span>
            <strong>{canvasDebug?.generatedParticlesCount ?? 0}</strong>
          </div>
          <div className="debug-item">
            <span>Requested</span>
            <strong>{canvasDebug?.requestedDensity ?? "--"}</strong>
          </div>
          <div className="debug-item">
            <span>Samples</span>
            <strong>{canvasDebug?.actualSampleCount ?? "--"}</strong>
          </div>
          <div className="debug-item">
            <span>Strategy</span>
            <strong>{canvasDebug?.sampleStrategy ?? "--"}</strong>
          </div>
          <div className="debug-item">
            <span>Sampling</span>
            <strong>{canvasDebug?.samplingMode ?? samplingMode}</strong>
          </div>
          <div className="debug-item">
            <span>Target</span>
            <strong>
              {formatSize(canvasDebug?.targetRenderWidth, canvasDebug?.targetRenderHeight)}
            </strong>
          </div>
          <div className="debug-item">
            <span>Canvas</span>
            <strong>{formatSize(canvasDebug?.canvasWidth, canvasDebug?.canvasHeight)}</strong>
          </div>
          <div className="debug-item">
            <span>DPR</span>
            <strong>{formatNumber(canvasDebug?.devicePixelRatio, 2)}</strong>
          </div>
          <div className="debug-item">
            <span>Drawn</span>
            <strong>{canvasDebug?.particlesDrawnThisFrame ?? 0}</strong>
          </div>
          <div className="debug-item">
            <span>AvgTarget</span>
            <strong>{formatNumber(canvasDebug?.averageDistanceToTarget, 1)}</strong>
          </div>
          <div className="debug-item">
            <span>MaxTarget</span>
            <strong>{formatNumber(canvasDebug?.maxDistanceToTarget, 1)}</strong>
          </div>
          <div className="debug-item">
            <span>AvgScatter</span>
            <strong>{formatNumber(canvasDebug?.averageDistanceToScatter, 1)}</strong>
          </div>
          <div className="debug-item">
            <span>DrawMode</span>
            <strong>{canvasDebug?.drawMode ?? "--"}</strong>
          </div>
          <div className="debug-item">
            <span>Overlay</span>
            <strong>{formatNumber(canvasDebug?.overlayAlpha, 2)}</strong>
          </div>
          <div className="debug-item">
            <span>Colors</span>
            <strong>{canvasDebug?.colorStats?.uniqueColorApproxCount ?? "--"}</strong>
          </div>
          <div className="debug-item">
            <span>AvgColor</span>
            <strong>{formatAverageColor(canvasDebug?.colorStats?.averageColor)}</strong>
          </div>
          <div className="debug-item">
            <span>BgSkip</span>
            <strong>{canvasDebug?.colorStats?.backgroundSkippedCount ?? "--"}</strong>
          </div>
          <div className="debug-item">
            <span>Transparent</span>
            <strong>{canvasDebug?.colorStats?.transparentSkippedCount ?? "--"}</strong>
          </div>
          <div className="debug-item debug-item--wide">
            <span>Bounds</span>
            <strong>{formatBounds(canvasDebug?.targetBounds)}</strong>
          </div>
          <div className="debug-item debug-item--wide">
            <span>LoadError</span>
            <strong>{canvasDebug?.loadError ?? "none"}</strong>
          </div>
        </div>

        {lastCanvasError ? <p className="debug-error">{lastCanvasError}</p> : null}

        <div className="control-group">
          <span className="control-label">Particle Density</span>
          <div className="segmented-control">
            {PERFORMANCE_LEVELS.map((level) => (
              <button
                className={level === performanceLevel ? "segment segment--active" : "segment"}
                key={level}
                onClick={() => onPerformanceLevelChange(level)}
                type="button"
              >
                {level[0].toUpperCase() + level.slice(1)}
              </button>
            ))}
          </div>
        </div>

        <div className="control-group">
          <span className="control-label">Image Size</span>
          <div className="segmented-control">
            {IMAGE_SIZE_OPTIONS.map((option) => (
              <button
                className={option === imageSize ? "segment segment--active" : "segment"}
                key={option}
                onClick={() => onImageSizeChange(option)}
                type="button"
              >
                {option[0].toUpperCase() + option.slice(1)}
              </button>
            ))}
          </div>
        </div>

        <div className="control-group">
          <span className="control-label">Scatter Strength</span>
          <div className="segmented-control">
            {SCATTER_STRENGTH_OPTIONS.map((option) => (
              <button
                className={option === scatterStrength ? "segment segment--active" : "segment"}
                key={option}
                onClick={() => onScatterStrengthChange(option)}
                type="button"
              >
                {option[0].toUpperCase() + option.slice(1)}
              </button>
            ))}
          </div>
        </div>

        <div className="control-group">
          <span className="control-label">Sampling Mode</span>
          <div className="segmented-control">
            {SAMPLING_MODE_OPTIONS.map((option) => (
              <button
                className={option === samplingMode ? "segment segment--active" : "segment"}
                key={option}
                onClick={() => onSamplingModeChange(option)}
                type="button"
              >
                {SAMPLING_MODE_LABELS[option]}
              </button>
            ))}
          </div>
        </div>

        <div className="control-group">
          <span className="control-label">Render Mode</span>
          <div className="segmented-control segmented-control--five">
            {RENDER_MODE_OPTIONS.map((option) => (
              <button
                className={option === renderMode ? "segment segment--active" : "segment"}
                key={option}
                onClick={() => onRenderModeChange(option)}
                type="button"
              >
                {RENDER_MODE_LABELS[option]}
              </button>
            ))}
          </div>
        </div>

        <label className="range-control">
          <span className="control-label">Particle Radius</span>
          <strong>{formatNumber(particleRadius, 2)}px</strong>
          <input
            max="3"
            min="0.8"
            onChange={(event) => onParticleRadiusChange(Number(event.target.value))}
            step="0.05"
            type="range"
            value={particleRadius}
          />
        </label>

        <div className="range-control">
          <span className="control-label">Glow Strength</span>
          <strong>{formatNumber(glowStrength, 0)}</strong>
          <input
            aria-label="Glow Strength"
            max="20"
            min="0"
            onChange={handleGlowStrengthInput}
            onInput={handleGlowStrengthInput}
            step="1"
            type="range"
            value={glowStrength}
          />
          <div className="range-presets" aria-label="Glow Strength 快捷值">
            {[0, 6, 12].map((value) => (
              <button key={value} onClick={() => onGlowStrengthChange(value)} type="button">
                {value}
              </button>
            ))}
          </div>
        </div>

        <label className="range-control">
          <span className="control-label">Original Overlay Opacity</span>
          <strong>{formatNumber(overlayOpacity, 2)}</strong>
          <input
            max="1"
            min="0"
            onChange={(event) => onOverlayOpacityChange(Number(event.target.value))}
            step="0.05"
            type="range"
            value={overlayOpacity}
          />
        </label>

        <div className="control-group">
          <span className="control-label">Detection FPS</span>
          <div className="segmented-control segmented-control--two">
            {DETECTION_FPS_OPTIONS.map((option) => (
              <button
                className={option === detectionFps ? "segment segment--active" : "segment"}
                key={option}
                onClick={() => onDetectionFpsChange(option)}
                type="button"
              >
                {option}
              </button>
            ))}
          </div>
        </div>

        <div className="toggle-grid">
          <label className="toggle-row">
            <span>Glow</span>
            <button
              aria-checked={glowEnabled}
              className={glowEnabled ? "switch switch--on" : "switch"}
              onClick={() => onGlowChange(!glowEnabled)}
              role="switch"
              type="button"
            >
              <span />
            </button>
          </label>

          <label className="toggle-row">
            <span>Camera</span>
            <button
              aria-checked={cameraMode === "ghost"}
              className={cameraMode === "ghost" ? "switch switch--on" : "switch"}
              onClick={onToggleCameraMode}
              role="switch"
              type="button"
            >
              <span />
            </button>
          </label>

          <label className="toggle-row">
            <span>Original</span>
            <button
              aria-checked={showOriginalOverlay}
              className={showOriginalOverlay ? "switch switch--on" : "switch"}
              onClick={() => onShowOriginalOverlayChange(!showOriginalOverlay)}
              role="switch"
              type="button"
            >
              <span />
            </button>
          </label>
        </div>

        <button className="next-dog-button" onClick={onNextDog} type="button">
          Next Dog
        </button>

        <div className="debug-actions">
          <button className="panel-button" onClick={onForceFormDog} type="button">
            Force Form Dog
          </button>
          <button className="panel-button" onClick={onForceScatter} type="button">
            Force Scatter
          </button>
          <button className="panel-button panel-button--muted" onClick={onResetControls} type="button">
            Reset Controls
          </button>
        </div>
      </section>

      {!isRunning ? (
        <section
          className={shouldOffsetStartPanel ? "start-panel start-panel--debug-offset" : "start-panel"}
        >
          <div className="start-mark">
            {hasError ? <AlertTriangle size={32} /> : <Camera size={34} />}
          </div>

          <div className="start-copy">
            <p className="eyebrow">HAND PARTICLE SYSTEM</p>
            <h1>Web 手势粒子 Demo</h1>
            <p>
              点击启动后浏览器会请求摄像头权限，识别过程在本地页面实时完成。
            </p>
          </div>

          {hasError ? <p className="error-text">{error}</p> : null}
          {!isSupported ? (
            <p className="error-text">
              当前浏览器不支持摄像头访问，请换用新版 Chrome、Edge 或 Safari。
            </p>
          ) : null}

          <button
            className="start-button"
            disabled={isLoading || !isSupported}
            onClick={start}
            type="button"
          >
            {isLoading ? <Loader2 className="spin" size={20} /> : <Camera size={20} />}
            <span>{isLoading ? "正在初始化" : hasError ? "重新启动" : "启动摄像头"}</span>
          </button>
        </section>
      ) : null}
    </>
  );
}

export default HandTracker;
