import { useEffect, useRef, useState } from "react";

const COOLDOWN_MS = 1300;
const NOTICE_MS = 1000;
const SAMPLE_WINDOW_MS = 800;
const MIN_HORIZONTAL_SPREAD = 0.12;

function getSwingDistance(samples) {
  if (!samples.length) {
    return 0;
  }

  let minX = samples[0].x;
  let maxX = samples[0].x;

  for (let index = 1; index < samples.length; index += 1) {
    const x = samples[index].x;
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
  }

  return maxX - minX;
}

export function useGestureSwitch({ gestureStatus, handData, onSwitch }) {
  const [debugState, setDebugState] = useState({
    cooldownRemaining: 0,
    indexTipX: null,
    isCoolingDown: false,
    switchDetected: false,
    swingDistance: 0,
  });
  const lastSwitchTimeRef = useRef(-Infinity);
  const noticeTimeoutRef = useRef(0);
  const onSwitchRef = useRef(onSwitch);
  const samplesRef = useRef([]);

  useEffect(() => {
    onSwitchRef.current = onSwitch;
  }, [onSwitch]);

  useEffect(() => {
    const indexTip = handData?.gesture?.indexTip;
    const now = performance.now();
    const cooldownRemaining = Math.max(0, COOLDOWN_MS - (now - lastSwitchTimeRef.current));
    const isCoolingDown = cooldownRemaining > 0;

    if (gestureStatus !== "pointing" || !indexTip) {
      samplesRef.current.length = 0;
      setDebugState((state) => ({
        ...state,
        cooldownRemaining,
        indexTipX: indexTip?.x ?? null,
        isCoolingDown,
        swingDistance: 0,
      }));
      return;
    }

    const samples = samplesRef.current;
    const lastSample = samples[samples.length - 1];

    if (!lastSample || Math.abs(indexTip.x - lastSample.x) > 0.003) {
      samples.push({ t: now, x: indexTip.x });
    }

    while (samples.length && now - samples[0].t > SAMPLE_WINDOW_MS) {
      samples.shift();
    }

    const swingDistance = getSwingDistance(samples);
    const shouldSwitch = !isCoolingDown && swingDistance >= MIN_HORIZONTAL_SPREAD;

    setDebugState((state) => ({
      ...state,
      cooldownRemaining,
      indexTipX: indexTip.x,
      isCoolingDown,
      swingDistance,
    }));

    if (!shouldSwitch) {
      return;
    }

    lastSwitchTimeRef.current = now;
    samples.length = 0;
    setDebugState({
      cooldownRemaining: COOLDOWN_MS,
      indexTipX: indexTip.x,
      isCoolingDown: true,
      switchDetected: true,
      swingDistance,
    });
    onSwitchRef.current?.();

    if (noticeTimeoutRef.current) {
      window.clearTimeout(noticeTimeoutRef.current);
    }

    noticeTimeoutRef.current = window.setTimeout(() => {
      setDebugState((state) => ({
        ...state,
        switchDetected: false,
      }));
      noticeTimeoutRef.current = 0;
    }, NOTICE_MS);
  }, [gestureStatus, handData]);

  useEffect(() => {
    return () => {
      if (noticeTimeoutRef.current) {
        window.clearTimeout(noticeTimeoutRef.current);
      }
    };
  }, []);

  return debugState;
}
