/**
 * Client-side image resizing and optimization utility.
 * Resizes and center-crops an image file to exactly targetWidth x targetHeight
 * and converts it to a JPEG Blob/File to save database storage and network bandwidth.
 * 
 * @param {File} file - The original image File object.
 * @param {number} targetWidth - The desired width in pixels.
 * @param {number} targetHeight - The desired height in pixels.
 * @param {number} quality - JPEG compression quality (0.0 to 1.0).
 * @returns {Promise<File>} - A Promise that resolves to the optimized File object (JPEG format).
 */
const IMAGE_EXT_REGEX = /\.(jpe?g|png|webp|gif|bmp|avif|heic|heif)$/i;

export const isSupportedImageFile = (file) => {
  if (!file) return false;
  if (file.type && file.type.startsWith("image/")) return true;
  // Some Android file pickers / WebViews omit file.type; fall back to extension check
  if (!file.type && file.name && IMAGE_EXT_REGEX.test(file.name)) return true;
  return false;
};

const loadImageFromSrc = (src) => {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Failed to decode the selected image. Please try a JPG or PNG photo."));
    img.src = src;
  });
};

const readFileAsDataUrl = (file) => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (event) => resolve(event.target.result);
    reader.onerror = () => {
      const domErr = reader.error;
      const errName = domErr?.name || "";
      const errMsg = domErr?.message || "";
      if (errName === "NotReadableError" || errName === "NotFoundError" || errName === "SecurityError") {
        reject(new Error("Could not read the photo from your device storage. Please pick a photo saved locally on your phone."));
        return;
      }
      reject(new Error("Failed to read file: " + (errMsg || errName || "Could not access image file")));
    };
    reader.readAsDataURL(file);
  });
};

const loadImageElement = async (file) => {
  // Prefer object URL to avoid loading large mobile photos into Base64 memory
  if (typeof URL !== "undefined" && typeof URL.createObjectURL === "function") {
    const objectUrl = URL.createObjectURL(file);
    try {
      return await loadImageFromSrc(objectUrl);
    } catch (_) {
      // Fall back to FileReader if object URL decoding fails in a mobile WebView
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  }
  const dataUrl = await readFileAsDataUrl(file);
  return loadImageFromSrc(dataUrl);
};

export const resizeImage = async (file, targetWidth = 500, targetHeight = 600, quality = 0.85) => {
  if (!isSupportedImageFile(file)) {
    throw new Error("File is not a supported image (JPG, PNG, WEBP).");
  }

  const img = await loadImageElement(file);
  const sourceWidth = img.naturalWidth || img.width;
  const sourceHeight = img.naturalHeight || img.height;

  if (!sourceWidth || !sourceHeight) {
    throw new Error("Selected image has invalid dimensions.");
  }

  const canvas = document.createElement("canvas");
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const ctx = canvas.getContext("2d");

  if (!ctx) {
    throw new Error("Could not get 2D context from canvas");
  }

  // Center crop calculations (Aspect Fill)
  const targetAspect = targetWidth / targetHeight;
  const sourceAspect = sourceWidth / sourceHeight;

  let sX = 0;
  let sY = 0;
  let sWidth = sourceWidth;
  let sHeight = sourceHeight;

  if (sourceAspect > targetAspect) {
    // Image is wider than target aspect ratio -> Crop left and right sides
    sWidth = sourceHeight * targetAspect;
    sX = (sourceWidth - sWidth) / 2;
  } else {
    // Image is taller than target aspect ratio -> Crop top and bottom sides
    sHeight = sourceWidth / targetAspect;
    sY = (sourceHeight - sHeight) / 2;
  }

  // Draw the cropped portion to the canvas
  ctx.drawImage(img, sX, sY, sWidth, sHeight, 0, 0, targetWidth, targetHeight);

  // Convert canvas back to jpeg blob
  const blob = await new Promise((resolve, reject) => {
    canvas.toBlob(
      (result) => {
        if (result) resolve(result);
        else reject(new Error("Failed to convert canvas to image blob"));
      },
      "image/jpeg",
      quality
    );
  });

  const dotIdx = file.name ? file.name.lastIndexOf(".") : -1;
  const nameWithoutExt = dotIdx > 0 ? file.name.substring(0, dotIdx) : (file.name || "image");
  const optimizedFileName = `${nameWithoutExt}.jpg`;

  return new File([blob], optimizedFileName, {
    type: "image/jpeg",
    lastModified: Date.now(),
  });
};
