import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import rough from "roughjs/bundled/rough.esm.js";
import { HANDLE_SIZE } from "../utils/constants.js";
import {
  createElement,
  elementsInBox,
  getElementAtPoint,
  getElementBounds,
  getSceneBounds,
  moveElements,
  normalizeElement,
  resizeElements,
  rotateElements,
  updateDraftElement
} from "../utils/elements.js";

const CURSORS = {
  selection: "default",
  rectangle: "crosshair",
  ellipse: "crosshair",
  arrow: "crosshair",
  line: "crosshair",
  pencil: "crosshair",
  text: "text"
};

export default function Canvas({ elements, appState, setElements, setAppState }) {
  const canvasRef = useRef(null);
  const wrapperRef = useRef(null);
  const actionRef = useRef(null);
  const elementsRef = useRef(elements);
  const appStateRef = useRef(appState);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [editingText, setEditingText] = useState(null);

  useEffect(() => { elementsRef.current = elements; }, [elements]);
  useEffect(() => { appStateRef.current = appState; }, [appState]);

  const selectedElements = useMemo(
    () => elements.filter((element) => appState.selectedIds.includes(element.id)),
    [appState.selectedIds, elements]
  );
  const selectedBounds = useMemo(() => getSceneBounds(selectedElements), [selectedElements]);

  useEffect(() => {
    const element = wrapperRef.current;
    if (!element) return undefined;
    const updateSize = () => setSize({ width: element.clientWidth, height: element.clientHeight });
    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !size.width || !size.height) return;

    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.floor(size.width * dpr);
    canvas.height = Math.floor(size.height * dpr);
    canvas.style.width = `${size.width}px`;
    canvas.style.height = `${size.height}px`;

    const context = canvas.getContext("2d");
    const roughCanvas = rough.canvas(canvas);
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = appState.theme === "dark" ? "#121212" : "#f8f9fa";
    context.fillRect(0, 0, canvas.width, canvas.height);

    context.setTransform(
      dpr * appState.viewport.zoom,
      0,
      0,
      dpr * appState.viewport.zoom,
      dpr * appState.viewport.x,
      dpr * appState.viewport.y
    );

    drawCanvasBackground(context, size, appState);
    for (const element of elements) drawElement(context, roughCanvas, element, appState.theme);
    if (selectedBounds) drawSelection(context, selectedBounds, appState.viewport.zoom);
    if (actionRef.current?.type === "select-box") drawMarquee(context, actionRef.current.box);
  }, [appState, elements, selectedBounds, size]);

  const screenToWorld = useCallback((event) => {
    const rect = canvasRef.current.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left - appStateRef.current.viewport.x) / appStateRef.current.viewport.zoom,
      y: (event.clientY - rect.top - appStateRef.current.viewport.y) / appStateRef.current.viewport.zoom
    };
  }, []);

  const worldToScreen = useCallback((point) => ({
    x: point.x * appState.viewport.zoom + appState.viewport.x,
    y: point.y * appState.viewport.zoom + appState.viewport.y
  }), [appState.viewport]);

  const beginTextEditing = useCallback((element, point) => {
    const textElement = element || createElement("text", point, appStateRef.current);
    if (!element) {
      setElements((current) => [...current, textElement]);
    }
    setAppState({ selectedIds: [textElement.id], activeTool: "selection" });
    setEditingText({ id: textElement.id, value: textElement.text || "" });
  }, [setAppState, setElements]);

  const onPointerDown = useCallback((event) => {
    if (event.button !== 0) return;
    canvasRef.current.setPointerCapture(event.pointerId);
    const point = screenToWorld(event);
    const state = appStateRef.current;
    const currentElements = elementsRef.current;

    if (event.altKey || event.button === 1 || event.metaKey && state.activeTool === "selection") {
      actionRef.current = { type: "pan", start: point, lastClient: { x: event.clientX, y: event.clientY }, viewport: state.viewport };
      return;
    }

    if (state.activeTool === "text") {
      const hit = getElementAtPoint(currentElements, point);
      if (hit?.type === "text") beginTextEditing(hit, point);
      else beginTextEditing(null, point);
      return;
    }

    if (state.activeTool !== "selection") {
      const draft = createElement(state.activeTool, point, state);
      actionRef.current = { type: "draw", id: draft.id, start: point };
      setElements((current) => [...current, draft], { skipHistory: true });
      setAppState({ selectedIds: [draft.id] });
      return;
    }

    const handle = selectedBounds ? getHandleAtPoint(selectedBounds, point, state.viewport.zoom) : null;
    if (handle) {
      actionRef.current = {
        type: handle === "rotate" ? "rotate" : "resize",
        handle,
        start: point,
        originals: selectedElements.map((element) => ({ ...element, points: element.points ? [...element.points] : undefined })),
        bounds: selectedBounds
      };
      return;
    }

    const hit = getElementAtPoint(currentElements, point);
    if (hit) {
      const alreadySelected = state.selectedIds.includes(hit.id);
      const selectedIds = event.shiftKey
        ? toggleId(state.selectedIds, hit.id)
        : alreadySelected ? state.selectedIds : [hit.id];
      setAppState({ selectedIds });
      actionRef.current = { type: "move", start: point, last: point, selectedIds };
      return;
    }

    setAppState({ selectedIds: [] });
    actionRef.current = {
      type: "select-box",
      start: point,
      box: { x: point.x, y: point.y, width: 0, height: 0 }
    };
  }, [beginTextEditing, screenToWorld, selectedBounds, selectedElements, setAppState, setElements]);

  const onPointerMove = useCallback((event) => {
    const action = actionRef.current;
    if (!action) return;
    const point = screenToWorld(event);

    if (action.type === "pan") {
      const dx = event.clientX - action.lastClient.x;
      const dy = event.clientY - action.lastClient.y;
      setAppState((current) => ({
        viewport: { ...current.viewport, x: current.viewport.x + dx, y: current.viewport.y + dy }
      }));
      action.lastClient = { x: event.clientX, y: event.clientY };
      return;
    }

    if (action.type === "draw") {
      setElements((current) => current.map((element) => (
        element.id === action.id ? updateDraftElement(element, point) : element
      )), { skipHistory: true });
      return;
    }

    if (action.type === "move") {
      const dx = point.x - action.last.x;
      const dy = point.y - action.last.y;
      action.last = point;
      setElements((current) => moveElements(current, action.selectedIds, dx, dy), { skipHistory: true });
      return;
    }

    if (action.type === "resize") {
      setElements((current) => resizeElements(current, appStateRef.current.selectedIds, action.originals, action.bounds, action.handle, point), { skipHistory: true });
      return;
    }

    if (action.type === "rotate") {
      setElements((current) => rotateElements(current, appStateRef.current.selectedIds, action.originals, action.bounds, point), { skipHistory: true });
      return;
    }

    if (action.type === "select-box") {
      action.box = { x: action.start.x, y: action.start.y, width: point.x - action.start.x, height: point.y - action.start.y };
      setAppState((current) => ({ selectedIds: elementsInBox(elementsRef.current, action.box) }));
    }
  }, [screenToWorld, setAppState, setElements]);

  const onPointerUp = useCallback((event) => {
    const action = actionRef.current;
    if (!action) return;
    canvasRef.current.releasePointerCapture(event.pointerId);
    const current = elementsRef.current;

    if (["draw", "move", "resize", "rotate"].includes(action.type)) {
      const next = current
        .map((element) => action.type === "draw" && element.id === action.id ? normalizeElement(element) : element)
        .filter((element) => element.type === "text" || Math.abs(element.width) > 2 || Math.abs(element.height) > 2 || element.type === "pencil");
      setElements(next);
      if (action.type === "draw") setAppState({ activeTool: "selection" });
    }
    actionRef.current = null;
  }, [setAppState, setElements]);

  const onDoubleClick = useCallback((event) => {
    const point = screenToWorld(event);
    const hit = getElementAtPoint(elementsRef.current, point);
    if (hit?.type === "text") beginTextEditing(hit, point);
  }, [beginTextEditing, screenToWorld]);

  const onWheel = useCallback((event) => {
    event.preventDefault();
    const state = appStateRef.current;
    if (event.ctrlKey || event.metaKey) {
      const rect = canvasRef.current.getBoundingClientRect();
      const mouse = { x: event.clientX - rect.left, y: event.clientY - rect.top };
      const before = {
        x: (mouse.x - state.viewport.x) / state.viewport.zoom,
        y: (mouse.y - state.viewport.y) / state.viewport.zoom
      };
      const zoom = clamp(state.viewport.zoom * (event.deltaY > 0 ? 0.9 : 1.1), 0.2, 4);
      setAppState({
        viewport: {
          zoom,
          x: mouse.x - before.x * zoom,
          y: mouse.y - before.y * zoom
        }
      });
    } else {
      setAppState({
        viewport: {
          ...state.viewport,
          x: state.viewport.x - event.deltaX,
          y: state.viewport.y - event.deltaY
        }
      });
    }
  }, [setAppState]);

  const finishTextEditing = useCallback(() => {
    if (!editingText) return;
    const value = editingText.value.trim();
    setElements((current) => current
      .map((element) => element.id === editingText.id ? {
        ...element,
        text: value,
        width: Math.max(60, value.length * (element.fontSize || 24) * 0.58),
        height: Math.max(36, Math.ceil((value.length || 1) / 24) * ((element.fontSize || 24) + 10))
      } : element)
      .filter((element) => element.type !== "text" || element.text)
    );
    setEditingText(null);
  }, [editingText, setElements]);

  const editingElement = editingText ? elements.find((element) => element.id === editingText.id) : null;
  const textareaStyle = editingElement ? getTextEditorStyle(editingElement, appState.viewport, worldToScreen) : null;

  return (
    <section className="canvas-shell" ref={wrapperRef}>
      <canvas
        ref={canvasRef}
        className="canvas"
        style={{ cursor: CURSORS[appState.activeTool] }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onDoubleClick={onDoubleClick}
        onWheel={onWheel}
      />
      <div className="zoom-controls" aria-label="Zoom controls">
        <button type="button" onClick={() => setAppState((current) => ({ viewport: { ...current.viewport, zoom: clamp(current.viewport.zoom * 0.9, 0.2, 4) } }))}>-</button>
        <span>{Math.round(appState.viewport.zoom * 100)}%</span>
        <button type="button" onClick={() => setAppState((current) => ({ viewport: { ...current.viewport, zoom: clamp(current.viewport.zoom * 1.1, 0.2, 4) } }))}>+</button>
      </div>
      {editingElement && (
        <textarea
          className="text-editor"
          autoFocus
          value={editingText.value}
          style={textareaStyle}
          onChange={(event) => setEditingText({ ...editingText, value: event.target.value })}
          onBlur={finishTextEditing}
          onKeyDown={(event) => {
            if (event.key === "Escape" || (event.key === "Enter" && (event.metaKey || event.ctrlKey))) {
              event.currentTarget.blur();
            }
          }}
        />
      )}
    </section>
  );
}

