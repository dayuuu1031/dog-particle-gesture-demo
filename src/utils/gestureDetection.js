export const EMPTY_GESTURE = {
  confidence: 0,
  indexTip: null,
  label: "idle",
  palmCenter: null,
  type: "idle",
  velocity: { x: 0, y: 0, speed: 0 },
};

const FINGER_JOINTS = {
  index: [5, 6, 7, 8],
  middle: [9, 10, 11, 12],
  ring: [13, 14, 15, 16],
  pinky: [17, 18, 19, 20],
};

function distance(a, b) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  const dz = (a.z ?? 0) - (b.z ?? 0);
  return Math.hypot(dx, dy, dz);
}

function getPalmCenter(landmarks) {
  return {
    x: (landmarks[0].x + landmarks[5].x + landmarks[9].x + landmarks[13].x + landmarks[17].x) / 5,
    y: (landmarks[0].y + landmarks[5].y + landmarks[9].y + landmarks[13].y + landmarks[17].y) / 5,
    z:
      ((landmarks[0].z ?? 0) +
        (landmarks[5].z ?? 0) +
        (landmarks[9].z ?? 0) +
        (landmarks[13].z ?? 0) +
        (landmarks[17].z ?? 0)) /
      5,
  };
}

function angleBetween(a, b, c) {
  const ab = { x: a.x - b.x, y: a.y - b.y, z: (a.z ?? 0) - (b.z ?? 0) };
  const cb = { x: c.x - b.x, y: c.y - b.y, z: (c.z ?? 0) - (b.z ?? 0) };
  const dot = ab.x * cb.x + ab.y * cb.y + ab.z * cb.z;
  const abLength = Math.hypot(ab.x, ab.y, ab.z);
  const cbLength = Math.hypot(cb.x, cb.y, cb.z);
  const cosine = dot / Math.max(abLength * cbLength, Number.EPSILON);
  return Math.acos(Math.max(-1, Math.min(1, cosine))) * (180 / Math.PI);
}

function getFingerState(landmarks, fingerName, palmCenter, palmSize) {
  const [mcpIndex, pipIndex, dipIndex, tipIndex] = FINGER_JOINTS[fingerName];
  const wrist = landmarks[0];
  const mcp = landmarks[mcpIndex];
  const pip = landmarks[pipIndex];
  const dip = landmarks[dipIndex];
  const tip = landmarks[tipIndex];
  const wristToTip = distance(wrist, tip) / palmSize;
  const wristToPip = distance(wrist, pip) / palmSize;
  const tipToPalm = distance(tip, palmCenter) / palmSize;
  const lift = (pip.y - tip.y) / palmSize;
  const pipAngle = angleBetween(mcp, pip, dip);
  const dipAngle = angleBetween(pip, dip, tip);
  const straightEnough = pipAngle > 142 && dipAngle > 142;
  const liftedEnough = lift > 0.12;
  const farFromPalm = tipToPalm > 1.2;
  const beyondPip = wristToTip > wristToPip + 0.12;
  const extended = (beyondPip && farFromPalm && (straightEnough || tipToPalm > 1.42)) || liftedEnough;
  const curled = !extended && (tipToPalm < 1.28 || pipAngle < 128 || dipAngle < 132);

  return {
    curled,
    extended,
    lift,
    tipToPalm,
  };
}

function getVelocity(indexTip, previousIndexTip) {
  if (!indexTip || !previousIndexTip) {
    return { x: 0, y: 0, speed: 0 };
  }

  const x = indexTip.x - previousIndexTip.x;
  const y = indexTip.y - previousIndexTip.y;

  return {
    x,
    y,
    speed: Math.hypot(x, y),
  };
}

export function detectGesture(landmarks, previousIndexTip) {
  if (!landmarks?.length) {
    return EMPTY_GESTURE;
  }

  const wrist = landmarks[0];
  const palmCenter = getPalmCenter(landmarks);
  const palmSize = Math.max(distance(wrist, landmarks[9]), 0.0001);
  const indexTip = landmarks[8];
  const velocity = getVelocity(indexTip, previousIndexTip);
  const fingers = {
    index: getFingerState(landmarks, "index", palmCenter, palmSize),
    middle: getFingerState(landmarks, "middle", palmCenter, palmSize),
    ring: getFingerState(landmarks, "ring", palmCenter, palmSize),
    pinky: getFingerState(landmarks, "pinky", palmCenter, palmSize),
  };
  let extendedCount = 0;
  let curledCount = 0;

  if (fingers.index.extended) extendedCount += 1;
  if (fingers.middle.extended) extendedCount += 1;
  if (fingers.ring.extended) extendedCount += 1;
  if (fingers.pinky.extended) extendedCount += 1;
  if (fingers.index.curled) curledCount += 1;
  if (fingers.middle.curled) curledCount += 1;
  if (fingers.ring.curled) curledCount += 1;
  if (fingers.pinky.curled) curledCount += 1;

  const averageTipToPalm =
    (fingers.index.tipToPalm +
      fingers.middle.tipToPalm +
      fingers.ring.tipToPalm +
      fingers.pinky.tipToPalm) /
    4;
  const fingerSpread = distance(landmarks[8], landmarks[20]) / palmSize;
  const indexLifted = landmarks[8].y < landmarks[6].y - palmSize * 0.08;
  const indexClearlyOut =
    fingers.index.extended ||
    indexLifted ||
    distance(wrist, landmarks[8]) > distance(wrist, landmarks[6]) + palmSize * 0.08;
  const nonIndexCurledCount =
    (fingers.middle.curled ? 1 : 0) +
    (fingers.ring.curled ? 1 : 0) +
    (fingers.pinky.curled ? 1 : 0);

  if (curledCount >= 3 && extendedCount <= 1 && averageTipToPalm < 1.36 && !indexClearlyOut) {
    return {
      confidence: Math.min(1, 0.68 + curledCount * 0.08),
      fingers,
      indexTip,
      label: "fist",
      palmCenter,
      type: "fist",
      velocity,
    };
  }

  if (extendedCount >= 3 && averageTipToPalm > 1.38 && fingerSpread > 1.12) {
    return {
      confidence: Math.min(1, 0.62 + extendedCount * 0.08),
      fingers,
      indexTip,
      label: "open_palm",
      palmCenter,
      type: "open_palm",
      velocity,
    };
  }

  if (indexClearlyOut && extendedCount < 4) {
    return {
      confidence: Math.min(1, 0.68 + nonIndexCurledCount * 0.07 + (indexLifted ? 0.1 : 0)),
      fingers,
      indexTip,
      label: "pointing",
      palmCenter,
      type: "pointing",
      velocity,
    };
  }

  return {
    confidence: 0.34,
    fingers,
    indexTip,
    label: "idle",
    palmCenter,
    type: "idle",
    velocity,
  };
}
