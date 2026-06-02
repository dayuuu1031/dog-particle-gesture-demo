const IMAGE_SIZE_RATIOS = {
  small: { height: 0.64, width: 0.52 },
  medium: { height: 0.74, width: 0.62 },
  large: { height: 0.84, width: 0.7 },
};

const SAMPLING_MODES = {
  noFilter: "no-background-filter",
  uniform: "uniform",
  weighted: "weighted",
};

function randomBetween(min, max) {
  return min + Math.random() * (max - min);
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.decoding = "async";
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`Failed to load ${src}`));
    image.src = src;
  });
}

function getSafeSamplingMode(samplingMode) {
  if (samplingMode === SAMPLING_MODES.weighted || samplingMode === "weighted-subject") {
    return SAMPLING_MODES.weighted;
  }

  if (samplingMode === SAMPLING_MODES.noFilter || samplingMode === "no-filter") {
    return SAMPLING_MODES.noFilter;
  }

  return SAMPLING_MODES.uniform;
}

function getImageBounds(image, width, height, imageSize) {
  const ratio = IMAGE_SIZE_RATIOS[imageSize] ?? IMAGE_SIZE_RATIOS.large;
  const safeWidth = Number.isFinite(width) && width > 0 ? width : window.innerWidth || 1280;
  const safeHeight = Number.isFinite(height) && height > 0 ? height : window.innerHeight || 720;
  const maxWidth = safeWidth * ratio.width;
  const maxHeight = safeHeight * ratio.height;
  const scale = Math.min(maxWidth / image.naturalWidth, maxHeight / image.naturalHeight);
  const displayWidth = image.naturalWidth * scale;
  const displayHeight = image.naturalHeight * scale;

  return {
    height: displayHeight,
    width: displayWidth,
    x: (safeWidth - displayWidth) * 0.5,
    y: (safeHeight - displayHeight) * 0.52,
  };
}

function shuffleInPlace(items) {
  for (let index = items.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    const item = items[index];
    items[index] = items[swapIndex];
    items[swapIndex] = item;
  }
}

function getLuminance(pixelData, pixelIndex) {
  return pixelData[pixelIndex] * 0.2126 + pixelData[pixelIndex + 1] * 0.7152 + pixelData[pixelIndex + 2] * 0.0722;
}

function getBorderColor(pixelData, canvasWidth, canvasHeight) {
  const step = Math.max(1, Math.floor(Math.min(canvasWidth, canvasHeight) / 60));
  const color = { b: 0, count: 0, g: 0, r: 0 };

  const addPixel = (x, y) => {
    const pixelIndex = (y * canvasWidth + x) * 4;

    color.r += pixelData[pixelIndex];
    color.g += pixelData[pixelIndex + 1];
    color.b += pixelData[pixelIndex + 2];
    color.count += 1;
  };

  for (let x = 0; x < canvasWidth; x += step) {
    addPixel(x, 0);
    addPixel(x, canvasHeight - 1);
  }

  for (let y = 0; y < canvasHeight; y += step) {
    addPixel(0, y);
    addPixel(canvasWidth - 1, y);
  }

  return {
    b: color.b / Math.max(1, color.count),
    g: color.g / Math.max(1, color.count),
    r: color.r / Math.max(1, color.count),
  };
}