function drawCanvasBackground(context, size, appState) {
  const step = 32;
  const startX = -appState.viewport.x / appState.viewport.zoom;
  const startY = -appState.viewport.y / appState.viewport.zoom;
  const endX = startX + size.width / appState.viewport.zoom;
  const endY = startY + size.height / appState.viewport.zoom;
  context.save();
  context.fillStyle = appState.theme === "dark" ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.05)";
  for (let x = Math.floor(startX / step) * step; x < endX; x += step) {
    for (let y = Math.floor(startY / step) * step; y < endY; y += step) {
      context.beginPath();
      context.arc(x, y, 0.8 / appState.viewport.zoom, 0, Math.PI * 2);
      context.fill();
    }
  }
  context.restore();
}

function drawElement(context, roughCanvas, element, theme) {
  const color = theme === "dark" && element.stroke === "#1e1e1e" ? "#f1f3f5" : element.stroke;
  const options = {
    stroke: color,
    strokeWidth: element.strokeWidth,
    roughness: 1.35,
    bowing: 1.1,
    seed: element.seed
  };
  const center = { x: element.x + element.width / 2, y: element.y + element.height / 2 };

  context.save();
  context.translate(center.x, center.y);
  context.rotate(element.angle || 0);
  context.translate(-center.x, -center.y);

  if (element.type === "rectangle") {
    roughCanvas.rectangle(element.x, element.y, element.width, element.height, options);
  } else if (element.type === "ellipse") {
    roughCanvas.ellipse(element.x + element.width / 2, element.y + element.height / 2, Math.abs(element.width), Math.abs(element.height), options);
  } else if (element.type === "line" || element.type === "arrow") {
    roughCanvas.line(element.x, element.y, element.x + element.width, element.y + element.height, options);
    if (element.type === "arrow") drawArrowHead(roughCanvas, element, options);
  } else if (element.type === "pencil") {
    const points = (element.points || []).map((point) => [element.x + point.x, element.y + point.y]);
    if (points.length > 1) roughCanvas.linearPath(points, options);
  } else if (element.type === "text") {
    context.fillStyle = color;
    context.font = `${element.fontSize || 24}px "Comic Sans MS", "Segoe Print", cursive`;
    context.textBaseline = "top";
    wrapText(context, element.text || "", element.x, element.y, element.width || 160, (element.fontSize || 24) + 8);
  }

  context.restore();
}

