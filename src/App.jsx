import React, { useCallback, useMemo, useRef, useState } from "react";
import Canvas from "./components/Canvas.jsx";
import Toolbar from "./components/Toolbar.jsx";
import TopMenu from "./components/TopMenu.jsx";
import { normalizeLoadedElements } from "./utils/elements.js";
import { loadScene, saveScene } from "./utils/storage.js";

const DEFAULT_SCENE = {
  elements: [],
  appState: {
    activeTool: "selection",
    stroke: "#1e1e1e",
    strokeWidth: 2,
    theme: "light",
    viewport: { x: 0, y: 0, zoom: 1 },
    selectedIds: []
  }
};

export default function App() {
  const initial = useMemo(() => loadScene(DEFAULT_SCENE), []);
  const [elements, setElements] = useState(initial.elements);
  const [appState, setAppState] = useState(initial.appState);
  const [history, setHistory] = useState([initial.elements]);
  const [historyIndex, setHistoryIndex] = useState(0);
  const fileInputRef = useRef(null);

  const commitElements = useCallback((updater, options = {}) => {
    setElements((current) => {
      const next = typeof updater === "function" ? updater(current) : updater;
      if (options.skipHistory) return next;
      setHistory((previous) => {
        const trimmed = previous.slice(0, historyIndex + 1);
        const updated = [...trimmed, next];
        setHistoryIndex(updated.length - 1);
        return updated;
      });
      saveScene({ elements: next, appState });
      return next;
    });
  }, [appState, historyIndex]);

  const updateAppState = useCallback((patch) => {
    setAppState((current) => {
      const partial = typeof patch === "function" ? patch(current) : patch;
      const next = { ...current, ...partial };
      saveScene({ elements, appState: next });
      return next;
    });
  }, [elements]);

  const undo = useCallback(() => {
    setHistoryIndex((index) => {
      const nextIndex = Math.max(0, index - 1);
      setElements(history[nextIndex]);
      saveScene({ elements: history[nextIndex], appState });
      return nextIndex;
    });
  }, [appState, history]);

  const redo = useCallback(() => {
    setHistoryIndex((index) => {
      const nextIndex = Math.min(history.length - 1, index + 1);
      setElements(history[nextIndex]);
      saveScene({ elements: history[nextIndex], appState });
      return nextIndex;
    });
  }, [appState, history]);

  const saveJson = useCallback(() => {
    const payload = JSON.stringify({ type: "rough-board", version: 1, elements, appState }, null, 2);
    const blob = new Blob([payload], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "drawing.json";
    link.click();
    URL.revokeObjectURL(url);
  }, [appState, elements]);

  const loadJson = useCallback((event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        const loaded = normalizeLoadedElements(parsed.elements || []);
        const nextState = {
          ...appState,
          ...(parsed.appState || {}),
          selectedIds: []
        };
        setElements(loaded);
        setAppState(nextState);
        setHistory([loaded]);
        setHistoryIndex(0);
        saveScene({ elements: loaded, appState: nextState });
      } catch {
        window.alert("This file is not a valid drawing JSON.");
      }
      event.target.value = "";
    };
    reader.readAsText(file);
  }, [appState]);

  const clearScene = useCallback(() => {
    if (!elements.length || window.confirm("Clear the current drawing?")) {
      const nextState = { ...appState, selectedIds: [] };
      setElements([]);
      setAppState(nextState);
      setHistory([[]]);
      setHistoryIndex(0);
      saveScene({ elements: [], appState: nextState });
    }
  }, [appState, elements.length]);

  return (
    <main className={`app app--${appState.theme}`}>
      <TopMenu
        onUndo={undo}
        onRedo={redo}
        onSave={saveJson}
        onLoad={() => fileInputRef.current?.click()}
        onClear={clearScene}
        canUndo={historyIndex > 0}
        canRedo={historyIndex < history.length - 1}
        theme={appState.theme}
        onThemeToggle={() => updateAppState({ theme: appState.theme === "dark" ? "light" : "dark" })}
      />
      <Toolbar appState={appState} onChange={updateAppState} />
      <Canvas
        elements={elements}
        appState={appState}
        setAppState={updateAppState}
        setElements={commitElements}
      />
      <input
        ref={fileInputRef}
        className="file-input"
        type="file"
        accept="application/json,.json"
        onChange={loadJson}
      />
    </main>
  );
}
