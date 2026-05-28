import {
  Circle,
  Edit3,
  MousePointer2,
  MoveRight,
  Pencil,
  Slash,
  Square,
  Type
} from "lucide-react";
import React from "react";
import { COLORS, STROKE_WIDTHS, TOOLS } from "../utils/constants.js";

const ICONS = {
  selection: MousePointer2,
  rectangle: Square,
  ellipse: Circle,
  arrow: MoveRight,
  line: Slash,
  pencil: Pencil,
  text: Type
};

export default function Toolbar({ appState, onChange }) {
  return (
    <section className="toolbar" aria-label="Drawing tools">
      <div className="tool-group">
        {TOOLS.map((tool) => {
          const Icon = ICONS[tool];
          return (
            <button
              className={`icon-button ${appState.activeTool === tool ? "is-active" : ""}`}
              type="button"
              key={tool}
              title={tool}
              aria-label={tool}
              onClick={() => onChange({ activeTool: tool })}
            >
              <Icon size={18} strokeWidth={2.2} />
            </button>
          );
        })}
      </div>
      <div className="tool-group tool-group--colors" aria-label="Stroke colors">
        {COLORS.map((color) => (
          <button
            key={color}
            className={`color-swatch ${appState.stroke === color ? "is-active" : ""}`}
            type="button"
            title={color}
            aria-label={`Stroke ${color}`}
            onClick={() => onChange({ stroke: color })}
            style={{ "--swatch": color }}
          />
        ))}
        <input
          className="native-color"
          type="color"
          title="Custom stroke"
          aria-label="Custom stroke color"
          value={appState.stroke}
          onChange={(event) => onChange({ stroke: event.target.value })}
        />
      </div>
      <div className="tool-group" aria-label="Stroke width">
        {STROKE_WIDTHS.map((width) => (
          <button
            className={`width-button ${appState.strokeWidth === width ? "is-active" : ""}`}
            key={width}
            type="button"
            title={`${width}px`}
            aria-label={`${width}px stroke`}
            onClick={() => onChange({ strokeWidth: width })}
          >
            <span style={{ height: width }} />
          </button>
        ))}
      </div>
    </section>
  );
}
