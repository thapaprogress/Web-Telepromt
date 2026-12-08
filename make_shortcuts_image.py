"""Generate a crisp, 300 DPI CueGlass Studio Shortcut Keys Cheat Sheet PNG."""
import os
import matplotlib.pyplot as plt
from matplotlib.patches import FancyBboxPatch

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "CueGlass_Shortcut_Keys_CheatSheet.png")

fig, ax = plt.subplots(figsize=(14, 8.8), dpi=300)
ax.set_xlim(0, 100)
ax.set_ylim(0, 100)
ax.axis("off")
fig.patch.set_facecolor("#090D16")
ax.set_facecolor("#090D16")

# Header
ax.text(50, 96.2, "CueGlass Studio (Web-Telepromt) — Complete Shortcut Keys Cheat Sheet",
        color="#F8FAFC", fontsize=17, fontweight="bold", ha="center", va="top")
ax.text(50, 92.6, "Zoom-Invisible Stealth Stage & Interview Overlay · Desktop (.exe) Global + In-App Controls",
        color="#38BDF8", fontsize=10.5, fontweight="bold", ha="center", va="top")

# Left Panel: Global System-Wide Hotkeys (Work even while Zoom / PDF has focus)
left_bg = FancyBboxPatch((2.2, 13.5), 46.8, 76.0, boxstyle="round,pad=0.6,rounding_size=1.4",
                         facecolor="#0F172A", edgecolor="#10B981", linewidth=1.8, zorder=1)
ax.add_patch(left_bg)
left_hdr = FancyBboxPatch((2.2, 83.2), 46.8, 6.3, boxstyle="round,pad=0.4,rounding_size=1.2",
                          facecolor="#065F46", edgecolor="#10B981", linewidth=1.0, zorder=2)
ax.add_patch(left_hdr)
ax.text(25.6, 86.35, "GLOBAL STEALTH HOTKEYS (Work Even Inside Zoom / PDF)",
        color="#ECFDF5", fontsize=10.5, fontweight="bold", ha="center", va="center", zorder=3)

global_keys = [
    ("Ctrl + Shift + H", "Panic Hide / Show", "Instantly hides or restores overlay without stealing focus"),
    ("Ctrl + Shift + Space", "Play / Pause Scroll", "Starts or pauses scroll in Stealth & Interview Overlay"),
    ("Ctrl + Shift + G", "Click-Through Ghost", "Clicks pass through CueGlass to PDF / Zoom below"),
    ("Ctrl + Shift + ↑", "Speed Up (+10 WPM)", "Increases teleprompter reading speed globally"),
    ("Ctrl + Shift + ↓", "Speed Down (-10 WPM)", "Decreases teleprompter reading speed globally"),
    ("Ctrl + Shift + ←", "Previous Q&A Card", "Jumps to previous cue card (Interview Overlay mode)"),
    ("Ctrl + Shift + →", "Next Q&A Card", "Jumps to next cue card (Interview Overlay mode)"),
    ("Ctrl + Shift + K", "Quick Jump / Focus", "Opens Quick Jump search & restores overlay focus"),
]

y = 77.8
for k, title, desc in global_keys:
    kp = FancyBboxPatch((3.5, y - 2.6), 15.6, 4.8, boxstyle="round,pad=0.3,rounding_size=0.7",
                        facecolor="#1E293B", edgecolor="#34D399", linewidth=1.1, zorder=3)
    ax.add_patch(kp)
    ax.text(11.3, y - 0.2, k, color="#34D399", fontsize=8.3, fontweight="bold",
            ha="center", va="center", family="monospace", zorder=4)
    ax.text(20.4, y + 0.9, title, color="#F8FAFC", fontsize=9.6, fontweight="bold", va="center", zorder=4)
    ax.text(20.4, y - 1.5, desc, color="#94A3B8", fontsize=7.4, va="center", zorder=4)
    y -= 8.2

# Right Panel: In-App Stage Hotkeys (When CueGlass Stage is focused)
right_bg = FancyBboxPatch((51.0, 13.5), 46.8, 76.0, boxstyle="round,pad=0.6,rounding_size=1.4",
                          facecolor="#0F172A", edgecolor="#38BDF8", linewidth=1.8, zorder=1)
ax.add_patch(right_bg)
right_hdr = FancyBboxPatch((51.0, 83.2), 46.8, 6.3, boxstyle="round,pad=0.4,rounding_size=1.2",
                           facecolor="#0C4A6E", edgecolor="#38BDF8", linewidth=1.0, zorder=2)
ax.add_patch(right_hdr)
ax.text(74.4, 86.35, "IN-APP STAGE HOTKEYS (When CueGlass Is Focused)",
        color="#F0F9FF", fontsize=10.5, fontweight="bold", ha="center", va="center", zorder=3)

stage_keys = [
    ("Space", "Play / Pause", "Toggle auto-scrolling in Launch Stage & Stealth Stage"),
    ("↑  /  ↓", "Speed Up / Down", "Adjust scroll pace (WPM) cleanly while reading"),
    ("←  /  →", "Nudge Back / Forward", "Jump backward or forward a few lines on stage"),
    ("R", "Reset to Top", "Return immediately to SLIDE 1 / top of script"),
    ("M", "Mirror Horizontal", "Flip text horizontally for beam-splitter glass rigs"),
    ("V", "Toggle Voice Sync", "Hands-free scrolling that follows your spoken voice"),
    ("F", "Toggle Fullscreen", "Expand or exit fullscreen teleprompter stage"),
    ("Esc", "Exit Stage / Popover", "Close popover or exit Stage back to Editor"),
]

y = 77.8
for k, title, desc in stage_keys:
    kp = FancyBboxPatch((52.6, y - 2.6), 12.2, 4.8, boxstyle="round,pad=0.3,rounding_size=0.7",
                        facecolor="#1E293B", edgecolor="#38BDF8", linewidth=1.1, zorder=3)
    ax.add_patch(kp)
    ax.text(58.7, y - 0.2, k, color="#38BDF8", fontsize=9.2, fontweight="bold",
            ha="center", va="center", family="monospace", zorder=4)
    ax.text(66.4, y + 0.9, title, color="#F8FAFC", fontsize=9.8, fontweight="bold", va="center", zorder=4)
    ax.text(66.4, y - 1.5, desc, color="#94A3B8", fontsize=7.9, va="center", zorder=4)
    y -= 8.2

# Bottom Zoom Stealth Workflow Strip
bot_bg = FancyBboxPatch((2.2, 2.5), 95.6, 8.6, boxstyle="round,pad=0.5,rounding_size=1.2",
                        facecolor="#1E293B", edgecolor="#64748B", linewidth=1.2, zorder=1)
ax.add_patch(bot_bg)
ax.text(50, 8.4, "ZOOM PRESENTATION WORKFLOW (100% HIDDEN FROM SCREEN-SHARE)",
        color="#FACC15", fontsize=9.8, fontweight="bold", ha="center", va="center", zorder=2)
ax.text(50, 4.9,
        "1. Open PDF Slides in Browser   →   2. Click 'Stealth Stage' in CueGlass (Invisible via WDA_EXCLUDEFROMCAPTURE)   →   "
        "3. Share ONLY PDF Window in Zoom   →   4. Press Ctrl+Shift+G (Ghost) + Ctrl+Shift+Space (Roll)",
        color="#E2E8F0", fontsize=8.4, ha="center", va="center", zorder=2)

fig.savefig(OUT, dpi=300, bbox_inches="tight", pad_inches=0.15, facecolor="#090D16")
plt.close(fig)
print("Saved:", OUT)