function getPixelScore(pixelData, pixelIndex, x, y, canvasWidth, canvasHeight, borderColor) {
  if (pixelData[pixelIndex + 3] <= 8) {
    return { isLikelyBackground: false, score: 0 };
  }

  const red = pixelData[pixelIndex];
  const green = pixelData[pixelIndex + 1];
  const blue = pixelData[pixelIndex + 2];
  const maxChannel = Math.max(red, green, blue);
  const minChannel = Math.min(red, green, blue);
  const saturation = maxChannel === 0 ? 0 : (maxChannel - minChannel) / maxChannel;
  const borderDistance =
    Math.hypot(red - borderColor.r, green - borderColor.g, blue - borderColor.b) / 441.672;
  const centerX = x / Math.max(1, canvasWidth - 1) - 0.5;
  const centerY = y / Math.max(1, canvasHeight - 1) - 0.5;
  const centerBias = Math.max(0, 1 - Math.hypot(centerX / 0.5, centerY / 0.58));
  const rightIndex = (y * canvasWidth + Math.min(canvasWidth - 1, x + 2)) * 4;
  const downIndex = (Math.min(canvasHeight - 1, y + 2) * canvasWidth + x) * 4;
  const luminance = getLuminance(pixelData, pixelIndex);
  const contrast =
    (Math.abs(luminance - getLuminance(pixelData, rightIndex)) +
      Math.abs(luminance - getLuminance(pixelData, downIndex))) /
    510;
  const isLikelyBackground = borderDistance < 0.075 && saturation < 0.2 && centerBias < 0.36;
  let score =
    0.16 +
    borderDistance * 1.18 +
    saturation * 0.46 +
    Math.min(1, contrast * 3.2) * 0.64 +
    centerBias * 0.42;

  if (isLikelyBackground) {
    score *= 0.18;
  }

  if (centerBias > 0.48 && borderDistance > 0.1) {
    score += 0.28;
  }

  return { isLikelyBackground, score };
}

function makePoint(pixelData, pixelIndex, sampleX, sampleY, canvasWidth, canvasHeight, bounds) {
  const jitter = 0.45;
  const jitterX = (Math.random() - 0.5) * jitter;
  const jitterY = (Math.random() - 0.5) * jitter;

  return {
    a: pixelData[pixelIndex + 3],
    b: pixelData[pixelIndex + 2],
    g: pixelData[pixelIndex + 1],
    r: pixelData[pixelIndex],
    x: bounds.x + ((sampleX + 0.5) / canvasWidth) * bounds.width + jitterX,
    y: bounds.y + ((sampleY + 0.5) / canvasHeight) * bounds.height + jitterY,
  };
}

function addPoint(points, pixelData, pixelKey, canvasWidth, canvasHeight, bounds) {
  const sampleX = pixelKey % canvasWidth;
  const sampleY = Math.floor(pixelKey / canvasWidth);
  const pixelIndex = pixelKey * 4;

  if (pixelData[pixelIndex + 3] <= 8) {
    return false;
  }

  points.push(makePoint(pixelData, pixelIndex, sampleX, sampleY, canvasWidth, canvasHeight, bounds));
  return true;
}

function sampleUniform(points, pixelData, canvasWidth, canvasHeight, bounds, count) {
  const columns = Math.max(1, Math.ceil(Math.sqrt(count * (canvasWidth / canvasHeight))));
  const rows = Math.max(1, Math.ceil(count / columns));
  const cellWidth = canvasWidth / columns;
  const cellHeight = canvasHeight / rows;

  for (let row = 0; row < rows && points.length < count; row += 1) {
    const rowShift = (Math.random() - 0.5) * cellWidth * 0.32;

    for (let column = 0; column < columns && points.length < count; column += 1) {
      const sampleX = Math.min(
        canvasWidth - 1,
        Math.max(0, Math.floor((column + randomBetween(0.1, 0.9)) * cellWidth + rowShift)),
      );
      const sampleY = Math.min(
        canvasHeight - 1,
        Math.max(0, Math.floor((row + randomBetween(0.1, 0.9)) * cellHeight)),
      );

      addPoint(points, pixelData, sampleY * canvasWidth + sampleX, canvasWidth, canvasHeight, bounds);
    }
  }
}

