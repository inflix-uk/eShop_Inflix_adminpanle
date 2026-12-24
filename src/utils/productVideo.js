export const MAX_VIDEO_SECONDS = 30;
/** Encoders pad the last frame or audio packet, so a "30 second" export often reads slightly over. */
const DURATION_TOLERANCE_SECONDS = 0.5;
export const MAX_VIDEO_MB = 25;
export const MAX_PRODUCT_VIDEOS = 5;

export const VIDEO_SHAPES = [
  { value: "original", label: "Original shape", aspectRatio: null },
  { value: "portrait", label: "Portrait (3:4)", aspectRatio: "3 / 4" },
  { value: "square", label: "Square (1:1)", aspectRatio: "1 / 1" },
  { value: "landscape", label: "Landscape (16:9)", aspectRatio: "16 / 9" },
];

/** CSS aspect-ratio for the frame a video is shown in; anything outside it is cropped. */
export function videoAspectRatio(video) {
  const shape = VIDEO_SHAPES.find((s) => s.value === video?.orientation);
  if (shape?.aspectRatio) return shape.aspectRatio;
  return video?.width && video?.height ? `${video.width} / ${video.height}` : "3 / 4";
}

/** iPhone "High Efficiency" video: plays in Safari but is a blank box in many other browsers. */
async function isHevc(file) {
  const edge = 1024 * 1024;
  const parts = [file.slice(0, edge), file.slice(Math.max(0, file.size - edge))];
  for (const part of parts) {
    const text = new TextDecoder("latin1").decode(await part.arrayBuffer());
    if (/hvc1|hev1|dvh1|dvhe/.test(text)) return true;
  }
  return false;
}

function drawPoster(element) {
  const scale = Math.min(1, 1080 / element.videoWidth);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(element.videoWidth * scale);
  canvas.height = Math.round(element.videoHeight * scale);
  canvas.getContext("2d").drawImage(element, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.8));
}

/**
 * Load a video in the browser to learn its length and size.
 * @param {string} src
 * @param {boolean} withPoster also capture a still (only possible for a local file)
 */
function readVideo(src, withPoster) {
  return new Promise((resolve, reject) => {
    const element = document.createElement("video");
    const timer = setTimeout(() => finish(reject, new Error("The video took too long to open. Please try again.")), 30000);
    function finish(settle, value) {
      clearTimeout(timer);
      element.onloadedmetadata = element.onseeked = element.onerror = null;
      element.removeAttribute("src");
      element.load();
      settle(value);
    }
    const details = () => ({
      duration: element.duration,
      width: element.videoWidth,
      height: element.videoHeight,
    });

    element.muted = true;
    element.playsInline = true;
    element.preload = withPoster ? "auto" : "metadata";
    element.onerror = () =>
      finish(reject, new Error("This video cannot be played in a browser. Export it as MP4 (H.264) and try again."));
    element.onloadedmetadata = () => {
      if (!element.videoWidth || !Number.isFinite(element.duration)) {
        element.onerror();
      } else if (withPoster) {
        // The very first frame is often black.
        element.currentTime = Math.min(0.1, element.duration / 2);
      } else {
        finish(resolve, details());
      }
    };
    element.onseeked = async () => {
      const info = details();
      const poster = await drawPoster(element).catch(() => null);
      finish(resolve, { ...info, poster });
    };
    element.src = src;
  });
}

function checkLength(info) {
  if (info.duration > MAX_VIDEO_SECONDS + DURATION_TOLERANCE_SECONDS) {
    throw new Error(
      `This video is ${Math.ceil(info.duration)} seconds long. The limit is ${MAX_VIDEO_SECONDS} seconds, so please trim it first.`
    );
  }
  return info;
}

/** Check a video chosen from the computer. Throws an Error whose message can be shown as is. */
export async function inspectVideoFile(file) {
  if (!/\.(mp4|webm|mov)$/i.test(file.name)) {
    throw new Error("Please choose an MP4, MOV or WebM video.");
  }
  if (file.size > MAX_VIDEO_MB * 1024 * 1024) {
    throw new Error(
      `This video is ${Math.ceil(file.size / 1024 / 1024)}MB. The limit is ${MAX_VIDEO_MB}MB, and under 10MB loads best on phones.`
    );
  }
  if (await isHevc(file)) {
    throw new Error(
      "This video is in the iPhone HEVC format, which many customers' browsers cannot play. Export it as MP4 (H.264), or set iPhone Settings > Camera > Formats to Most Compatible before filming."
    );
  }
  const src = URL.createObjectURL(file);
  try {
    return checkLength(await readVideo(src, true));
  } finally {
    URL.revokeObjectURL(src);
  }
}

/** Check a video already in the Media Library. */
export async function inspectVideoUrl(url) {
  return checkLength(await readVideo(url, false));
}
