"""Build CueGlass_Zoom_Stealth_User_Guide.html & .pdf with real screenshots,
shortcut cheat sheet, and step-by-step Zoom presentation workflow.
"""
import os
import subprocess

HERE = os.path.dirname(os.path.abspath(__file__))
HTML_OUT = os.path.join(HERE, "CueGlass_Zoom_Stealth_User_Guide.html")
PDF_OUT = os.path.join(HERE, "CueGlass_Zoom_Stealth_User_Guide.pdf")

EDGE_CANDIDATES = [
    r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
    r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
]

CSS = r"""
@page { size: A4; margin: 12mm 14mm; }
* { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { font-family: "Segoe UI", -apple-system, Roboto, Arial, sans-serif; font-size: 9.4pt; line-height: 1.45; color: #0f172a; max-width: 182mm; margin: 0 auto; }
h1 { font-size: 18pt; color: #082f49; margin: 0 0 4px 0; border-bottom: 3px solid #0c4a6e; padding-bottom: 6px; }
h2 { font-size: 12.2pt; color: #0c4a6e; margin: 14px 0 6px 0; border-left: 4px solid #10b981; padding-left: 8px; }
.sub { font-size: 9.8pt; color: #0f766e; font-weight: 600; margin-bottom: 10px; }
.wf-grid { display: grid; grid-template-columns: repeat(5, 1fr); gap: 6px; margin: 10px 0 14px 0; }
.wf-step { background: #f0f9ff; border: 1px solid #bae6fd; border-top: 3.5px solid #0c4a6e; border-radius: 6px; padding: 7px 6px; text-align: center; font-size: 8.1pt; }
.wf-step strong { display: block; color: #082f49; font-size: 8.6pt; margin-bottom: 3px; }
.card { border: 1px solid #cbd5e1; border-radius: 8px; padding: 10px 12px; margin-bottom: 11px; background: #fff; page-break-inside: avoid; }
.card img { width: 100%; border-radius: 6px; border: 1px solid #cbd5e1; margin-top: 6px; display: block; }
.grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.pill { display: inline-block; background: #ecfdf5; color: #065f46; border: 1px solid #6ee7b7; border-radius: 999px; padding: 1px 8px; font-size: 7.8pt; font-weight: 700; margin-right: 4px; }
.warn { background: #fffbeb; border: 1px solid #fcd34d; border-left: 4px solid #d97706; border-radius: 6px; padding: 8px 11px; font-size: 8.7pt; margin-bottom: 10px; page-break-inside: avoid; }
code { background: #f1f5f9; border: 1px solid #cbd5e1; border-radius: 4px; padding: 1px 5px; font-family: Consolas, monospace; font-size: 8.4pt; color: #0c4a6e; font-weight: 700; }
ul { margin: 4px 0; padding-left: 17px; }
li { margin-bottom: 3px; }
"""

