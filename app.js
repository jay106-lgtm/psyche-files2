/**
 * THE PSYCHE FILES — Application Orchestrator
 */

import { StorageManager } from "./storage-manager.js";
import { DataLoader } from "./data-loader.js";
import { StateManager } from "./state-manager.js";
import { AudioManager } from "./audio-manager.js";
import { AnimationManager } from "./animation-manager.js";
import { SceneManager } from "./scene-manager.js";
import { NavigationController } from "./navigation.js";
import { EvidenceManager } from "./evidence-manager.js";
import { EvidenceBoard } from "./evidence-board.js";
import { ReportEngine } from "./report-engine.js";
import { InvestigationEngine } from "./investigation-engine.js";
import { TutorialEngine } from "./tutorial-engine.js";
import { UIRenderer } from "./ui-renderer.js";

function showToast(message) {
  const stack = document.getElementById("toast-stack");
  if (!stack) return;
  const el = document.createElement("div");
  el.className = "toast";
  el.textContent = message;
  stack.appendChild(el);
  setTimeout(() => {
    el.style.opacity = "0";
    el.style.transition = "opacity 280ms ease";
    setTimeout(() => el.remove(), 300);
  }, 3800);
}

async function bootstrap() {
  let state = null;
  try {
  const storage = new StorageManager();
  state = new StateManager(storage);
  const audio = new AudioManager(storage);
  const anim = new AnimationManager(audio);
  const scenes = new SceneManager(anim);
  const evidence = new EvidenceManager(state, audio, showToast);
  const board = new EvidenceBoard(state, audio, showToast);
  const report = new ReportEngine(state, storage);
  const engine = new InvestigationEngine(state, evidence, report, audio, showToast);
  const tutorial = new TutorialEngine(state, storage, audio, showToast);

  let ui = null;

  const nav = new NavigationController(state, scenes, audio, (screenId) => {
    if (!ui) return;
    if (screenId === "opening") ui.renderOpening();
    if (screenId === "archive") ui.renderArchive();
    if (screenId === "tutorial") ui.renderTutorial();
    if (screenId === "case-intro") ui.renderCaseIntro();
    if (screenId === "workspace") ui.renderWorkspace();
  });

  ui = new UIRenderer({
    state,
    storage,
    engine,
    evidence,
    board,
    tutorial,
    audio,
    anim,
    nav,
    toast: showToast
  });

  state.subscribe((_, reason) => {
    if (reason === "screen" || reason === "status") return;
    if (state.ui.activeScreen === "workspace") {
      ui.renderWorkspace();
    }
  });

  document.querySelectorAll("[data-action='toggle-audio']").forEach((btn) => {
    btn.addEventListener("click", () => {
      const enabled = audio.toggle();
      ui.syncAudioButtons();
      showToast(enabled ? "Soothing background sound enabled." : "Audio muted.");
    });
  });

  // Resume ambient audio gracefully on first gesture if the user left Sound ON
  const unlockSavedAudio = () => {
    audio.resumeIfEnabled();
    window.removeEventListener("pointerdown", unlockSavedAudio);
    window.removeEventListener("keydown", unlockSavedAudio);
  };
  window.addEventListener("pointerdown", unlockSavedAudio, { once: true });
  window.addEventListener("keydown", unlockSavedAudio, { once: true });

  const safeGoTo = (screenId, label) => {
    nav.goTo(screenId, label).catch((err) => {
      console.error(`[Navigation] Failed to navigate to ${screenId}:`, err);
      const curtain = document.getElementById("scene-curtain");
      if (curtain) { curtain.style.opacity = "0"; curtain.style.pointerEvents = "none"; }
      showToast("Navigation error — check console details.");
    });
  };

  document.getElementById("btn-opening-enter")?.addEventListener("click", () => {
    audio.playClick();
    safeGoTo("archive", "OPENING ARCHIVE");
  });

  document.getElementById("btn-opening-resume")?.addEventListener("click", () => {
    const activeId = state.ui.activeCaseId;
    const entry = state.getCatalogEntry(activeId);
    state.ensureSession({ restart: false });
    engine.enterCurrentSceneEffects();
    state.ui.activeModule = "scene";
    safeGoTo("workspace", `RETURNING TO ${String(entry?.location || entry?.title || "CASE FILE").toUpperCase()}`);
  });

  document.getElementById("btn-opening-restart")?.addEventListener("click", () => {
    const activeId = state.ui.activeCaseId;
    const entry = state.getCatalogEntry(activeId);
    const codeLabel = entry ? `Case ${entry.code}` : "this case";
    if (!window.confirm(`Restart ${codeLabel} fresh from the beginning? All current progress for ${codeLabel} will be cleared.`)) {
      return;
    }
    ui.clearTransientState();
    state.resetCase(activeId);
    ui.renderOpening();
    showToast(`${codeLabel} reset — ready to start fresh.`);
  });

  document.getElementById("btn-global-brand")?.addEventListener("click", () => {
    audio.playClick();
    safeGoTo("opening", "THE PSYCHE FILES");
  });

  document.getElementById("btn-topbar-tutorial")?.addEventListener("click", () => {
    audio.playClick();
    ui.openCaseGuideModal(state.ui.activeCaseId);
  });

  document.getElementById("btn-ws-tutorial")?.addEventListener("click", () => {
    audio.playClick();
    ui.openCaseGuideModal(state.ui.activeCaseId);
  });

  document.getElementById("btn-ws-archive")?.addEventListener("click", () => {
    audio.playClick();
    safeGoTo("archive", "RETURNING TO ARCHIVE");
  });

  document.getElementById("btn-ws-restart")?.addEventListener("click", () => {
    const entry = state.getCatalogEntry(state.ui.activeCaseId);
    const codeLabel = entry ? `Case ${entry.code}` : "this case";
    if (!window.confirm(`Restart ${codeLabel} completely fresh from the beginning? Current progress will be cleared.`)) {
      return;
    }
    ui.clearTransientState();
    state.ensureSession({ restart: true });
    engine.enterCurrentSceneEffects();
    state.ui.activeReport = null;
    state.ui.activeModule = "scene";
    showToast(`${codeLabel} restarted fresh from the beginning.`);
    state.emit("replay");
  });

  document.querySelectorAll(".rail-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      nav.setWorkspaceModule(btn.dataset.module);
    });
  });

  window.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape") {
      const modalRoot = document.getElementById("modal-root");
      if (modalRoot && modalRoot.innerHTML.trim() !== "") {
        modalRoot.innerHTML = "";
      }
    }
  });

  const barFill = document.getElementById("preloader-bar-fill");
  const statusText = document.getElementById("preloader-status");
  const setProgress = (pct, text) => {
    if (barFill) barFill.style.width = `${pct}%`;
    if (statusText) statusText.textContent = text;
  };

  try {
    state.setAppStatus("INITIALIZING");
    setProgress(18, "Retrieving case records");
    const loader = new DataLoader();
    const loadedData = await loader.loadAll();
    state.setLoadedData(loadedData);

    const bundle = state.getActiveBundle();
    if (!bundle) {
      throw new Error(`Case bundle ${state.ui.activeCaseId} could not be resolved.`);
    }

    // Preload catalog & active case assets immediately; secondary case assets load lazily on switch
    const assetUrls = [
      ...loadedData.catalog.map((c) => c.heroImage),
      ...loadedData.catalog.map((c) => c.briefImage),
      ...bundle.caseData.scenes.map((s) => s.heroImage),
      ...bundle.locations.map((l) => l.image),
      ...bundle.characters.map((c) => c.portrait),
      ...bundle.evidence.map((e) => e.image)
    ];

    setProgress(35, "Preparing archival plates");
    await scenes.preloadAssets(assetUrls, (pct, msg) => {
      setProgress(35 + Math.round(pct * 0.6), msg);
    });

    setProgress(100, "Archive ready");
    state.setAppStatus("READY");
    ui.syncAudioButtons();

    await new Promise((r) => setTimeout(r, 240));
    await nav.goTo("opening");
  } catch (err) {
    console.error("[Bootstrap] Fatal load error:", err);
    state?.setAppStatus("ERROR", err);
    const preloader = document.getElementById("screen-preloader");
    if (preloader) {
      preloader.classList.remove("is-active");
      preloader.hidden = true;
    }
    document.body.innerHTML = `
      <div class="fatal-error">
        <div style="max-width:560px; border:1px solid var(--line-crimson); background:var(--bg-surface); padding:2rem;">
          <div class="eyebrow eyebrow--crimson">ARCHIVE LOAD FAILURE</div>
          <h1 class="section-title" style="margin-top:0.5rem;">Unable to initialize archive files</h1>
          <p class="prose-muted" style="font-size:0.9rem;">${String(err.message || err)}</p>
          <p class="eyebrow" style="margin-top:1rem;">Serve over HTTP (e.g. <code>python -m http.server</code>) to load ES modules and JSON records.</p>
        </div>
      </div>
    `;
  }
  } catch (outerErr) {
    console.error("[Bootstrap] Startup error:", outerErr);
    const status = document.getElementById("preloader-status");
    if (status) status.textContent = `Error: ${outerErr?.message || outerErr}`;
  }
}

bootstrap();
