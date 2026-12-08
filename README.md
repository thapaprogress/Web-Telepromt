# CueGlass Studio — Zoom-Invisible Stealth Teleprompter

A modern broadcast teleprompter & stealth overlay desktop application built with **React 19, TypeScript, Tailwind CSS, Vite, and Electron**. Designed for **online presentations, Zoom/Teams/Meet interviews, and oral defenses**, featuring OS-level screen-share invisibility (`WDA_EXCLUDEFROMCAPTURE`), live adjustable see-through opacity, click-through ghost mode, and a unified Speech + Q&A Knowledge Base overlay.

---

## Key Features

- **Zoom-Invisible Stealth Overlay (`WDA_EXCLUDEFROMCAPTURE`)**: Hides the teleprompter window from Zoom, Microsoft Teams, Google Meet screen-sharing and screenshots while remaining visible to you on screen.
- **2-Option `Launch Stage` Mode Picker**:
  - **Normal Use (Studio)**: Full-screen opaque black teleprompter for solo rehearsal, camera recording, or beam-splitter stage monitors.
  - **Interview / Zoom Use**: Compact, transparent, always-on-top overlay anchored under your webcam (`top-center`), hidden from the Windows taskbar (`skipTaskbar`).
- **Unified `Speech` & `Q&A KB` Overlay**:
  - Switch seamlessly between your full **Presentation Speech** (`SUS Ph.D. Defense` or any imported script) and **Q&A Knowledge Base Cards** inside the same stealth window.
  - Add new **Scripts (`+ Add Script`)** or **Q&A Cards (`+ Add KB`)** directly inside the Interview Overlay without leaving it.
- **Always-Visible Live Opacity (`35%–100%`)**: Adjust window and canvas transparency live so you can read slides or Zoom video cleanly underneath.
- **Click-Through Ghost Mode (`Ctrl+Shift+G`)**: Lets mouse clicks pass straight through the teleprompter to advance PDF/PowerPoint slides or click Zoom controls underneath.
- **Hands-Free Voice Sync & Beam-Splitter Support**: Optional offline speech tracking (`vosk-browser`) + horizontal/vertical mirror (`M`) + dual-window Stage Monitor sync.

---

## Screenshots

### 1. Studio Editor & Pre-Loaded Script
Select or import `.md`, `.txt`, `.docx`, or `.srt/.vtt` scripts, edit inline, and click **`Launch Stage`**.

![Studio Editor](guide_assets/ss1_editor.png)

### 2. 2-Option Stage Mode Picker (`Normal Use` vs `Interview / Zoom Use`)
Choose full-screen rehearsal or the transparent, Zoom-invisible overlay for the same active script.

![Choose Stage Mode Picker](guide_assets/ss2_mode_picker.png)

### 3. Transparent Stealth Overlay (`Speech` | `Q&A KB` + Live Opacity + `+ Add Script` / `+ Add KB`)
Floats under your webcam with always-visible **Opacity (`Op 35%–100%`)**, **Ghost Mode**, **Speed (`WPM`)**, and instant **Script / Q&A** switching.

![Transparent Stealth Overlay](guide_assets/ss3_stealth_stage.png)

---

## How to Use During a Live Zoom Presentation

1. **Open Your Presentation Slides**: Open your PDF or browser presentation full-screen (or in its own window).
2. **Launch CueGlass Studio**: Open `CueGlass-Studio-Portable.exe` (or installed `CueGlass Studio`) and select your script.
3. **Enter Stealth Mode**: Click **`Launch Stage`** → **`Interview / Zoom Use`** (your window jumps to `top-center` right below your webcam and becomes invisible to screen capture).
4. **Adjust Transparency**: Drag the **`Op`** slider (`70%–88%` recommended) so your slides remain visible behind the scrolling text.
5. **Share Only Your Slides Window in Zoom**: Click **Share Screen** in Zoom and select **only your PDF/Browser window** (double safeguard alongside `WDA_EXCLUDEFROMCAPTURE`).
6. **Control Hands-Free While Presenting**:
   - Press **`Ctrl + Shift + G`** to turn on **Click-Through Ghost Mode** (click/advance slides normally through the overlay).
   - Press **`Ctrl + Shift + Space`** to **Play / Pause** scrolling.
   - Press **`Ctrl + Shift + ↑ / ↓`** to adjust **WPM speed** on the fly.
   - Press **`Ctrl + Shift + H`** anytime for **Panic Hide / Restore**.

> See [CueGlass_Zoom_Stealth_User_Guide.pdf](CueGlass_Zoom_Stealth_User_Guide.pdf) for the printable A4 visual guide.

---

## Complete Shortcut Keys Reference

![CueGlass Shortcut Keys Cheat Sheet](CueGlass_Shortcut_Keys_CheatSheet.png)

### Global Stealth Hotkeys (Work Even While Zoom / PDF Has Focus)

| Shortcut | Action | Description |
| :--- | :--- | :--- |
| `Ctrl + Shift + H` | **Panic Hide / Show** | Instantly hides or restores the overlay without stealing Zoom focus |
| `Ctrl + Shift + Space` | **Play / Pause Scroll** | Starts or pauses scrolling in Stealth Stage & Interview Overlay |
| `Ctrl + Shift + G` | **Click-Through Ghost** | Mouse clicks pass through CueGlass to PDF / Zoom underneath |
| `Ctrl + Shift + ↑` | **Speed Up (+10 WPM)** | Increases teleprompter reading speed globally |
| `Ctrl + Shift + ↓` | **Speed Down (-10 WPM)** | Decreases teleprompter reading speed globally |
| `Ctrl + Shift + ←` | **Previous Q&A Card** | Jumps to previous cue card (Interview Overlay mode) |
| `Ctrl + Shift + →` | **Next Q&A Card** | Jumps to next cue card (Interview Overlay mode) |
| `Ctrl + Shift + K` | **Quick Jump / Focus** | Opens Quick Jump search & restores overlay focus |

### In-App Stage Hotkeys (When CueGlass Has Focus)

| Key | Action | Description |
| :--- | :--- | :--- |
| `Space` | **Play / Pause** | Toggle auto-scrolling |
| `↑` / `↓` | **Speed Up / Down** | Adjust WPM reading speed |
| `←` / `→` | **Nudge Back / Forward** | Scroll backward or forward |
| `R` | **Reset to Top** | Jump back to top of script |
| `M` | **Mirror Horizontal** | Flip horizontally for beam-splitter glass |
| `V` | **Toggle Voice Sync** | Hands-free voice-following scroll |
| `F` | **Toggle Fullscreen** | Toggle fullscreen stage |
| `Esc` | **Exit Stage** | Return to Studio Editor |

---

## Installation & Build From Source

### Prerequisites
- [Node.js 22+](https://nodejs.org/) or [Bun](https://bun.sh/)

### 1. Install Dependencies
```bash
bun install
# or: npm install
```

### 2. Run Web Dev Server
```bash
bun run dev
# Opens at http://localhost:3000
```

### 3. Type-Check & Build Production Web Bundle
```bash
bun run lint
bun run build
```

### 4. Build Windows Desktop `.exe` (NSIS Installer + Portable `.exe`)
```bash
bun run dist:win
# Outputs release/CueGlass Studio-Setup-1.0.0-x64.exe & release/CueGlass-Studio-Portable.exe
```
