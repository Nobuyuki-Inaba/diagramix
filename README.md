# Diagramix

Export selected **Mermaid** or **PlantUML** diagram text to **PNG** or **SVG** — fully local, no external requests.

**English** | [日本語](https://github.com/Nobuyuki-Inaba/diagramix/blob/main/README.ja.md)

![Diagramix icon](images/icon.png)

---

## Features

- **Preview** any Mermaid or PlantUML diagram in a side panel — no file saved
- Preview straight from the **clipboard** — no need to paste the diagram into a file first
- **Zoom and pan** large diagrams, with a **minimap** for orientation
- Switch Mermaid **color themes** live inside the preview panel and see the result instantly
- **Save as PNG or SVG** directly from the preview panel toolbar
- Export commands also available via the Command Palette for direct file save without preview
- PNG renders at 2× resolution for crisp output on retina/HiDPI screens
- SVG output is lossless and scalable — ideal for documentation and presentations
- Everything runs locally — no internet connection required

---

## Requirements

| Diagram type | Requirement |
|---|---|
| Mermaid | None — bundled inside the extension |
| PlantUML | Java (JRE 8 or later) + `plantuml.jar` |

Download `plantuml.jar` from [plantuml.com/download](https://plantuml.com/download).

---

## How to Use

### Preview (recommended)

1. Select your diagram source text in the editor.
2. Right-click → **Mermaid/PlantUML: Preview Diagram** (or run it from the Command Palette).
3. A side panel opens showing the rendered diagram.
4. For Mermaid: use the **Theme** dropdown in the toolbar to switch themes live.
5. Click **Save as PNG** or **Save as SVG** in the toolbar to export the file.

### Preview from the clipboard

Copy a diagram from anywhere — a chat log, a code review, a web page — then run
**Mermaid/PlantUML: Preview Diagram from Clipboard** from the Command Palette (`Ctrl+Shift+P`).
No editor selection is needed, and a surrounding Markdown code fence (```` ```mermaid ````) is stripped automatically.

### Export directly (no preview)

Use the Command Palette (`Ctrl+Shift+P`) and run:
- **Mermaid/PlantUML: Export Selection to PNG**
- **Mermaid/PlantUML: Export Selection to SVG**

A save dialog appears immediately — no preview panel is opened.

> These export commands can optionally be added to the right-click context menu via the `diagramix.showExportInContextMenu` setting.

---

## Preview Panel

The preview panel toolbar contains:

| Control | Description |
|---|---|
| **Save as PNG** | Saves the current diagram as a 2× PNG |
| **Save as SVG** | Saves the current diagram as a vector SVG |
| **− / +** | Zoom out / in |
| **Fit** | Scales the diagram to fit the panel |
| **1:1** | Resets to actual size (100%) |
| **Minimap** | Shows or hides the minimap |
| **Theme (Mermaid only)** | Switches the Mermaid color theme and re-renders live |
| **Open settings ↗** | Opens extension settings |

### Navigating the diagram

| Action | Gesture |
|---|---|
| Pan | Drag the diagram, or scroll the wheel (hold `Shift` for horizontal) |
| Zoom | `Ctrl` + wheel (zooms toward the pointer), or the toolbar buttons |
| Zoom in | Double-click |
| Keyboard | `+` / `-` to zoom, `0` to fit, `1` for actual size |
| Jump | Click or drag inside the minimap |

The minimap appears in the bottom-right corner whenever the diagram is larger than the panel, and hides itself once the whole diagram is visible.

> **PlantUML note:** Color themes do not apply to PlantUML diagrams. Use `skinparam` directives inside your diagram source to control PlantUML styling.

---

## PlantUML Setup

The extension looks for `plantuml.jar` in this order:

1. The `diagramix.plantumlJarPath` VS Code setting (highest priority)
2. The `PLANTUML_JAR` environment variable
3. Common install paths (`/usr/share/plantuml`, `/usr/local/lib`, `C:\ProgramData\chocolatey\lib\plantuml`, etc.)

If Java or the jar file is not found, the extension shows an error message with instructions.

### Setting the jar path manually

Open **Settings** (`Ctrl+,`) and search for `diagramix`:

```json
"diagramix.plantumlJarPath": "C:\\tools\\plantuml.jar"
```

---

## Supported Mermaid Diagram Types

All diagram types supported by [Mermaid](https://mermaid.js.org/) work, including:

- Flowcharts (`graph TD`, `flowchart LR`, …)
- Sequence diagrams
- Class diagrams
- State diagrams
- Entity-relationship diagrams
- Gantt charts
- Pie charts

---

## Extension Settings

| Setting | Default | Description |
|---|---|---|
| `diagramix.plantumlJarPath` | `""` | Absolute path to `plantuml.jar`. Leave empty to auto-detect. |
| `diagramix.mermaidTheme` | `"default"` | Default Mermaid color theme. Choices: `default`, `base`, `dark`, `forest`, `neutral`, `neo`, `neo-dark`. |
| `diagramix.showExportInContextMenu` | `false` | Show export PNG/SVG commands in the editor right-click menu. Preview is always shown. |

---

## Building from Source

```bash
npm install
npm run build   # production build → dist/
```

Press **F5** in VS Code to open an Extension Development Host for manual testing.

---

## License

MIT