function drawArrowHead(roughCanvas, element, options) {
  const end = { x: element.x + element.width, y: element.y + element.height };
  const angle = Math.atan2(element.height, element.width);
  const size = Math.max(12, element.strokeWidth * 6);
  const left = {
    x: end.x - size * Math.cos(angle - Math.PI / 6),
    y: end.y - size * Math.sin(angle - Math.PI / 6)
  };
  const right = {
    x: end.x - size * Math.cos(angle + Math.PI / 6),
    y: end.y - size * Math.sin(angle + Math.PI / 6)
  };
  roughCanvas.line(end.x, end.y, left.x, left.y, options);
  roughCanvas.line(end.x, end.y, right.x, right.y, options);
}

function drawSelection(context, bounds, zoom) {
  context.save();
  context.strokeStyle = "#6965db";
  context.lineWidth = 1 / zoom;
  context.setLineDash([6 / zoom, 4 / zoom]);
  context.strokeRect(bounds.x, bounds.y, bounds.width, bounds.height);
  context.setLineDash([]);
  context.fillStyle = "#ffffff";
  context.strokeStyle = "#6965db";
  const handles = getHandles(bounds, zoom);
  for (const handle of handles) {
    context.fillRect(handle.x - handle.size / 2, handle.y - handle.size / 2, handle.size, handle.size);
    context.strokeRect(handle.x - handle.size / 2, handle.y - handle.size / 2, handle.size, handle.size);
  }
  const rotate = getRotateHandle(bounds, zoom);
  context.beginPath();
  context.arc(rotate.x, rotate.y, rotate.size / 2, 0, Math.PI * 2);
  context.fill();
  context.stroke();
  context.restore();
}

