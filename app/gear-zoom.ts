// Offset is measured in fractions of the full skier's height, positive toward the head.
export const fullView = { zoom: 1, offset: 0 };
export const maxZoom = 4;

// Button zoom keeps the helmet in frame until the user pans to a different height.
export function zoomSkier(
  view: typeof fullView,
  target: number,
  anchor = view.zoom === 1 ? 0.48 : view.offset / (1 - 1 / view.zoom),
  pan = 0,
) {
  const zoom = Math.max(1, Math.min(maxZoom, target));
  if (zoom === 1) return fullView;
  if (zoom === view.zoom && !pan) return view;

  // Keep the point under the cursor or pinch midpoint in place. At either end
  // of the skier, stop dragging before the camera moves beyond the original frame.
  const offset = view.offset + anchor * (1 / view.zoom - 1 / zoom) + pan / zoom;
  const limit = (1 - 1 / zoom) / 2;
  return { zoom, offset: Math.max(-limit, Math.min(limit, offset)) };
}

export const faceView = zoomSkier(fullView, maxZoom);
