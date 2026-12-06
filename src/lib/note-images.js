const imageMarkerPattern = /\[\[limon-image:([a-zA-Z0-9-]{1,64}):(\d{1,3}):([01]):(\d{1,3}):(\d{1,3})(?::(?:1:(\d{1,3}):(\d{1,3}):(\d{1,3})(?::(\d{1,6}))?|2:(\d{1,3}):(\d{1,3}):(\d{1,3}):(\d{1,3})(?::(\d{1,6}))?))?\]\]/g;
const databaseName = "limon-notes-images";
const databaseVersion = 1;
const imageStoreName = "images";
let databasePromise;

export function createNoteImageMarker(image) {
  const rawWidth = Number(image.width);
  const rawX = Number(image.x);
  const rawY = Number(image.y);
  const width = Math.min(100, Math.max(10, Math.round(Number.isFinite(rawWidth) ? rawWidth : 42)));
  const x = Math.min(100, Math.max(0, Math.round(Number.isFinite(rawX) ? rawX : 0)));
  const y = Math.min(100, Math.max(0, Math.round(Number.isFinite(rawY) ? rawY : 0)));
  const overlap = image.overlap ? 1 : 0;
  const rawAspect = Number(image.crop?.aspect);
  const aspect = Number.isFinite(rawAspect) && rawAspect > 0
    ? `:${Math.min(100000, Math.max(10, Math.round(rawAspect * 1000)))}`
    : "";
  let crop = "";
  if (image.crop?.active && image.crop.mode === "rect") {
    const cropX = Math.min(99, Math.max(0, Math.round(Number(image.crop.x) || 0)));
    const cropY = Math.min(99, Math.max(0, Math.round(Number(image.crop.y) || 0)));
    const cropWidth = Math.min(100 - cropX, Math.max(1, Math.round(Number(image.crop.width) || 100)));
    const cropHeight = Math.min(100 - cropY, Math.max(1, Math.round(Number(image.crop.height) || 100)));
    crop = `:2:${cropX}:${cropY}:${cropWidth}:${cropHeight}${aspect}`;
  } else if (image.crop?.active) {
    crop = `:1:${Math.min(100, Math.max(0, Math.round(Number(image.crop.x) || 0)))}:${Math.min(100, Math.max(0, Math.round(Number(image.crop.y) || 0)))}:${Math.min(300, Math.max(100, Math.round(Number(image.crop.zoom) || 100)))}${aspect}`;
  }
  return `[[limon-image:${image.id}:${width}:${overlap}:${x}:${y}${crop}]]`;
}

export function legacyImageCropToRect(crop, aspect) {
  const rawAspect = Number(aspect);
  const aspectRatio = Math.min(100, Math.max(0.01,
    Number.isFinite(rawAspect) && rawAspect > 0 ? rawAspect : 4 / 3));
  const rawZoom = Number(crop?.zoom);
  const zoom = Math.min(300, Math.max(100, Number.isFinite(rawZoom) ? rawZoom : 100)) / 100;
  const cropWidth = Math.min(100, Math.max(1,
    (aspectRatio >= 4 / 3 ? (4 / 3) / aspectRatio : 1) / zoom * 100));
  const cropHeight = Math.min(100, Math.max(1,
    (aspectRatio < 4 / 3 ? aspectRatio / (4 / 3) : 1) / zoom * 100));
  const x = Math.min(100 - cropWidth, Math.max(0,
    (100 - cropWidth) * Math.min(100, Math.max(0, Number(crop?.x) || 0)) / 100));
  const y = Math.min(100 - cropHeight, Math.max(0,
    (100 - cropHeight) * Math.min(100, Math.max(0, Number(crop?.y) || 0)) / 100));
  return {
    active: true,
    mode: "rect",
    x: Math.round(x),
    y: Math.round(y),
    width: Math.round(cropWidth),
    height: Math.round(cropHeight),
    aspect: aspectRatio,
  };
}

export function splitNoteContent(content) {
  const parts = [];
  let lastIndex = 0;

  for (const match of String(content || "").matchAll(imageMarkerPattern)) {
    if (match.index > lastIndex) {
      parts.push({ type: "text", value: String(content).slice(lastIndex, match.index) });
    }

    const image = {
      id: match[1],
      width: Math.min(100, Math.max(10, Number(match[2]))),
      overlap: match[3] === "1",
      x: Math.min(100, Number(match[4])),
      y: Math.min(100, Number(match[5])),
    };
    if (match[10]) {
      image.crop = {
        active: true,
        mode: "rect",
        x: Math.min(99, Number(match[10])),
        y: Math.min(99, Number(match[11])),
        width: Math.min(100, Number(match[12])),
        height: Math.min(100, Number(match[13])),
      };
      if (match[14]) image.crop.aspect = Math.min(100, Math.max(0.01, Number(match[14]) / 1000));
    } else if (match[6]) {
      image.crop = {
        active: true,
        x: Math.min(100, Number(match[6])),
        y: Math.min(100, Number(match[7])),
        zoom: Math.min(300, Math.max(100, Number(match[8]))),
      };
      if (match[9]) image.crop.aspect = Math.min(100, Math.max(0.01, Number(match[9]) / 1000));
    }

    parts.push({
      type: "image",
      value: match[0],
      image,
    });
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < String(content || "").length) {
    parts.push({ type: "text", value: String(content).slice(lastIndex) });
  }
  return parts;
}

export function extractNoteImageIds(content) {
  return splitNoteContent(content)
    .filter((part) => part.type === "image")
    .map((part) => part.image.id);
}

function openImageDatabase() {
  if (!globalThis.indexedDB) {
    return Promise.reject(new Error("This browser does not support local image storage."));
  }
  if (!databasePromise) {
    databasePromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(databaseName, databaseVersion);
      request.onupgradeneeded = () => {
        const database = request.result;
        if (!database.objectStoreNames.contains(imageStoreName)) {
          database.createObjectStore(imageStoreName, { keyPath: "id" });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error("Could not open local image storage."));
      request.onblocked = () => reject(new Error("Local image storage is blocked by another Notes window."));
    });
  }
  return databasePromise;
}

export async function saveNoteImage(id, blob) {
  const database = await openImageDatabase();
  await new Promise((resolve, reject) => {
    const transaction = database.transaction(imageStoreName, "readwrite");
    transaction.objectStore(imageStoreName).put({ id, blob });
    transaction.oncomplete = resolve;
    transaction.onerror = () => reject(transaction.error || new Error("Could not save the image."));
    transaction.onabort = () => reject(transaction.error || new Error("Saving the image was cancelled."));
  });
}

export async function loadNoteImage(id) {
  const database = await openImageDatabase();
  return new Promise((resolve, reject) => {
    const request = database.transaction(imageStoreName, "readonly").objectStore(imageStoreName).get(id);
    request.onsuccess = () => resolve(request.result?.blob || null);
    request.onerror = () => reject(request.error || new Error("Could not load the image."));
  });
}

export async function deleteNoteImages(ids) {
  if (!ids.length) return;
  const database = await openImageDatabase();
  await new Promise((resolve, reject) => {
    const transaction = database.transaction(imageStoreName, "readwrite");
    const store = transaction.objectStore(imageStoreName);
    for (const id of ids) store.delete(id);
    transaction.oncomplete = resolve;
    transaction.onerror = () => reject(transaction.error || new Error("Could not remove unused images."));
    transaction.onabort = () => reject(transaction.error || new Error("Removing unused images was cancelled."));
  });
}
