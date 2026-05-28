import {
  FolderOpen,
  Moon,
  Redo2,
  Save,
  Sun,
  Trash2,
  Undo2
} from "lucide-react";
import React from "react";

export default function TopMenu({
  onUndo,
  onRedo,
  onSave,
  onLoad,
  onClear,
  canUndo,
  canRedo,
  theme,
  onThemeToggle
}) {
  const ThemeIcon = theme === "dark" ? Sun : Moon;

  return (
    <header className="top-menu">
      <div className="brand">Rough Board</div>
      <nav className="menu-actions" aria-label="Scene actions">
        <button className="icon-button" type="button" title="Undo" aria-label="Undo" disabled={!canUndo} onClick={onUndo}>
          <Undo2 size={18} />
        </button>
        <button className="icon-button" type="button" title="Redo" aria-label="Redo" disabled={!canRedo} onClick={onRedo}>
          <Redo2 size={18} />
        </button>
        <button className="icon-button" type="button" title="Load JSON" aria-label="Load JSON" onClick={onLoad}>
          <FolderOpen size={18} />
        </button>
        <button className="icon-button" type="button" title="Save JSON" aria-label="Save JSON" onClick={onSave}>
          <Save size={18} />
        </button>
        <button className="icon-button" type="button" title="Clear" aria-label="Clear" onClick={onClear}>
          <Trash2 size={18} />
        </button>
        <button className="icon-button" type="button" title="Toggle theme" aria-label="Toggle theme" onClick={onThemeToggle}>
          <ThemeIcon size={18} />
        </button>
      </nav>
    </header>
  );
}
