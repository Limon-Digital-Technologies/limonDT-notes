import test from "node:test";
import assert from "node:assert/strict";
import {
  createNoteImageMarker,
  extractNoteImageIds,
  legacyImageCropToRect,
  splitNoteContent,
} from "./note-images.js";

test("legacy crop settings migrate to a centered freeform rectangle", () => {
  assert.deepEqual(legacyImageCropToRect({ x: 50, y: 50, zoom: 125 }, 16 / 9), {
    active: true,
    mode: "rect",
    x: 20,
    y: 10,
    width: 60,
    height: 80,
    aspect: 16 / 9,
  });
});

test("note image marker round-trips image layout metadata", () => {
  const marker = createNoteImageMarker({
    id: "image-a1b2",
    width: 56,
    overlap: true,
    x: 12,
    y: 34,
  });

  assert.deepEqual(splitNoteContent(`before ${marker} after`), [
    { type: "text", value: "before " },
    {
      type: "image",
      value: marker,
      image: { id: "image-a1b2", width: 56, overlap: true, x: 12, y: 34 },
    },
    { type: "text", value: " after" },
  ]);
});

test("note image marker round-trips crop settings and reads legacy markers", () => {
  const marker = createNoteImageMarker({
    id: "image-a1b2",
    width: 56,
    overlap: false,
    x: 0,
    y: 0,
    crop: { active: true, mode: "rect", x: 24, y: 72, width: 58, height: 20, aspect: 1.777 },
  });

  assert.deepEqual(splitNoteContent(marker)[0].image, {
    id: "image-a1b2",
    width: 56,
    overlap: false,
    x: 0,
    y: 0,
    crop: { active: true, mode: "rect", x: 24, y: 72, width: 58, height: 20, aspect: 1.777 },
  });
  assert.deepEqual(splitNoteContent("[[limon-image:image-a1b2:56:0:0:0]]")[0].image, {
    id: "image-a1b2",
    width: 56,
    overlap: false,
    x: 0,
    y: 0,
  });
  assert.deepEqual(splitNoteContent("[[limon-image:image-a1b2:56:0:0:0:1:24:72:160]]")[0].image, {
    id: "image-a1b2",
    width: 56,
    overlap: false,
    x: 0,
    y: 0,
    crop: { active: true, x: 24, y: 72, zoom: 160 },
  });
});

test("image marker values are clamped before storage", () => {
  assert.equal(createNoteImageMarker({
    id: "image-a1b2",
    width: 500,
    overlap: false,
    x: -3,
    y: 140,
  }), "[[limon-image:image-a1b2:100:0:0:100]]");

  assert.equal(createNoteImageMarker({
    id: "image-a1b2",
    width: 0,
    overlap: false,
    x: Number.NaN,
    y: 0,
  }), "[[limon-image:image-a1b2:10:0:0:0]]");

  assert.equal(createNoteImageMarker({
    id: "image-a1b2",
    width: 42,
    overlap: false,
    x: 0,
    y: 0,
    crop: { active: true, mode: "rect", x: 140, y: -3, width: 500, height: 10, aspect: 0 },
  }), "[[limon-image:image-a1b2:42:0:0:0:2:99:0:1:10]]");
});

test("image id extraction ignores malformed markers and keeps repeated references", () => {
  const content = [
    "[[limon-image:image-a1b2:40:0:0:0]]",
    "[[limon-image:bad id:40:0:0:0]]",
    "[[limon-image:image-c3d4:80:1:10:15]]",
    "[[limon-image:image-a1b2:40:0:0:0]]",
  ].join("\n");

  assert.deepEqual(extractNoteImageIds(content), ["image-a1b2", "image-c3d4", "image-a1b2"]);
});