function drawMarquee(context, box) {
  context.save();
  context.fillStyle = "rgba(105,101,219,0.08)";
  context.strokeStyle = "#6965db";
  context.lineWidth = 1;
  context.fillRect(box.x, box.y, box.width, box.height);
  context.strokeRect(box.x, box.y, box.width, box.height);
  context.restore();
}

function getHandleAtPoint(bounds, point, zoom) {
  const handles = [...getHandles(bounds, zoom), getRotateHandle(bounds, zoom)];
  const hit = handles.find((handle) => (
    Math.abs(point.x - handle.x) <= handle.size / 2 && Math.abs(point.y - handle.y) <= handle.size / 2
  ));
  return hit?.name || null;
}

function getHandles(bounds, zoom) {
  const size = HANDLE_SIZE / zoom;
  return [
    { name: "nw", x: bounds.x, y: bounds.y, size },
    { name: "ne", x: bounds.x + bounds.width, y: bounds.y, size },
    { name: "se", x: bounds.x + bounds.width, y: bounds.y + bounds.height, size },
    { name: "sw", x: bounds.x, y: bounds.y + bounds.height, size }
  ];
}

function getRotateHandle(bounds, zoom) {
  return {
    name: "rotate",
    x: bounds.x + bounds.width / 2,
    y: bounds.y - 32 / zoom,
    size: HANDLE_SIZE / zoom
  };
}

function getTextEditorStyle(element, viewport, worldToScreen) {
  const point = worldToScreen({ x: element.x, y: element.y });
  return {
    left: point.x,
    top: point.y,
    width: Math.max(160, element.width * viewport.zoom),
    minHeight: Math.max(42, element.height * viewport.zoom),
    fontSize: `${(element.fontSize || 24) * viewport.zoom}px`,
    color: element.stroke,
    transform: `rotate(${element.angle || 0}rad)`,
    transformOrigin: "top left"
  };
}

function wrapText(context, text, x, y, maxWidth, lineHeight) {
  const lines = String(text).split("\n");
  let offsetY = 0;
  for (const line of lines) {
    const words = line.split(" ");
    let current = "";
    for (const word of words) {
      const test = current ? `${current} ${word}` : word;
      if (context.measureText(test).width > maxWidth && current) {
        context.fillText(current, x, y + offsetY);
        current = word;
        offsetY += lineHeight;
      } else {
        current = test;
      }
    }
    context.fillText(current, x, y + offsetY);
    offsetY += lineHeight;
  }
}

function toggleId(ids, id) {
  return ids.includes(id) ? ids.filter((item) => item !== id) : [...ids, id];
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}
