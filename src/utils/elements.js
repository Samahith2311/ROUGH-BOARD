import { MIN_SIZE } from "./constants.js";

export function makeId() {
  return crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`;
}

export function createElement(type, point, style) {
  const base = {
    id: makeId(),
    type,
    x: point.x,
    y: point.y,
    width: 0,
    height: 0,
    angle: 0,
    stroke: style.stroke,
    strokeWidth: style.strokeWidth,
    seed: Math.floor(Math.random() * 100000)
  };

  if (type === "pencil") {
    return { ...base, points: [{ x: 0, y: 0 }] };
  }

  if (type === "text") {
    return { ...base, text: "", width: 160, height: 42, fontSize: 24 };
  }

  return base;
}

export function updateDraftElement(element, point) {
  if (element.type === "pencil") {
    return {
      ...element,
      points: [...element.points, { x: point.x - element.x, y: point.y - element.y }]
    };
  }

  return {
    ...element,
    width: point.x - element.x,
    height: point.y - element.y
  };
}

export function normalizeElement(element) {
  if (element.type === "line" || element.type === "arrow") return element;
  if (element.type === "pencil") return normalizePencil(element);
  if (element.type === "text") return element;

  const x = element.width < 0 ? element.x + element.width : element.x;
  const y = element.height < 0 ? element.y + element.height : element.y;
  return {
    ...element,
    x,
    y,
    width: Math.max(MIN_SIZE, Math.abs(element.width)),
    height: Math.max(MIN_SIZE, Math.abs(element.height))
  };
}

function normalizePencil(element) {
  const abs = element.points.map((point) => ({ x: element.x + point.x, y: element.y + point.y }));
  const minX = Math.min(...abs.map((point) => point.x));
  const minY = Math.min(...abs.map((point) => point.y));
  const maxX = Math.max(...abs.map((point) => point.x));
  const maxY = Math.max(...abs.map((point) => point.y));
  return {
    ...element,
    x: minX,
    y: minY,
    width: Math.max(1, maxX - minX),
    height: Math.max(1, maxY - minY),
    points: abs.map((point) => ({ x: point.x - minX, y: point.y - minY }))
  };
}

export function normalizeLoadedElements(elements) {
  return elements
    .filter((element) => element && element.id && element.type)
    .map((element) => ({
      angle: 0,
      stroke: "#1e1e1e",
      strokeWidth: 2,
      seed: Math.floor(Math.random() * 100000),
      ...element
    }));
}

export function getElementCenter(element) {
  return {
    x: element.x + element.width / 2,
    y: element.y + element.height / 2
  };
}

export function rotatePoint(point, center, angle) {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const dx = point.x - center.x;
  const dy = point.y - center.y;
  return {
    x: center.x + dx * cos - dy * sin,
    y: center.y + dx * sin + dy * cos
  };
}

export function getElementCorners(element) {
  const x1 = Math.min(element.x, element.x + element.width);
  const y1 = Math.min(element.y, element.y + element.height);
  const x2 = Math.max(element.x, element.x + element.width);
  const y2 = Math.max(element.y, element.y + element.height);
  const center = getElementCenter({ ...element, x: x1, y: y1, width: x2 - x1, height: y2 - y1 });
  const corners = [
    { x: x1, y: y1 },
    { x: x2, y: y1 },
    { x: x2, y: y2 },
    { x: x1, y: y2 }
  ];
  return corners.map((point) => rotatePoint(point, center, element.angle || 0));
}

export function getElementBounds(element) {
  const points = getElementCorners(element);
  const xs = points.map((point) => point.x);
  const ys = points.map((point) => point.y);
  return {
    x: Math.min(...xs),
    y: Math.min(...ys),
    width: Math.max(...xs) - Math.min(...xs),
    height: Math.max(...ys) - Math.min(...ys)
  };
}

export function getSceneBounds(elements) {
  if (!elements.length) return null;
  const boxes = elements.map(getElementBounds);
  const minX = Math.min(...boxes.map((box) => box.x));
  const minY = Math.min(...boxes.map((box) => box.y));
  const maxX = Math.max(...boxes.map((box) => box.x + box.width));
  const maxY = Math.max(...boxes.map((box) => box.y + box.height));
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

export function hitTestElement(element, point, tolerance = 8) {
  const center = getElementCenter(element);
  const local = rotatePoint(point, center, -(element.angle || 0));
  const x1 = Math.min(element.x, element.x + element.width);
  const x2 = Math.max(element.x, element.x + element.width);
  const y1 = Math.min(element.y, element.y + element.height);
  const y2 = Math.max(element.y, element.y + element.height);

  if (element.type === "rectangle" || element.type === "text") {
    return local.x >= x1 - tolerance && local.x <= x2 + tolerance && local.y >= y1 - tolerance && local.y <= y2 + tolerance;
  }

  if (element.type === "ellipse") {
    const rx = Math.max(1, Math.abs(element.width) / 2);
    const ry = Math.max(1, Math.abs(element.height) / 2);
    const cx = x1 + rx;
    const cy = y1 + ry;
    return ((local.x - cx) ** 2) / ((rx + tolerance) ** 2) + ((local.y - cy) ** 2) / ((ry + tolerance) ** 2) <= 1;
  }

  if (element.type === "line" || element.type === "arrow") {
    return distanceToSegment(local, { x: element.x, y: element.y }, { x: element.x + element.width, y: element.y + element.height }) <= tolerance;
  }

  if (element.type === "pencil") {
    const points = element.points || [];
    for (let index = 1; index < points.length; index += 1) {
      const start = { x: element.x + points[index - 1].x, y: element.y + points[index - 1].y };
      const end = { x: element.x + points[index].x, y: element.y + points[index].y };
      if (distanceToSegment(local, start, end) <= tolerance) return true;
    }
  }

  return false;
}

export function getElementAtPoint(elements, point) {
  for (let index = elements.length - 1; index >= 0; index -= 1) {
    if (hitTestElement(elements[index], point)) return elements[index];
  }
  return null;
}

export function moveElements(elements, ids, dx, dy) {
  const selected = new Set(ids);
  return elements.map((element) => (
    selected.has(element.id) ? { ...element, x: element.x + dx, y: element.y + dy } : element
  ));
}

export function resizeElements(elements, ids, originals, bounds, handle, point) {
  const selected = new Set(ids);
  const anchor = getResizeAnchor(bounds, handle);
  const oldMoving = getResizeMoving(bounds, handle);
  const scaleX = safeScale(point.x - anchor.x, oldMoving.x - anchor.x);
  const scaleY = safeScale(point.y - anchor.y, oldMoving.y - anchor.y);

  return elements.map((element) => {
    if (!selected.has(element.id)) return element;
    const original = originals.find((item) => item.id === element.id);
    const x = anchor.x + (original.x - anchor.x) * scaleX;
    const y = anchor.y + (original.y - anchor.y) * scaleY;
    const width = original.width * scaleX;
    const height = original.height * scaleY;

    if (original.type === "pencil") {
      return {
        ...original,
        x,
        y,
        width,
        height,
        points: original.points.map((p) => ({ x: p.x * scaleX, y: p.y * scaleY }))
      };
    }

    if (original.type === "text") {
      return {
        ...original,
        x,
        y,
        width: Math.max(MIN_SIZE, width),
        height: Math.max(MIN_SIZE, height),
        fontSize: Math.max(10, original.fontSize * Math.max(Math.abs(scaleX), Math.abs(scaleY)))
      };
    }

    return { ...original, x, y, width, height };
  });
}

export function rotateElements(elements, ids, originals, bounds, point) {
  const selected = new Set(ids);
  const center = { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 };
  const angle = Math.atan2(point.y - center.y, point.x - center.x) + Math.PI / 2;

  return elements.map((element) => (
    selected.has(element.id)
      ? { ...originals.find((item) => item.id === element.id), angle }
      : element
  ));
}

export function elementsInBox(elements, box) {
  const x1 = Math.min(box.x, box.x + box.width);
  const y1 = Math.min(box.y, box.y + box.height);
  const x2 = Math.max(box.x, box.x + box.width);
  const y2 = Math.max(box.y, box.y + box.height);
  return elements
    .filter((element) => {
      const bounds = getElementBounds(element);
      return bounds.x >= x1 && bounds.y >= y1 && bounds.x + bounds.width <= x2 && bounds.y + bounds.height <= y2;
    })
    .map((element) => element.id);
}

function getResizeAnchor(bounds, handle) {
  return {
    x: handle.includes("w") ? bounds.x + bounds.width : bounds.x,
    y: handle.includes("n") ? bounds.y + bounds.height : bounds.y
  };
}

function getResizeMoving(bounds, handle) {
  return {
    x: handle.includes("e") ? bounds.x + bounds.width : bounds.x,
    y: handle.includes("s") ? bounds.y + bounds.height : bounds.y
  };
}

function safeScale(next, previous) {
  if (Math.abs(previous) < 1) return 1;
  const value = next / previous;
  return Math.abs(value) < 0.08 ? Math.sign(value || 1) * 0.08 : value;
}

function distanceToSegment(point, start, end) {
  const length = (end.x - start.x) ** 2 + (end.y - start.y) ** 2;
  if (length === 0) return Math.hypot(point.x - start.x, point.y - start.y);
  const t = Math.max(0, Math.min(1, ((point.x - start.x) * (end.x - start.x) + (point.y - start.y) * (end.y - start.y)) / length));
  return Math.hypot(point.x - (start.x + t * (end.x - start.x)), point.y - (start.y + t * (end.y - start.y)));
}