HTML = f"""<!DOCTYPE html><html lang='en'><head><meta charset='utf-8'>
<title>CueGlass Studio — Zoom Stealth Teleprompter User Guide</title><style>{CSS}</style></head>
<body>
  <h1>CueGlass Studio — Zoom Stealth Teleprompter Guide</h1>
  <div class='sub'>Complete Visual Workflow, Real Screenshots &amp; Shortcut Keys for Hidden Presentation Delivery</div>

  <div class='warn'>
    <strong>Why Others Cannot See It on Zoom:</strong> CueGlass Desktop (<code>CueGlass-Studio-Portable.exe</code> / <code>CueGlass Studio-Setup-1.0.0-x64.exe</code>) calls Windows <code>SetWindowDisplayAffinity(WDA_EXCLUDEFROMCAPTURE)</code>, making the teleprompter window 100% invisible to Zoom, Teams, Meet screen-share and screenshots while staying readable above your slides.
  </div>

  <h2>1. End-to-End Zoom Presentation Workflow (5 Steps)</h2>
  <div class='wf-grid'>
    <div class='wf-step'><strong>1. Open Slides</strong>Open your PDF/HTML slides in browser or viewer.</div>
    <div class='wf-step'><strong>2. Launch CueGlass</strong>Open <code>CueGlass-Studio-Portable.exe</code> &amp; pick your script.</div>
    <div class='wf-step'><strong>3. Stealth Stage</strong>Click <code>Launch Stage</code> &rarr; <code>Interview / Zoom Use</code>.</div>
    <div class='wf-step'><strong>4. Share Window</strong>In Zoom, share <em>ONLY</em> your PDF window (not Desktop).</div>
    <div class='wf-step'><strong>5. Ghost + Roll</strong>Press <code>Ctrl+Shift+G</code> then <code>Ctrl+Shift+Space</code>.</div>
  </div>

  <div class='card'>
    <span class='pill'>Step 1 &amp; 2</span> <strong>Studio Editor — Pre-Loaded Ph.D. Script &amp; Launch Stage</strong>
    <div style='font-size:8.6pt; color:#334155; margin-top:3px;'>Your 29-slide script (<code>SUS Ph.D. Defense (29 Slides &middot; 20 Min)</code>) is pre-loaded in the left folder. Click <code>Launch Stage</code> at the top-right to choose how to display it.</div>
    <img src='guide_assets/ss1_editor.png' alt='Studio Editor'>
  </div>

  <div class='card'>
    <span class='pill'>Step 3</span> <strong>2-Option Mode Picker — Normal Use vs. Interview / Zoom Use</strong>
    <div style='font-size:8.6pt; color:#334155; margin-top:3px;'>Clicking <code>Launch Stage</code> lets you choose <strong>Normal Use (Studio)</strong> (opaque black rehearsal) or <strong>Interview / Zoom Use</strong> (transparent, always-on-top under webcam, hidden from Zoom).</div>
    <img src='guide_assets/ss2_mode_picker.png' alt='Choose Stage Mode Picker'>
  </div>

  <div class='card'>
    <span class='pill'>Step 4 &amp; 5</span> <strong>Transparent Stealth Stage — Live Opacity Slider &amp; Webcam Eyeline</strong>
    <div style='font-size:8.6pt; color:#334155; margin-top:3px;'><code>Stealth On</code> keeps the window invisible to Zoom while the <strong>Opacity slider (35%–100%)</strong> lets you see your slides cleanly behind the scrolling text. Adjust WPM or toggle Voice-Sync anytime.</div>
    <img src='guide_assets/ss3_stealth_stage.png' alt='Transparent Stealth Stage'>
  </div>

  <h2>2. Complete Shortcut Keys Cheat Sheet (Global + In-App)</h2>
  <div class='card'>
    <img src='CueGlass_Shortcut_Keys_CheatSheet.png' alt='Shortcut Keys Cheat Sheet' style='margin-top:0;'>
  </div>

  <h2>3. Best Practices &amp; Pre-Flight Checklist Before Live Zoom</h2>
  <div class='grid-2'>
    <div class='card'>
      <strong>During Presentation (Slides 1–29)</strong>
      <ul>
        <li>Press <code>Ctrl+Shift+G</code> (Ghost Mode) so mouse clicks pass straight through CueGlass to advance your PDF slides underneath.</li>
        <li>Press <code>Ctrl+Shift+Space</code> to start/pause scrolling; use <code>Ctrl+Shift+Up/Down</code> to match your speaking pace.</li>
        <li>Emergency hide: <code>Ctrl+Shift+H</code> hides/restores instantly.</li>
      </ul>
    </div>
    <div class='card'>
      <strong>Natural Eye-Contact Rules</strong>
      <ul>
        <li>Keep CueGlass centered right under your laptop webcam at <code>75–88%</code> opacity.</li>
        <li>Sit ~60–70 cm from the screen so your eyes stay aligned with the camera lens.</li>
        <li>Always share a <strong>specific application window</strong> in Zoom (PDF/Browser) as a double safeguard, and test once with a second device before Dec 12.</li>
      </ul>
    </div>
  </div>
</body></html>"""

with open(HTML_OUT, "w", encoding="utf-8") as f:
    f.write(HTML)
print(f"HTML: {HTML_OUT} ({os.path.getsize(HTML_OUT):,} bytes)")

edge = next((p for p in EDGE_CANDIDATES if os.path.exists(p)), None)
subprocess.run([edge, "--headless=new", "--disable-gpu", "--no-pdf-header-footer",
                "--allow-file-access-from-files", f"--print-to-pdf={PDF_OUT}",
                "file:///" + HTML_OUT.replace("\\", "/")], check=True, capture_output=True)
print(f"PDF:  {PDF_OUT} ({os.path.getsize(PDF_OUT):,} bytes)")

