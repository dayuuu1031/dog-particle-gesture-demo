import { useCallback, useEffect, useRef, useState } from "react";
import { FilesetResolver, HandLandmarker } from "@mediapipe/tasks-vision";
import { EMPTY_GESTURE, detectGesture } from "../utils/gestureDetection.js";

const WASM_ASSET_PATH =
  "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm";
const HAND_MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/latest/hand_landmarker.task";

const cameraConstraints = {
  audio: false,
  video: {
    facingMode: "user",
    width: { ideal: 640, max: 640 },
    height: { ideal: 480, max: 480 },
    frameRate: { ideal: 24, max: 30 },
  },
};

function getCameraErrorMessage(error) {
  if (!navigator.mediaDevices?.getUserMedia) {
    return "当前浏览器不支持摄像头访问，请换用新版 Chrome、Edge 或 Safari。";
  }

  if (error?.name === "NotAllowedError" || error?.name === "SecurityError") {
    return "摄像头权限被拒绝。请在浏览器地址栏中重新允许摄像头权限。";
  }

  if (error?.name === "NotFoundError" || error?.name === "DevicesNotFoundError") {
    return "没有检测到可用摄像头，请连接摄像头后重试。";
  }

  if (error?.name === "NotReadableError" || error?.name === "TrackStartError") {
    return "摄像头正被其他应用占用，请关闭占用摄像头的应用后重试。";
  }

  return "摄像头或手势识别初始化失败，请刷新页面后重试。";
}

async function createHandLandmarker() {
  const vision = await FilesetResolver.forVisionTasks(WASM_ASSET_PATH);

  const baseOptions = {
    modelAssetPath: HAND_MODEL_URL,
    delegate: "GPU",
  };

  try {
    return await HandLandmarker.createFromOptions(vision, {
      baseOptions,
      numHands: 1,
      minHandDetectionConfidence: 0.55,
      minHandPresenceConfidence: 0.55,
      minTrackingConfidence: 0.5,
      runningMode: "VIDEO",
    });
  } catch {
    return HandLandmarker.createFromOptions(vision, {
      baseOptions: {
        ...baseOptions,
        delegate: "CPU",
      },
      numHands: 1,
      minHandDetectionConfidence: 0.55,
      minHandPresenceConfidence: 0.55,
      minTrackingConfidence: 0.5,
      runningMode: "VIDEO",
    });
  }
}

export function useHandTracking({ detectionFps = 15, videoRef, onHandData }) {
  const [status, setStatus] = useState("idle");
  const [error, setError] = useState("");
  const detectorRef = useRef(null);
  const streamRef = useRef(null);
  const animationFrameRef = useRef(0);
  const detectionFpsRef = useRef(detectionFps);
  const hasHandRef = useRef(false);
  const isLoopRunningRef = useRef(false);
  const previousIndexTipRef = useRef(null);
  const startTokenRef = useRef(0);
  const statusRef = useRef("idle");
  const lastDetectTimeRef = useRef(0);
  const lastEmptyPublishTimeRef = useRef(0);
  const lastVideoTimeRef = useRef(-1);

  const isSupported = Boolean(navigator.mediaDevices?.getUserMedia);

  const updateStatus = useCallback((nextStatus) => {
    statusRef.current = nextStatus;
    setStatus(nextStatus);
  }, []);

  useEffect(() => {
    detectionFpsRef.current = detectionFps;
  }, [detectionFps]);

  const publishEmptyHand = useCallback(() => {
    hasHandRef.current = false;
    previousIndexTipRef.current = null;
    onHandData({
      landmarks: null,
      handedness: null,
      gesture: EMPTY_GESTURE,
      timestamp: performance.now(),
    });
  }, [onHandData]);

  const detectFrame = useCallback(() => {
    const video = videoRef.current;
    const detector = detectorRef.current;

    if (!video || !detector || !isLoopRunningRef.current) {
      return;
    }

    const now = performance.now();
    const detectInterval = 1000 / Math.max(1, detectionFpsRef.current);

    if (
      now - lastDetectTimeRef.current >= detectInterval &&
      video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA
    ) {
      if (video.currentTime !== lastVideoTimeRef.current) {
        lastDetectTimeRef.current = now;
        lastVideoTimeRef.current = video.currentTime;
        const result = detector.detectForVideo(video, now);
        const landmarks = result.landmarks?.[0] ?? null;

        if (landmarks) {
          const gesture = detectGesture(landmarks, previousIndexTipRef.current);
          hasHandRef.current = true;
          previousIndexTipRef.current = landmarks[8] ?? null;

          onHandData({
            landmarks,
            handedness: result.handednesses?.[0]?.[0] ?? null,
            gesture,
            timestamp: now,
          });
        } else {
          const shouldPublishEmpty =
            hasHandRef.current || now - lastEmptyPublishTimeRef.current > 1000;

          if (shouldPublishEmpty) {
            lastEmptyPublishTimeRef.current = now;
            publishEmptyHand();
          }
        }
      }
    }

    animationFrameRef.current = requestAnimationFrame(detectFrame);
  }, [onHandData, publishEmptyHand, videoRef]);

  const stop = useCallback(() => {
    startTokenRef.current += 1;
    isLoopRunningRef.current = false;

    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = 0;
    }

    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;

    detectorRef.current?.close?.();
    detectorRef.current = null;
    hasHandRef.current = false;
    lastDetectTimeRef.current = 0;
    lastEmptyPublishTimeRef.current = 0;
    lastVideoTimeRef.current = -1;

    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }

    publishEmptyHand();
    updateStatus("idle");
  }, [publishEmptyHand, updateStatus, videoRef]);

  const start = useCallback(async () => {
    if (statusRef.current === "loading" || statusRef.current === "running") {
      return;
    }

    if (!isSupported) {
      setError(getCameraErrorMessage());
      updateStatus("error");
      return;
    }

    setError("");
    updateStatus("loading");

    try {
      const startToken = startTokenRef.current + 1;
      startTokenRef.current = startToken;
      const stream = await navigator.mediaDevices.getUserMedia(cameraConstraints);

      if (startToken !== startTokenRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }

      streamRef.current = stream;

      const video = videoRef.current;
      if (!video) {
        throw new Error("Video element is not mounted.");
      }

      video.srcObject = stream;
      await video.play();

      const detector = await createHandLandmarker();

      if (startToken !== startTokenRef.current || statusRef.current !== "loading") {
        detector.close?.();
        stream.getTracks().forEach((track) => track.stop());
        return;
      }

      detectorRef.current = detector;
      hasHandRef.current = false;
      isLoopRunningRef.current = true;
      lastDetectTimeRef.current = 0;
      lastEmptyPublishTimeRef.current = 0;
      lastVideoTimeRef.current = -1;
      updateStatus("running");
      animationFrameRef.current = requestAnimationFrame(detectFrame);
    } catch (caughtError) {
      isLoopRunningRef.current = false;
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      detectorRef.current?.close?.();
      detectorRef.current = null;
      setError(getCameraErrorMessage(caughtError));
      updateStatus("error");
      publishEmptyHand();
    }
  }, [detectFrame, isSupported, publishEmptyHand, updateStatus, videoRef]);

  useEffect(() => {
    return () => {
      startTokenRef.current += 1;
      isLoopRunningRef.current = false;

      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }

      streamRef.current?.getTracks().forEach((track) => track.stop());
      detectorRef.current?.close?.();
    };
  }, []);

  return {
    error,
    isSupported,
    start,
    status,
    stop,
  };
}