function makeWeightedIndex(pixelData, canvasWidth, canvasHeight, borderColor, diagnostics) {
  const cumulative = [];
  const pixels = [];
  let total = 0;

  for (let y = 0; y < canvasHeight; y += 1) {
    for (let x = 0; x < canvasWidth; x += 1) {
      const pixelIndex = (y * canvasWidth + x) * 4;
      const { isLikelyBackground, score } = getPixelScore(
        pixelData,
        pixelIndex,
        x,
        y,
        canvasWidth,
        canvasHeight,
        borderColor,
      );

      if (isLikelyBackground) {
        diagnostics.backgroundSkippedCount += 1;
      }

      if (score <= 0) {
        continue;
      }

      total += score;
      cumulative.push(total);
      pixels.push(y * canvasWidth + x);
    }
  }

  return { cumulative, pixels, total };
}

function pickWeightedPixel(weightedIndex) {
  const target = Math.random() * weightedIndex.total;
  let low = 0;
  let high = weightedIndex.cumulative.length - 1;

  while (low < high) {
    const middle = (low + high) >> 1;

    if (weightedIndex.cumulative[middle] < target) {
      low = middle + 1;
    } else {
      high = middle;
    }
  }

  return weightedIndex.pixels[low];
}

function sampleWeighted(points, pixelData, canvasWidth, canvasHeight, bounds, count, borderColor, diagnostics) {
  const weightedIndex = makeWeightedIndex(pixelData, canvasWidth, canvasHeight, borderColor, diagnostics);
  let attempts = 0;
  const maxAttempts = count * 24;

  while (points.length < count && attempts < maxAttempts && weightedIndex.total > 0) {
    addPoint(
      points,
      pixelData,
      pickWeightedPixel(weightedIndex),
      canvasWidth,
      canvasHeight,
      bounds,
    );
    attempts += 1;
  }
}

function fillRandom(points, pixelData, canvasWidth, canvasHeight, bounds, count) {
  let attempts = 0;
  const maxAttempts = count * 40;

  while (points.length < count && attempts < maxAttempts) {
    const pixelKey = Math.floor(Math.random() * canvasWidth * canvasHeight);

    addPoint(points, pixelData, pixelKey, canvasWidth, canvasHeight, bounds);
    attempts += 1;
  }
}

function getImageStats(pixelData, canvasWidth, canvasHeight, borderColor) {
  const uniqueColors = new Set();
  let backgroundPixelCount = 0;
  let transparentPixelCount = 0;

  for (let pixelKey = 0; pixelKey < canvasWidth * canvasHeight; pixelKey += 1) {
    const pixelIndex = pixelKey * 4;

    if (pixelData[pixelIndex + 3] <= 8) {
      transparentPixelCount += 1;
      continue;
    }

    const x = pixelKey % canvasWidth;
    const y = Math.floor(pixelKey / canvasWidth);
    const { isLikelyBackground } = getPixelScore(
      pixelData,
      pixelIndex,
      x,
      y,
      canvasWidth,
      canvasHeight,
      borderColor,
    );

    if (isLikelyBackground) {
      backgroundPixelCount += 1;
    }

    uniqueColors.add(
      `${pixelData[pixelIndex] >> 4}-${pixelData[pixelIndex + 1] >> 4}-${pixelData[pixelIndex + 2] >> 4}`,
    );
  }

  return {
    backgroundPixelCount,
    transparentPixelCount,
    uniqueColorApproxCount: uniqueColors.size,
  };
}

function getPointStats(points, fallbackBounds, requestedDensity, samplingMode, imageStats, image, src) {
  let maxX = -Infinity;
  let maxY = -Infinity;
  let minX = Infinity;
  let minY = Infinity;
  let redSum = 0;
  let greenSum = 0;
  let blueSum = 0;
  const uniqueColors = new Set();

  for (const point of points) {
    minX = Math.min(minX, point.x);
    maxX = Math.max(maxX, point.x);
    minY = Math.min(minY, point.y);
    maxY = Math.max(maxY, point.y);
    redSum += point.r;
    greenSum += point.g;
    blueSum += point.b;
    uniqueColors.add(`${point.r >> 4}-${point.g >> 4}-${point.b >> 4}`);
  }

  const safeCount = Math.max(1, points.length);
  const targetBounds = points.length
    ? {
        height: maxY - minY,
        maxX,
        maxY,
        minX,
        minY,
        width: maxX - minX,
      }
    : {
        height: fallbackBounds.height,
        maxX: fallbackBounds.x + fallbackBounds.width,
        maxY: fallbackBounds.y + fallbackBounds.height,
        minX: fallbackBounds.x,
        minY: fallbackBounds.y,
        width: fallbackBounds.width,
      };

  return {
    actualSampleCount: points.length,
    colorStats: {
      averageColor: {
        b: Math.round(blueSum / safeCount),
        g: Math.round(greenSum / safeCount),
        r: Math.round(redSum / safeCount),
      },
      backgroundSkippedCount:
        samplingMode === SAMPLING_MODES.weighted ? imageStats.backgroundPixelCount : 0,
      transparentSkippedCount: imageStats.transparentPixelCount,
      uniqueColorApproxCount: uniqueColors.size || imageStats.uniqueColorApproxCount,
    },
    generatedParticlesCount: points.length,
    imageLoaded: true,
    loadError: "none",
    naturalHeight: image.naturalHeight,
    naturalWidth: image.naturalWidth,
    requestedDensity,
    sampleStrategy:
      samplingMode === SAMPLING_MODES.weighted
        ? "weighted"
        : samplingMode === SAMPLING_MODES.noFilter
          ? "random-no-background-filter"
          : "uniform-grid-jitter",
    src,
    targetBounds,
    targetRenderHeight: fallbackBounds.height,
    targetRenderWidth: fallbackBounds.width,
  };
}

export async function imageToParticles(
  src,
  { count, height, imageSize = "large", samplingMode = SAMPLING_MODES.uniform, width },
) {
  const safeCount = Math.max(1, Math.floor(Number.isFinite(count) ? count : 4500));
  const safeSamplingMode = getSafeSamplingMode(samplingMode);
  let image;

  try {
    image = await loadImage(src);
  } catch (error) {
    throw new Error(error instanceof Error ? error.message : `Failed to load ${src}`);
  }

  const bounds = getImageBounds(image, width, height, imageSize);
  const canvas = document.createElement("canvas");
  const canvasWidth = Math.max(1, Math.round(bounds.width));
  const canvasHeight = Math.max(1, Math.round(bounds.height));
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const points = [];
  const diagnostics = { backgroundSkippedCount: 0 };

  if (!ctx) {
    throw new Error(`Canvas context unavailable while sampling ${src}`);
  }

  canvas.width = canvasWidth;
  canvas.height = canvasHeight;
  ctx.drawImage(image, 0, 0, canvasWidth, canvasHeight);

  const pixelData = ctx.getImageData(0, 0, canvasWidth, canvasHeight).data;
  const borderColor = getBorderColor(pixelData, canvasWidth, canvasHeight);
  const imageStats = getImageStats(pixelData, canvasWidth, canvasHeight, borderColor);

  if (safeSamplingMode === SAMPLING_MODES.weighted) {
    sampleWeighted(points, pixelData, canvasWidth, canvasHeight, bounds, safeCount, borderColor, diagnostics);
  } else if (safeSamplingMode === SAMPLING_MODES.noFilter) {
    fillRandom(points, pixelData, canvasWidth, canvasHeight, bounds, safeCount);
  } else {
    sampleUniform(points, pixelData, canvasWidth, canvasHeight, bounds, safeCount);
  }

  fillRandom(points, pixelData, canvasWidth, canvasHeight, bounds, safeCount);

  if (!points.length) {
    throw new Error(`No visible pixels sampled from ${src}`);
  }

  if (points.length > safeCount) {
    points.length = safeCount;
  }

  shuffleInPlace(points);

  return {
    bounds,
    diagnostics: getPointStats(points, bounds, safeCount, safeSamplingMode, imageStats, image, src),
    image,
    points,
    src,
  };
}
