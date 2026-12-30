/**
 * THE PSYCHE FILES — Full Experience UI Renderer
 * Zero spoilers, zero branching jargon, zero psychological test labels during play.
 */

import { MIN_REASONING_CHARS, MIN_REASONING_WORDS, validateReasoning } from "./investigation-engine.js";

function esc(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatTime(iso) {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  } catch {
    return iso;
  }
}

function refreshIcons() {
  if (typeof window.lucide !== "undefined" && typeof window.lucide.createIcons === "function") {
    window.lucide.createIcons();
  }
}

export class UIRenderer {
  constructor({ state, storage, engine, evidence, board, tutorial, audio, anim, nav, toast }) {
    this.state = state;
    this.storage = storage;
    this.engine = engine;
    this.evidence = evidence;
    this.board = board;
    this.tutorial = tutorial;
    this.audio = audio;
    this.anim = anim;
    this.nav = nav;
    this.toast = toast;
    this._reasoningError = "";
    this._judgementError = "";
    this._lastInterviewReply = null;
  }

  syncAudioButtons() {
    const on = this.audio.isEnabled();
    document.querySelectorAll("[data-action='toggle-audio']").forEach((btn) => {
      btn.classList.toggle("is-active", on);
      btn.setAttribute("aria-pressed", String(on));
      const label = btn.querySelector(".audio-label");
      if (label) label.textContent = on ? "Sound: On" : "Sound: Off";
      const icon = btn.querySelector("i");
      if (icon) icon.setAttribute("data-lucide", on ? "volume-2" : "volume-x");
    });
    refreshIcons();
  }

  clearTransientState() {
    this._reasoningError = "";
    this._judgementError = "";
    this._lastInterviewReply = null;
  }

  renderOpening() {
    const activeId = this.state.ui.activeCaseId;
    const savedActive = this.state.hasSavedSession(activeId);
    const savedOtherId = activeId === "CASE-001" ? "CASE-002" : "CASE-001";
    const savedOther = this.state.hasSavedSession(savedOtherId);
    const resumeId = savedActive ? activeId : savedOther ? savedOtherId : null;
    const resumeBtn = document.getElementById("btn-opening-resume");
    const restartBtn = document.getElementById("btn-opening-restart");
    if (resumeBtn) {
      if (resumeId) {
        if (this.state.ui.activeCaseId !== resumeId) this.state.switchCase(resumeId);
        const entry = this.state.getCatalogEntry(resumeId);
        const code = entry?.code || "001";
        resumeBtn.textContent = `Resume Case ${code}`;
        resumeBtn.classList.remove("hidden");
        if (restartBtn) {
          restartBtn.textContent = `Restart Case ${code}`;
          restartBtn.classList.remove("hidden");
        }
      } else {
        resumeBtn.classList.add("hidden");
        restartBtn?.classList.add("hidden");
      }
    }
    this.syncAudioButtons();
  }

  renderArchive() {
    const container = document.getElementById("archive-dynamic");
    if (!container) return;

    const catalog = this.state.data?.catalog || [];
    const reports = this.storage.getReports();
    const tutDone = this.storage.isTutorialCompleted();
    const openCount = catalog.filter((c) => c.status === "active").length;

    const cardsHtml = catalog
      .map((item) => {
        const isActive = item.status === "active";
        const itemSave = this.storage.getSession(item.id);
        const itemReports = reports.filter((r) => r.caseId === item.id).length;

        return `
          <article class="case-card case-card--equal ${isActive ? "case-card--active" : "case-card--locked"} stagger-item">
            <div class="case-card__media">
              <img class="case-card__img" src="${esc(item.heroImage)}" alt="${esc(item.title)}" loading="lazy" />
              <div class="case-card__media-scrim"></div>
              <span class="case-card__code-overlay">CASE ${esc(item.code)}</span>
            </div>
            <div class="case-card__body">
              <div>
                <div style="display:flex; gap:0.5rem; flex-wrap:wrap; margin-bottom:0.5rem;">
                  <span class="badge badge--crimson">${esc(item.genre || item.statusLabel)}</span>
                  <span class="badge">${esc(itemSave ? (itemSave.isCompleted ? "COMPLETED" : "IN PROGRESS") : "OPEN FILE")}</span>
                </div>
                <h3 class="case-card__title">${esc(item.title)}</h3>
                <p class="case-card__subtitle">${esc(item.subtitle)}</p>
                <p class="case-card__synopsis">${esc(item.synopsis)}</p>
              </div>
              <div class="case-card__footer">
                <span class="eyebrow">
                  ${itemSave
                    ? `${itemSave.discoveredEvidenceIds.length} ${item.id === "CASE-002" ? "RECORDS" : "EXHIBITS"} IN FILE`
                    : esc(item.dateLabel || "READY")}
                  ${itemReports > 0 ? ` · ${itemReports} REPORT${itemReports === 1 ? "" : "S"}` : ""}
                </span>
                <div style="display:flex; gap:0.5rem; flex-wrap:wrap; align-items:center;">
                  ${itemSave
                    ? `<button class="btn btn--danger btn--sm" data-action="restart-case" data-case-id="${esc(item.id)}">Restart</button>`
                    : ""}
                  <button class="btn btn--primary btn--sm" data-action="open-case" data-case-id="${esc(item.id)}">
                    ${itemSave ? (itemSave.isCompleted ? "Open / Replay" : "Resume File") : "Open Case Dossier"}
                  </button>
                </div>
              </div>
            </div>
          </article>
        `;
      })
      .join("");

    const reportsSection = reports.length === 0
      ? ""
      : `
      <section class="reports-archive">
        <div class="section-header">
          <div>
            <span class="eyebrow">COMPLETED RECORDS</span>
            <h2 class="section-title">Archived Reports</h2>
          </div>
          <span class="eyebrow">${reports.length} SAVED</span>
        </div>
        ${reports
          .map((r) => {
            const caseSave = this.storage.getSession(r.caseId);
            const canReadReport = Boolean(caseSave?.isCompleted);
            return `
          <div class="report-history-row">
            <span class="eyebrow">${esc(r.caseId || "CASE")} · ${esc(r.endingCode || r.reportId)}</span>
            <div>
              <strong style="font-family:var(--font-serif); font-size:1.15rem; font-weight:400;">${esc(r.caseTitle)} — ${esc(r.endingLabel)}</strong>
              <div class="eyebrow" style="margin-top:0.2rem;">${esc(formatTime(r.generatedAt))} · ${esc(r.summary?.discoveredEvidence ?? 0)} ${r.caseId === "CASE-002" ? "RECORDS" : "EXHIBITS"}</div>
            </div>
            <span class="badge ${canReadReport ? "badge--ivory" : ""}">${canReadReport ? (r.summary?.closingConfidence != null ? `CERTAINTY ${esc(r.summary.closingConfidence)}%` : "CLOSED") : "FINISH TO UNLOCK"}</span>
            ${canReadReport
              ? `<button class="btn btn--sm" data-action="view-archived-report" data-report-id="${esc(r.reportId)}">Read Report</button>`
              : `<button class="btn btn--sm btn--ghost" disabled title="Complete this case's Final Judgement to read the report">Locked</button>`}
          </div>
        `;
          })
          .join("")}
      </section>
    `;

    container.innerHTML = `
      <section class="archive-hero stagger-item">
        <div>
          <span class="eyebrow eyebrow--crimson">THE PSYCHE FILES</span>
          <h1 class="display-title" style="font-size:clamp(2.4rem, 5vw, 4rem); margin-top:0.65rem;">Case Archive</h1>
          <p class="archive-hero__desc">
            Two distinct investigations. One record of how people act when truth and self-interest collide.
          </p>
          <div style="margin-top:1.5rem; display:flex; gap:0.75rem; flex-wrap:wrap; align-items:center;">
            <button class="btn ${tutDone ? "btn--sm" : "btn--primary btn--sm"}" id="btn-archive-briefing">
              ${tutDone ? "Revisit The Investigator's Briefing" : "Start The Investigator's Briefing"}
            </button>
            <button class="btn btn--sm" id="btn-archive-op-briefing">Operational Briefing</button>
            <span class="badge ${tutDone ? "badge--ivory" : "badge--crimson"}">${tutDone ? "BRIEFING COMPLETED" : "ORIENTATION READY"}</span>
          </div>
        </div>
        <div class="archive-hero__stats">
          <div class="stat-row">
            <span class="stat-row__label">Open Case Files</span>
            <span class="stat-row__val">${String(openCount).padStart(2, "0")}</span>
          </div>
          <div class="stat-row">
            <span class="stat-row__label">Archived Reports</span>
            <span class="stat-row__val">${String(reports.length).padStart(2, "0")}</span>
          </div>
          <div class="stat-row">
            <span class="stat-row__label">Orientation</span>
            <span class="stat-row__val">${tutDone ? "COMPLETE" : "PENDING"}</span>
          </div>
        </div>
      </section>

      <section class="case-section">
        <div class="section-header">
          <div>
            <span class="eyebrow">INDEX</span>
            <h2 class="section-title">Open Case Files</h2>
          </div>
          <span class="eyebrow">${String(openCount).padStart(2, "0")} ACTIVE</span>
        </div>
        <div class="case-grid">${cardsHtml}</div>
      </section>

      ${reportsSection}
    `;

    document.getElementById("btn-archive-briefing")?.addEventListener("click", () => {
      this.audio.playClick();
      this.tutorial.resetForRevisit("investigator");
      this.nav.goTo("tutorial", "THE INVESTIGATOR'S BRIEFING");
    });

    document.getElementById("btn-archive-op-briefing")?.addEventListener("click", () => {
      this.audio.playClick();
      this.tutorial.resetForRevisit("operational");
      this.nav.goTo("tutorial", "THE OPERATIONAL BRIEFING");
    });

    container.querySelectorAll("[data-action='restart-case']").forEach((btn) => {
      btn.addEventListener("click", () => {
        const caseId = btn.dataset.caseId;
        const entry = this.state.getCatalogEntry(caseId);
        const codeLabel = entry ? `Case ${entry.code}` : caseId;
        if (!window.confirm(`Restart ${codeLabel} completely fresh from the beginning? All current progress for ${codeLabel} will be cleared.`)) {
          return;
        }
        this.audio.playClick();
        this.clearTransientState();
        this.state.resetCase(caseId);
        this.toast(`${codeLabel} reset — ready to start fresh.`);
        this.renderArchive();
      });
    });

    container.querySelectorAll("[data-action='open-case']").forEach((btn) => {
      btn.addEventListener("click", () => {
        const caseId = btn.dataset.caseId;
        this.audio.playClick();
        this.state.switchCase(caseId);
        const entry = this.state.getCatalogEntry(caseId);
        if (this.storage.shouldShowCaseGuidePopup()) {
          this.openCaseGuideModal(caseId);
        } else {
          this.nav.goTo("case-intro", `CASE ${entry?.code || ""} — ${String(entry?.title || "").toUpperCase()}`);
        }
      });
    });

    container.querySelectorAll("[data-action='view-archived-report']").forEach((btn) => {
      btn.addEventListener("click", () => {
        const rep = reports.find((r) => r.reportId === btn.dataset.reportId);
        if (!rep) return;
        const caseSave = this.storage.getSession(rep.caseId);
        if (!caseSave?.isCompleted) {
          this.toast("Complete the case and submit your Final Judgement before reading its report.");
          return;
        }
        if (rep.caseId && this.state.data?.caseBundles?.[rep.caseId]) {
          this.state.switchCase(rep.caseId);
        }
        this.state.ui.activeReport = rep;
        this.state.ensureSession();
        this.state.ui.activeModule = "report";
        this.nav.goTo("workspace", "OPENING ARCHIVED REPORT");
      });
    });

    refreshIcons();
  }

  /* ------------------------------------------------------------------------
     Interactive Investigator's Briefing (8-Module Fictional Tutorial)
     ------------------------------------------------------------------------ */
  renderTutorial() {
    const container = document.getElementById("tutorial-dynamic");
    const data = this.tutorial.getData();
    const modules = this.tutorial.getModules();
    if (!container || !data || modules.length === 0) return;

    const idx = Math.max(0, Math.min(modules.length - 1, this.tutorial.currentIndex));
    const mod = modules[idx];
    const p = this.tutorial.progress;
    const isComplete = this.tutorial.isModuleComplete(mod);

    let taskHtml = "";

    if (mod.interactionType === "nav-practice") {
      taskHtml = `
        <div style="display:flex; gap:0.5rem; flex-wrap:wrap;">
          ${mod.practiceTabs.map((t) => `
            <button class="btn btn--sm ${p.visitedTabs.has(t.id) ? "btn--primary" : ""}" data-tut-tab="${esc(t.id)}">${esc(t.label)}</button>
          `).join("")}
        </div>
        <div class="dossier-note">
          ${mod.practiceTabs.filter((t) => p.visitedTabs.has(t.id)).map((t) => `<div style="margin-bottom:0.35rem;"><strong>${esc(t.label)}:</strong> ${esc(t.note)}</div>`).join("") || "Select at least two practice sections above to preview what each holds."}
        </div>
      `;
    } else if (mod.interactionType === "evidence-practice") {
      const ev = mod.practiceEvidence;
      taskHtml = `
        <div class="unlock-strip">
          <div>
            <span class="eyebrow">${esc(ev.code)} · ${esc(ev.category)}</span>
            <div style="font-family:var(--font-serif); font-size:1.25rem;">${esc(ev.title)}</div>
          </div>
          <button class="btn btn--sm btn--primary" id="btn-tut-inspect-ev">${p.inspectedEvidence ? "Inspected" : "Inspect Exhibit"}</button>
        </div>
        ${p.inspectedEvidence ? `
          <div class="dossier-note">
            <div style="margin-bottom:0.4rem;"><strong>Source:</strong> ${esc(ev.source)} · <strong>Reliability:</strong> ${esc(ev.reliability)}</div>
            <p style="margin:0 0 0.5rem;">${esc(ev.description)}</p>
            <div style="margin-bottom:0.3rem;"><strong>Establishes:</strong> ${esc(ev.establishes)}</div>
            <div><strong>Does Not Establish:</strong> ${esc(ev.doesNotEstablish)}</div>
          </div>
        ` : ""}
      `;
    } else if (mod.interactionType === "location-practice") {
      const loc = mod.practiceLocation;
      taskHtml = `
        <div class="eyebrow">${esc(loc.name)}</div>
        <p style="margin:0; font-size:0.88rem; color:var(--text-ivory-soft);">${esc(loc.description)}</p>
        <div class="hotspot-grid">
          ${loc.hotspots.map((hs) => {
            const done = p.inspectedHotspots.has(hs.id);
            return `
              <div class="hotspot-card ${done ? "is-examined" : ""}">
                <div class="eyebrow">${done ? "EXAMINED" : "POINT OF INTEREST"}</div>
                <strong style="font-family:var(--font-serif); font-size:1.15rem; font-weight:400;">${esc(hs.label)}</strong>
                ${done ? `<p style="font-size:0.83rem; color:var(--text-ivory-soft); margin:0;">${esc(hs.detail)}</p>` : ""}
                <button class="btn btn--sm ${done ? "btn--ghost" : ""}" data-tut-hotspot="${esc(hs.id)}">${done ? "Inspect Again" : "Examine"}</button>
              </div>
            `;
          }).join("")}
        </div>
      `;
    } else if (mod.interactionType === "dossier-practice") {
      const ch = mod.practiceCharacter;
      taskHtml = `
        <div class="unlock-strip">
          <div>
            <span class="eyebrow">${esc(ch.role)}</span>
            <div style="font-family:var(--font-serif); font-size:1.25rem;">${esc(ch.name)}</div>
          </div>
          <button class="btn btn--sm btn--primary" id="btn-tut-dossier">${p.openedDossier ? "Dossier Opened" : "Open Dossier"}</button>
        </div>
        ${p.openedDossier ? `
          <div class="dossier-note">
            <div style="margin-bottom:0.4rem;"><strong>Background:</strong> ${esc(ch.background)}</div>
            <div style="margin-bottom:0.4rem;"><strong>Initial Statement:</strong> ${esc(ch.initialStatement)}</div>
            <div class="eyebrow" style="color:var(--text-muted);">${esc(ch.note)}</div>
          </div>
        ` : ""}
      `;
    } else if (mod.interactionType === "interview-practice") {
      const dl = mod.practiceDialogue;
      taskHtml = `
        <blockquote class="dialogue-block">
          <div class="dialogue-block__speaker">${esc(dl.speaker)}</div>
          <p class="dialogue-block__quote">${esc(p.presentedEvidence ? dl.evidenceReply : p.askedGeneral ? dl.generalReply : dl.initial)}</p>
        </blockquote>
        <div style="display:flex; gap:0.65rem; flex-wrap:wrap;">
          <button class="btn btn--sm ${p.askedGeneral ? "btn--ghost" : ""}" id="btn-tut-q-general">Ask about the evening shift</button>
          <button class="btn btn--sm btn--primary" id="btn-tut-q-ev">${esc(dl.evidenceLabel)}</button>
        </div>
      `;
    } else if (mod.interactionType === "journal-practice") {
      taskHtml = `
        <div style="display:flex; gap:0.65rem; flex-wrap:wrap;">
          <input class="noir-input" id="tut-journal-input" type="text" placeholder="Type a short practice observation (e.g., Check if watchman saw anyone else)..." style="flex:1; min-width:220px;" />
          <button class="btn btn--sm btn--primary" id="btn-tut-journal">Log Note</button>
        </div>
        ${p.journalNotes.length ? `<div class="dossier-note">${p.journalNotes.map((n) => `<div>• ${esc(n)}</div>`).join("")}</div>` : ""}
      `;
    } else if (mod.interactionType === "board-practice") {
      taskHtml = `
        <div style="display:flex; gap:1rem; flex-wrap:wrap; align-items:center;">
          <div class="board-node board-node--fact" style="position:static; cursor:default;">
            <div class="board-node__type">PRC-01 // OBJECT</div>
            <div class="board-node__title">Counter Receipt (6:40 PM)</div>
          </div>
          <span class="eyebrow">${p.boardConnected ? `── [${esc(p.boardLinkType)}] ──` : "· · ·"}</span>
          <div class="board-node board-node--character" style="position:static; cursor:default;">
            <div class="board-node__type">PRACTICE SUBJECT</div>
            <div class="board-node__title">Arthur Bell</div>
          </div>
        </div>
        <div style="display:flex; gap:0.6rem; flex-wrap:wrap; align-items:center;">
          <select id="tut-link-type" class="noir-select" style="width:auto; padding:0.45rem 0.7rem; font-size:0.75rem;">
            <option value="ESTABLISHED" ${p.boardLinkType === "ESTABLISHED" ? "selected" : ""}>Established Fact</option>
            <option value="ASSUMPTION" ${p.boardLinkType === "ASSUMPTION" ? "selected" : ""}>Assumption</option>
            <option value="THEORY" ${p.boardLinkType === "THEORY" ? "selected" : ""}>Theory</option>
          </select>
          <button class="btn btn--sm btn--primary" id="btn-tut-connect">${p.boardConnected ? "Remove Connection" : "Connect Practice Items"}</button>
        </div>
      `;
    } else if (mod.interactionType === "reasoning-practice") {
      taskHtml = `
        <textarea class="noir-textarea" id="tut-reasoning-text" placeholder="Example: I would verify whether the register clock was accurate before assuming the watchman lied about the hour.">${esc(p.reasoningText)}</textarea>
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:0.6rem;">
          <span class="eyebrow">${p.reasoningSubmitted ? "PRACTICE RATIONALE LOGGED" : "MINIMUM 40 CHARACTERS"}</span>
          <button class="btn btn--sm btn--primary" id="btn-tut-reasoning">${p.reasoningSubmitted ? "Update Note" : "Record Practice Reasoning"}</button>
        </div>
      `;
    }

    const activeEntry = this.state.getCatalogEntry(this.state.ui.activeCaseId);
    const targetCaseLabel = activeEntry ? `Case ${activeEntry.code}` : "Case File";
    const targetCurtain = activeEntry ? `CASE ${activeEntry.code} — ${String(activeEntry.title).toUpperCase()}` : "OPENING CASE FILE";

    const isLast = idx === modules.length - 1;

    container.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:flex-end; flex-wrap:wrap; gap:1rem;">
        <div>
          <span class="eyebrow eyebrow--crimson">${esc(data.practiceCaseName)}</span>
          <h1 class="section-title" style="margin-top:0.35rem;">${esc(data.title)}</h1>
          <p class="prose-muted" style="margin:0.45rem 0 0; font-size:0.94rem;">${esc(data.subtitle)}</p>
        </div>
        <button class="btn btn--ghost btn--sm" id="btn-tut-skip">Skip Briefing</button>
      </div>

      <div class="tutorial-steps-bar" role="tablist" aria-label="Briefing Modules">
        ${modules.map((m, i) => `
          <button class="tutorial-step-pill ${i === idx ? "is-active" : ""} ${this.tutorial.isModuleComplete(m) ? "is-complete" : ""}" data-tut-goto="${i}">
            ${esc(m.index)}
          </button>
        `).join("")}
      </div>

      <article class="tutorial-card">
        <div>
          <span class="eyebrow">MODULE ${esc(mod.index)} OF ${String(modules.length).padStart(2, "0")}</span>
          <h2 class="section-title" style="font-size:1.85rem; margin-top:0.25rem;">${esc(mod.title)}</h2>
          <p class="prose-muted" style="margin:0.65rem 0 0;">${esc(mod.summary)}</p>
        </div>

        <div class="tutorial-task-box">
          <div class="eyebrow eyebrow--crimson">${isComplete ? "STEP COMPLETED" : "PRACTICE STEP"}</div>
          <p style="margin:0; font-size:0.88rem; color:var(--text-ivory-soft);">${esc(mod.taskPrompt)}</p>
          ${taskHtml}
        </div>

        <div class="tutorial-nav-footer">
          <button class="btn btn--sm btn--ghost" id="btn-tut-prev" ${idx === 0 ? "disabled" : ""}>Previous</button>
          <span class="eyebrow">${isComplete ? "READY TO CONTINUE" : "COMPLETE PRACTICE TO ADVANCE"}</span>
          ${isLast
            ? `<button class="btn btn--primary" id="btn-tut-finish" ${isComplete ? "" : "disabled"}>Complete Briefing &amp; Enter ${esc(targetCaseLabel)}</button>`
            : `<button class="btn btn--primary btn--sm" id="btn-tut-next" ${isComplete ? "" : "disabled"}>Next Module</button>`
          }
        </div>
      </article>
    `;

    // Event wiring
    container.querySelectorAll("[data-tut-goto]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this.audio.playClick();
        this.tutorial.currentIndex = Number(btn.dataset.tutGoto);
        this.renderTutorial();
      });
    });

    container.querySelectorAll("[data-tut-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this.audio.playClick();
        p.visitedTabs.add(btn.dataset.tutTab);
        this.renderTutorial();
      });
    });

    document.getElementById("btn-tut-inspect-ev")?.addEventListener("click", () => {
      this.audio.playDocumentOpen();
      p.inspectedEvidence = true;
      this.renderTutorial();
    });

    container.querySelectorAll("[data-tut-hotspot]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this.audio.playDocumentOpen();
        p.inspectedHotspots.add(btn.dataset.tutHotspot);
        this.renderTutorial();
      });
    });

    document.getElementById("btn-tut-dossier")?.addEventListener("click", () => {
      this.audio.playDocumentOpen();
      p.openedDossier = true;
      this.renderTutorial();
    });

    document.getElementById("btn-tut-q-general")?.addEventListener("click", () => {
      this.audio.playClick();
      p.askedGeneral = true;
      this.renderTutorial();
    });

    document.getElementById("btn-tut-q-ev")?.addEventListener("click", () => {
      this.audio.playDocumentOpen();
      p.presentedEvidence = true;
      this.renderTutorial();
    });

    document.getElementById("btn-tut-journal")?.addEventListener("click", () => {
      const inp = document.getElementById("tut-journal-input");
      if (!inp?.value.trim()) return;
      this.audio.playClick();
      p.journalNotes.push(inp.value.trim());
      this.renderTutorial();
    });

    document.getElementById("tut-link-type")?.addEventListener("change", (ev) => {
      p.boardLinkType = ev.target.value;
    });

    document.getElementById("btn-tut-connect")?.addEventListener("click", () => {
      this.audio.playClick();
      p.boardConnected = !p.boardConnected;
      this.renderTutorial();
    });

    document.getElementById("btn-tut-reasoning")?.addEventListener("click", () => {
      const txt = document.getElementById("tut-reasoning-text")?.value || "";
      p.reasoningText = txt;
      const check = validateReasoning(txt);
      if (!check.valid) {
        this.toast(check.message);
        return;
      }
      this.audio.playDocumentOpen();
      p.reasoningSubmitted = true;
      this.renderTutorial();
    });

    document.getElementById("btn-tut-prev")?.addEventListener("click", () => {
      this.tutorial.currentIndex = Math.max(0, idx - 1);
      this.renderTutorial();
    });

    document.getElementById("btn-tut-next")?.addEventListener("click", () => {
      this.tutorial.currentIndex = Math.min(modules.length - 1, idx + 1);
      this.renderTutorial();
    });

    document.getElementById("btn-tut-skip")?.addEventListener("click", () => {
      this.tutorial.finishTutorial();
      this.nav.goTo("case-intro", targetCurtain);
    });

    document.getElementById("btn-tut-finish")?.addEventListener("click", () => {
      this.tutorial.finishTutorial();
      this.nav.goTo("case-intro", targetCurtain);
    });

    refreshIcons();
  }

  /* ------------------------------------------------------------------------
     Case 001 Opening Narrative
     ------------------------------------------------------------------------ */
  renderCaseIntro() {
    const container = document.getElementById("case-intro-dynamic");
    const caseId = this.state.ui.activeCaseId;
    const entry = this.state.getCatalogEntry(caseId);
    if (!container || !entry) return;

    const saved = this.storage.getSession(caseId);
    const isHeist = caseId === "CASE-002";
    const enterLocation = isHeist ? "Helvetia ClearBank" : "Blackwood Manor";
    const enterLabel = `Enter ${enterLocation}`;

    container.innerHTML = `
      <div class="case-intro__hero">
        <div class="case-intro__bg">
          <img src="${esc(entry.briefImage)}" alt="${esc(entry.title)}" class="ambient-drift" />
        </div>
        <div class="case-intro__inner stagger-item">
          <div style="display:flex; gap:0.6rem; flex-wrap:wrap;">
            <span class="badge badge--crimson">${esc(entry.genre || entry.dateLabel)}</span>
            <span class="badge">${esc(entry.dateLabel)}</span>
            <span class="badge">${esc(entry.location)}</span>
          </div>
          <h1 class="display-title case-intro__title">Case ${esc(entry.code)} — ${esc(entry.title)}</h1>
          <p class="opening-subtitle" style="text-align:left; max-width:650px; margin-top:0.75rem;">${esc(entry.subtitle)}</p>
        </div>
      </div>

      <div class="case-intro__details">
        <div class="scene-prose stagger-item" style="max-width:62ch; margin:1rem 0 2.5rem;">
          ${(entry.openingNarrative || []).map((line) => `<p style="font-family:var(--font-serif); font-size:1.28rem; line-height:1.58; color:var(--text-ivory); margin:0 0 0.7rem;">${esc(line)}</p>`).join("")}
        </div>

        <div style="display:flex; flex-wrap:wrap; gap:0.9rem; align-items:center;" class="stagger-item">
          ${saved
            ? `
              <button class="btn btn--primary" id="btn-intro-resume">Resume Investigation</button>
              <button class="btn btn--danger" id="btn-intro-restart">Start Over</button>
            `
            : `<button class="btn btn--primary" id="btn-intro-start">${esc(enterLabel)}</button>`
          }
          <button class="btn btn--ghost" id="btn-intro-back">Return to Archive</button>
        </div>
      </div>
    `;

    document.getElementById("btn-intro-start")?.addEventListener("click", () => {
      this.state.ensureSession({ restart: true });
      this.engine.enterCurrentSceneEffects();
      this.state.ui.activeModule = "scene";
      this.state.ui.activeReport = null;
      this.nav.goTo("workspace", `ENTERING ${enterLocation.toUpperCase()}`);
    });

    document.getElementById("btn-intro-resume")?.addEventListener("click", () => {
      this.state.ensureSession({ restart: false });
      this.engine.enterCurrentSceneEffects();
      this.state.ui.activeModule = "scene";
      this.nav.goTo("workspace", `RETURNING TO ${enterLocation.toUpperCase()}`);
    });

    document.getElementById("btn-intro-restart")?.addEventListener("click", () => {
      this.clearTransientState();
      this.state.ensureSession({ restart: true });
      this.engine.enterCurrentSceneEffects();
      this.state.ui.activeModule = "scene";
      this.state.ui.activeReport = null;
      this.toast(`Case ${entry.code} restarted fresh from the beginning.`);
      this.nav.goTo("workspace", `REOPENING CASE ${entry.code}`);
    });

    document.getElementById("btn-intro-back")?.addEventListener("click", () => {
      this.audio.playClick();
      this.nav.goTo("archive");
    });

    refreshIcons();
  }

  renderWorkspace() {
    const session = this.state.session;
    const bundle = this.state.getActiveBundle();
    if (!session || !bundle) return;

    this.syncAudioButtons();

    const isHeist = bundle.caseData.caseId === "CASE-002";
    const caseHeader = document.getElementById("workspace-case-label");
    if (caseHeader) {
      caseHeader.textContent = `Case ${bundle.caseData.code} — ${bundle.caseData.title}`;
    }
    const peopleRail = document.getElementById("rail-people-label");
    if (peopleRail) {
      peopleRail.textContent = isHeist ? "Participants" : "Guests";
    }

    const reportBtn = document.getElementById("rail-btn-report");
    if (reportBtn) {
      reportBtn.classList.toggle("hidden", !Boolean(session.isCompleted));
    }

    const activeModule = this.state.ui.activeModule === "report" && !session.isCompleted
      ? "scene"
      : this.state.ui.activeModule;
    this.state.ui.activeModule = activeModule;
    document.querySelectorAll(".rail-btn").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.module === activeModule);
    });

    const countMap = {
      locations: `${session.unlockedLocationIds.length}/${bundle.locations.length}`,
      evidence: `${session.discoveredEvidenceIds.length}`,
      dossiers: `${bundle.characters.filter((c) => c.interviewable).length}`,
      journal: `${session.journalEntries.length}`,
      timeline: `${session.timelineEvents.length}`,
      hypotheses: `${session.hypotheses.length}`,
      board: `${session.boardState.nodes.length}`,
      decisions: `${session.decisionHistory.length}`
    };

    Object.entries(countMap).forEach(([mod, val]) => {
      const el = document.querySelector(`[data-count='${mod}']`);
      if (el) el.textContent = val;
    });

    const phaseLabel = document.getElementById("workspace-phase-label");
    if (phaseLabel) {
      phaseLabel.textContent = this.engine.getCurrentActLabel();
    }

    const saveStatus = document.getElementById("workspace-save-meta");
    if (saveStatus) {
      saveStatus.textContent = `SAVED ${formatTime(session.updatedAt)}`;
    }

    const mainEl = document.getElementById("workspace-main");
    if (!mainEl) return;

    mainEl.classList.remove("panel-enter");
    void mainEl.offsetWidth;
    mainEl.classList.add("panel-enter");

    switch (activeModule) {
      case "scene": this.renderSceneModule(mainEl); break;
      case "locations": this.renderLocationsModule(mainEl); break;
      case "evidence": this.renderEvidenceModule(mainEl); break;
      case "dossiers": this.renderDossiersModule(mainEl); break;
      case "journal": this.renderJournalModule(mainEl); break;
      case "timeline": this.renderTimelineModule(mainEl); break;
      case "hypotheses": this.renderHypothesesModule(mainEl); break;
      case "board": this.renderBoardModule(mainEl); break;
      case "decisions": this.renderDecisionsModule(mainEl); break;
      case "judgement": this.renderJudgementModule(mainEl); break;
      case "report": this.renderReportModule(mainEl); break;
      default: this.renderSceneModule(mainEl);
    }

    refreshIcons();
  }

  renderSceneModule(mainEl) {
    const scene = this.engine.getCurrentScene();
    const session = this.state.session;
    if (!scene) return;

    const dialogue = this.engine.resolveDialogue(scene);
    const unlockedHere = (scene.autoUnlockEvidence || [])
      .map((id) => this.evidence.getById(id))
      .filter(Boolean);
    let actionHtml = "";

    if (scene.decision && !session.isCompleted) {
      const dec = scene.decision;
      const options = this.engine.getAvailableOptions(dec);
      const selectedId = this.state.ui.selectedDecisionOptionId;
      const reasoningVal = this.state.ui.decisionReasoning || "";
      const rCheck = validateReasoning(reasoningVal);
      const showError = Boolean(this._reasoningError);

      actionHtml = `
        <div class="decision-panel">
          <span class="eyebrow eyebrow--crimson">${esc(dec.title || "NEXT STEP")}</span>
          <h3 class="decision-panel__prompt">${esc(dec.prompt)}</h3>
          <p class="prose-muted" style="font-size:0.9rem; margin:0;">${esc(dec.context)}</p>

          <div class="decision-options" role="radiogroup">
            ${options.map((opt) => `
              <button
                type="button"
                class="decision-option ${selectedId === opt.id ? "is-selected" : ""}"
                data-action="select-option"
                data-option-id="${esc(opt.id)}"
                role="radio"
                aria-checked="${selectedId === opt.id}"
              >
                <span class="decision-option__label">${esc(opt.label)}</span>
                <span class="decision-option__sub">${esc(opt.sublabel)}</span>
              </button>
            `).join("")}
          </div>

          <div class="control-group" style="padding:1.1rem 0; border-top:1px solid var(--line-subtle);">
            <label class="control-label" for="confidence-range">
              <span>How certain are you in this step?</span>
              <span id="confidence-readout" style="color:var(--text-ivory);">${esc(this.state.ui.decisionConfidence)}%</span>
            </label>
            <input id="confidence-range" class="noir-slider" type="range" min="10" max="100" step="5" value="${esc(this.state.ui.decisionConfidence)}" />
          </div>

          <div class="reasoning-group" style="padding-bottom:1.25rem; border-bottom:1px solid var(--line-subtle); margin-bottom:1.25rem;">
            <div class="reasoning-meta">
              <label class="control-label" for="decision-reasoning">
                <span>Written Reasoning <span style="color:var(--accent-crimson-bright);">*</span></span>
              </label>
              <span class="eyebrow" id="reasoning-counter" style="font-size:0.7rem; color:${rCheck.valid ? "var(--text-ivory-soft)" : "var(--text-dim)"};">
                ${rCheck.chars} / ${MIN_REASONING_CHARS}+ chars · ${rCheck.words} / ${MIN_REASONING_WORDS}+ words
              </span>
            </div>
            <p class="eyebrow" style="font-size:0.74rem; color:var(--text-muted); margin:0; letter-spacing:0.04em; text-transform:none;">
              Note why you selected this action, what evidence influenced you, what assumptions you are making, alternative explanations considered, and what remains uncertain.
            </p>
            <textarea
              id="decision-reasoning"
              class="noir-textarea ${showError && !rCheck.valid ? "is-invalid" : ""}"
              style="min-height:96px;"
              required
              placeholder="Write your reasoning before proceeding..."
            >${esc(reasoningVal)}</textarea>
            <div class="reasoning-error ${showError && !rCheck.valid ? "" : "hidden"}" id="reasoning-error" role="alert">
              ${esc(this._reasoningError || rCheck.message)}
            </div>
          </div>

          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:0.75rem;">
            <span class="eyebrow" style="color:var(--text-dim);">${selectedId ? "Action selected — complete reasoning to proceed." : "Choose an action above."}</span>
            <button id="btn-commit-decision" class="btn btn--primary" ${selectedId ? "" : "disabled"}>Record &amp; Continue</button>
          </div>
        </div>
      `;
    } else if (session.isCompleted) {
      const codeLabel = this.state.getActiveBundle()?.caseData?.code || "001";
      actionHtml = `
        <div class="unlock-strip" style="border-color:var(--line-crimson); background:rgba(152,107,118,0.15);">
          <div>
            <span class="eyebrow eyebrow--crimson">CASE CLOSED</span>
            <div style="font-family:var(--font-serif); font-size:1.28rem;">Your Final Judgement and Report Are Sealed</div>
          </div>
          <div style="display:flex; gap:0.6rem; flex-wrap:wrap;">
            <button class="btn btn--primary" id="btn-open-final-report">Open Final Report</button>
            <button class="btn" id="btn-replay-case">Replay Case ${esc(codeLabel)}</button>
          </div>
        </div>
      `;
    } else {
      const isHeist = this.state.getActiveBundle()?.caseData?.caseId === "CASE-002";
      actionHtml = `
        <div class="unlock-strip">
          <div style="display:flex; gap:0.6rem; flex-wrap:wrap;">
            <button class="btn btn--sm" data-quick-mod="locations">Explore Locations</button>
            <button class="btn btn--sm" data-quick-mod="dossiers">${isHeist ? "Interview Participants" : "Interview Guests"}</button>
          </div>
          <button id="btn-scene-continue" class="btn btn--primary">
            ${esc(scene.continueLabel || "Continue")}
          </button>
        </div>
      `;
    }

    mainEl.innerHTML = `
      <article class="scene-stage">
        <div class="scene-hero">
          <img class="scene-hero__img" src="${esc(scene.heroImage)}" alt="${esc(scene.title)}" />
          <div class="scene-hero__scrim"></div>
          <div class="scene-hero__meta">
            <span class="eyebrow eyebrow--crimson">${esc(scene.act)} · ${esc(scene.timestamp)}</span>
            <h2 class="scene-hero__title">${esc(scene.title)}</h2>
            <p class="scene-hero__subtitle">${esc(scene.subtitle)}</p>
          </div>
        </div>

        <div class="scene-content">
          <div class="dispatch-box" id="scene-dispatch-text"></div>
          <div class="scene-prose">
            ${(scene.paragraphs || []).map((p) => `<p>${esc(p)}</p>`).join("")}
          </div>
          ${dialogue ? `
            <blockquote class="dialogue-block">
              <div class="dialogue-block__speaker">${esc(dialogue.speakerName)}</div>
              <p class="dialogue-block__quote">${esc(dialogue.text)}</p>
            </blockquote>
          ` : ""}
          ${unlockedHere.length > 0 ? `
            <div style="display:flex; flex-direction:column; gap:0.65rem;">
              <div class="eyebrow" style="color:var(--accent-secondary);">
                ${unlockedHere.length === 1 ? "EXHIBIT RECOVERED" : `${unlockedHere.length} EXHIBITS AVAILABLE IN FILE`}
              </div>
              <div style="display:grid; grid-template-columns:${unlockedHere.length > 2 ? "repeat(auto-fit, minmax(270px, 1fr))" : "1fr"}; gap:0.65rem;">
                ${unlockedHere.map((ev) => {
                  const examined = session.inspectedEvidenceIds.includes(ev.id);
                  return `
                    <div class="unlock-strip">
                      <div style="min-width:0;">
                        <span class="eyebrow eyebrow--crimson">${esc(ev.code)} · ${examined ? "EXAMINED" : "UNEXAMINED"}</span>
                        <div style="font-family:var(--font-serif); font-size:1.18rem; color:var(--text-primary);">${esc(ev.title)}</div>
                      </div>
                      <button type="button" class="btn btn--sm ${examined ? "" : "btn--primary"}" data-action="inspect-evidence" data-evidence-id="${esc(ev.id)}">
                        ${examined ? "View Again" : "View Exhibit"}
                      </button>
                    </div>
                  `;
                }).join("")}
              </div>
            </div>
          ` : ""}
          ${actionHtml}
        </div>
      </article>
    `;

    this.anim.typewriterText(document.getElementById("scene-dispatch-text"), scene.classifiedDispatch || "", { speed: 12 });

    mainEl.querySelectorAll("[data-action='inspect-evidence']").forEach((btn) => {
      btn.addEventListener("click", () => this.openEvidenceModal(btn.dataset.evidenceId));
    });

    mainEl.querySelectorAll("[data-quick-mod]").forEach((btn) => {
      btn.addEventListener("click", () => this.nav.setWorkspaceModule(btn.dataset.quickMod));
    });

    if (scene.decision && !session.isCompleted) {
      mainEl.querySelectorAll("[data-action='select-option']").forEach((btn) => {
        btn.addEventListener("click", () => {
          this.audio.playClick();
          this.state.ui.selectedDecisionOptionId = btn.dataset.optionId;
          this.renderSceneModule(mainEl);
        });
      });

      const slider = document.getElementById("confidence-range");
      const readout = document.getElementById("confidence-readout");
      slider?.addEventListener("input", () => {
        this.state.ui.decisionConfidence = Number(slider.value);
        if (readout) readout.textContent = `${slider.value}%`;
      });

      const reasoningEl = document.getElementById("decision-reasoning");
      const counterEl = document.getElementById("reasoning-counter");
      const errorEl = document.getElementById("reasoning-error");

      reasoningEl?.addEventListener("input", () => {
        this.state.ui.decisionReasoning = reasoningEl.value;
        const check = validateReasoning(reasoningEl.value);
        if (counterEl) {
          counterEl.textContent = `${check.chars} / ${MIN_REASONING_CHARS}+ chars · ${check.words} / ${MIN_REASONING_WORDS}+ words`;
          counterEl.style.color = check.valid ? "var(--text-ivory-soft)" : "var(--text-dim)";
        }
        if (check.valid) {
          this._reasoningError = "";
          reasoningEl.classList.remove("is-invalid");
          errorEl?.classList.add("hidden");
        }
      });

      document.getElementById("btn-commit-decision")?.addEventListener("click", async () => {
        const selectedId = this.state.ui.selectedDecisionOptionId;
        if (!selectedId) return;
        const check = validateReasoning(this.state.ui.decisionReasoning);
        if (!check.valid) {
          this._reasoningError = check.message;
          reasoningEl?.classList.add("is-invalid");
          if (errorEl) {
            errorEl.textContent = check.message;
            errorEl.classList.remove("hidden");
          }
          reasoningEl?.focus();
          return;
        }
        const opt = scene.decision.options.find((o) => o.id === selectedId);
        this._reasoningError = "";
        await this.anim.curtainTransition(opt?.transitionLabel || "PROCEEDING", async () => {
          this.engine.commitDecision(scene.decision, selectedId, this.state.ui.decisionConfidence, this.state.ui.decisionReasoning);
        });
      });
    }

    document.getElementById("btn-scene-continue")?.addEventListener("click", async () => {
      await this.anim.curtainTransition(scene.transitionLabel || "CONTINUING", async () => {
        this.engine.advanceToNextScene();
      });
    });

    document.getElementById("btn-open-final-report")?.addEventListener("click", () => {
      this.nav.setWorkspaceModule("report");
    });

    document.getElementById("btn-replay-case")?.addEventListener("click", () => this._restartFromReport());
  }

  /* ------------------------------------------------------------------------
     Navigable Blackwood Manor Locations (6 Rooms + Interactive Hotspots)
     ------------------------------------------------------------------------ */
  renderLocationsModule(mainEl) {
    const bundle = this.state.getActiveBundle();
    const session = this.state.session;
    const locations = bundle.locations || [];
    const selectedId = this.state.ui.activeLocationId;
    const activeLoc = locations.find((l) => l.id === selectedId && session.unlockedLocationIds.includes(l.id))
      || locations.find((l) => session.unlockedLocationIds.includes(l.id))
      || locations[0];

    mainEl.innerHTML = `
      <div class="module-head">
        <div>
          <span class="eyebrow">${esc(String(bundle.caseData.locationLabel || "INVESTIGATION SITE").toUpperCase())}</span>
          <h2 class="module-head__title">Investigation Locations</h2>
        </div>
        <span class="badge">${session.unlockedLocationIds.length} OF ${locations.length} ACCESSIBLE</span>
      </div>

      <div class="locations-layout">
        <div class="location-list">
          ${locations.map((loc) => {
            const unlocked = session.unlockedLocationIds.includes(loc.id);
            const active = activeLoc?.id === loc.id;
            const foundCount = (loc.hotspots || []).filter((h) => session.examinedHotspotIds.includes(h.id)).length;
            return `
              <button class="location-tab ${active ? "is-active" : ""} ${unlocked ? "" : "location-tab--locked"}" data-loc-id="${esc(loc.id)}" ${unlocked ? "" : "disabled"}>
                <div style="display:flex; justify-content:space-between; width:100%; align-items:center;">
                  <strong style="font-family:var(--font-serif); font-size:1.12rem; font-weight:400;">${esc(loc.label)}</strong>
                  <span class="eyebrow" style="font-size:0.68rem;">${unlocked ? `${foundCount}/${(loc.hotspots || []).length}` : "LOCKED"}</span>
                </div>
                <span class="eyebrow" style="font-size:0.7rem; text-transform:none; letter-spacing:0.03em;">${unlocked ? esc(loc.subtitle) : esc(loc.unlockHint || "Not yet accessible.")}</span>
              </button>
            `;
          }).join("")}
        </div>

        <article class="location-stage">
          <div class="scene-hero" style="height:230px;">
            <img class="scene-hero__img" src="${esc(activeLoc.image)}" alt="${esc(activeLoc.label)}" />
            <div class="scene-hero__scrim"></div>
            <div class="scene-hero__meta">
              <span class="eyebrow eyebrow--crimson">CURRENT ROOM</span>
              <h3 class="scene-hero__title" style="font-size:2.1rem;">${esc(activeLoc.label)}</h3>
              <p class="scene-hero__subtitle">${esc(activeLoc.subtitle)}</p>
            </div>
          </div>
          <div class="scene-content">
            <p class="prose-muted" style="margin:0;">${esc(activeLoc.description)}</p>
            <div class="hotspot-grid">
              ${(activeLoc.hotspots || []).map((hs) => {
                const examined = session.examinedHotspotIds.includes(hs.id);
                return `
                  <div class="hotspot-card ${examined ? "is-examined" : ""}">
                    <span class="eyebrow ${examined ? "eyebrow--crimson" : ""}">${examined ? "EXAMINED" : "EXAMINATION POINT"}</span>
                    <strong style="font-family:var(--font-serif); font-size:1.22rem; font-weight:400;">${esc(hs.label)}</strong>
                    <p style="margin:0; font-size:0.84rem; color:var(--text-muted);">${esc(hs.summary)}</p>
                    ${examined ? `<p style="margin:0.35rem 0 0; font-size:0.86rem; color:var(--text-ivory-soft); border-top:1px solid var(--line-subtle); padding-top:0.55rem;">${esc(hs.detail)}</p>` : ""}
                    <div style="display:flex; gap:0.5rem; flex-wrap:wrap; margin-top:auto;">
                      <button class="btn btn--sm ${examined ? "btn--ghost" : "btn--primary"}" data-examine-hotspot="${esc(hs.id)}" data-loc-id="${esc(activeLoc.id)}">
                        ${examined ? "Re-Examine" : "Inspect Closely"}
                      </button>
                      ${examined && hs.unlocksEvidence ? `
                        <button class="btn btn--sm" data-action="inspect-evidence" data-evidence-id="${esc(hs.unlocksEvidence)}">
                          View Exhibit
                        </button>
                      ` : ""}
                    </div>
                  </div>
                `;
              }).join("")}
            </div>
            <div style="padding-top:0.5rem;">
              <button class="btn btn--sm" id="btn-pin-loc-board">Pin Room to Evidence Board</button>
            </div>
          </div>
        </article>
      </div>
    `;

    mainEl.querySelectorAll("[data-loc-id].location-tab").forEach((btn) => {
      btn.addEventListener("click", () => this.engine.enterLocation(btn.dataset.locId));
    });

    mainEl.querySelectorAll("[data-examine-hotspot]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const hs = this.engine.examineHotspot(btn.dataset.locId, btn.dataset.examineHotspot);
        if (hs?.unlocksEvidence) {
          this.openEvidenceModal(hs.unlocksEvidence);
        }
      });
    });

    mainEl.querySelectorAll("[data-action='inspect-evidence']").forEach((btn) => {
      btn.addEventListener("click", () => this.openEvidenceModal(btn.dataset.evidenceId));
    });

    document.getElementById("btn-pin-loc-board")?.addEventListener("click", () => {
      this.board.addNode({
        refId: activeLoc.id,
        nodeKind: "location",
        statusType: "fact",
        label: activeLoc.label,
        subtitle: "LOCATION"
      });
    });
  }

  /* ------------------------------------------------------------------------
     Evidence Inventory (Strictly hides undiscovered evidence)
     ------------------------------------------------------------------------ */
  renderEvidenceModule(mainEl) {
    const discovered = this.evidence.getAll().filter((e) => this.state.session.discoveredEvidenceIds.includes(e.id));
    const session = this.state.session;

    mainEl.innerHTML = `
      <div class="module-head">
        <div>
          <span class="eyebrow">PHYSICAL &amp; DOCUMENTARY RECORD</span>
          <h2 class="module-head__title">Evidence Inventory</h2>
        </div>
        <span class="badge">${discovered.length} COLLECTED</span>
      </div>

      ${discovered.length === 0
        ? `<div class="empty-state">No evidence collected yet.</div>`
        : `<div class="evidence-grid">
            ${discovered.map((item) => {
              const inspected = session.inspectedEvidenceIds.includes(item.id);
              return `
                <article class="evidence-card">
                  <div class="evidence-card__media">
                    <img class="evidence-card__img" src="${esc(item.image)}" alt="${esc(item.title)}" loading="lazy" />
                    <span class="case-card__code-overlay">${esc(item.code)}</span>
                  </div>
                  <div class="evidence-card__body">
                    <div style="display:flex; gap:0.45rem; flex-wrap:wrap;">
                      <span class="badge badge--ivory">${inspected ? "EXAMINED" : "UNEXAMINED"}</span>
                      <span class="badge">${esc(item.category)}</span>
                    </div>
                    <h3 class="evidence-card__title">${esc(item.title)}</h3>
                    <p style="font-size:0.84rem; color:var(--text-muted); margin:0;">${esc(item.summary)}</p>
                    <div class="evidence-card__actions">
                      <button class="btn btn--sm btn--primary" data-action="inspect-evidence" data-evidence-id="${esc(item.id)}">
                        ${inspected ? "Review Exhibit" : "Inspect Exhibit"}
                      </button>
                      <button class="btn btn--sm" data-action="pin-evidence-board" data-evidence-id="${esc(item.id)}">Pin to Board</button>
                    </div>
                  </div>
                </article>
              `;
            }).join("")}
          </div>`
      }
    `;

    mainEl.querySelectorAll("[data-action='inspect-evidence']").forEach((btn) => {
      btn.addEventListener("click", () => this.openEvidenceModal(btn.dataset.evidenceId));
    });

    mainEl.querySelectorAll("[data-action='pin-evidence-board']").forEach((btn) => {
      btn.addEventListener("click", () => {
        const item = this.evidence.getById(btn.dataset.evidenceId);
        if (!item) return;
        this.board.addNode({
          refId: item.id,
          nodeKind: "evidence",
          statusType: "fact",
          label: item.title,
          subtitle: `${item.code} // ${item.category}`
        });
      });
    });
  }

  /* ------------------------------------------------------------------------
     Character Dossiers & Interactive Interview Room (5 Guests + Victim)
     ------------------------------------------------------------------------ */
  renderDossiersModule(mainEl) {
    const bundle = this.state.getActiveBundle();
    const session = this.state.session;
    const chars = bundle.characters;
    const activeId = this.state.ui.activeGuestId;
    const active = chars.find((c) => c.id === activeId) || chars[1] || chars[0];

    this.engine.recordDossierView(active.id);

    const askedIds = session.conversationStates[active.id] || [];
    const availableQuestions = active.interviewable ? this.engine.getCharacterQuestions(active.id) : [];
    const disclosures = session.disclosedCharacterNotes[active.id] || [];
    const baseNotes = [...(active.baseNotes || [])];
    for (const un of active.unlockableNotes || []) {
      const ok = (un.requiredEvidence || []).every((id) => session.discoveredEvidenceIds.includes(id));
      if (ok) baseNotes.push(un);
    }

    const activeReply = this._lastInterviewReply?.characterId === active.id ? this._lastInterviewReply : null;
    const isHeist = bundle.caseData.caseId === "CASE-002";
    const siteName = bundle.caseData.locationLabel || "Blackwood Manor";
    const rosterTitle = isHeist ? "Operation Participants" : "People of Blackwood Manor";
    const rosterClass = chars.length === 5 ? "guest-roster-grid guest-roster-grid--5" : "guest-roster-grid";

    mainEl.innerHTML = `
      <div class="module-head">
        <div>
          <span class="eyebrow">DOSSIERS &amp; INTERVIEWS</span>
          <h2 class="module-head__title">${esc(rosterTitle)}</h2>
        </div>
        <span class="badge">${session.behaviorMetrics.guestsInterviewed.length} / 5 INTERVIEWED</span>
      </div>

      <div class="${rosterClass}" role="tablist" aria-label="${esc(siteName)}">
        ${chars.map((ch) => {
          const interviewed = session.behaviorMetrics.guestsInterviewed.includes(ch.id);
          const count = (session.conversationStates[ch.id] || []).length;
          return `
            <button type="button" class="guest-card ${ch.id === active.id ? "is-active" : ""}" data-guest-id="${esc(ch.id)}" role="tab" aria-selected="${ch.id === active.id}">
              <div class="guest-card__frame">
                <img class="guest-card__img" src="${esc(ch.portrait)}" alt="${esc(ch.name)}" loading="lazy" />
              </div>
              <div class="guest-card__meta">
                <div class="guest-card__name">${esc(ch.name)}</div>
                <div class="guest-card__tag">${ch.interviewable ? (interviewed ? `SPOKE (${count})` : "NOT QUESTIONED") : esc(ch.classification)}</div>
              </div>
            </button>
          `;
        }).join("")}
      </div>

      <section class="interview-panel">
        <div class="interview-header">
          <div class="interview-portrait-frame">
            <img src="${esc(active.portrait)}" alt="${esc(active.name)}" />
          </div>
          <div style="display:flex; flex-direction:column; gap:0.55rem;">
            <div style="display:flex; gap:0.45rem; flex-wrap:wrap;">
              <span class="badge badge--ivory">${esc(active.status)}</span>
              <span class="badge">${esc(active.classification)}</span>
            </div>
            <h3 style="font-family:var(--font-serif); font-size:2rem; margin:0; font-weight:500; color:var(--text-primary);">${esc(active.name)}</h3>
            <div class="eyebrow" style="color:var(--accent-secondary);">${esc(active.role)}</div>
            <p style="margin:0.15rem 0 0; font-size:0.95rem; color:var(--text-secondary); line-height:1.68;">${esc(active.background || active.summary)}</p>
          </div>
        </div>

        <div>
          <div class="eyebrow" style="margin-bottom:0.45rem;">INITIAL STATEMENT</div>
          <blockquote class="dialogue-block" style="margin:0;">
            <p class="dialogue-block__quote" style="font-size:1.18rem;">${esc(active.initialStatement || active.summary)}</p>
          </blockquote>
        </div>

        ${activeReply ? `
          <div>
            <div class="eyebrow eyebrow--crimson" style="margin-bottom:0.45rem;">LATEST RESPONSE — ${esc(activeReply.questionLabel)}</div>
            <blockquote class="dialogue-block" style="margin:0; border-left:3px solid var(--accent-primary);">
              <div class="dialogue-block__speaker">${esc(active.name)}</div>
              <p class="dialogue-block__quote">${esc(activeReply.reply)}</p>
            </blockquote>
          </div>
        ` : ""}

        ${active.interviewable ? `
          <div>
            <div class="eyebrow" style="margin-bottom:0.65rem;">INTERVIEW OPTIONS</div>
            <div class="question-btn-list">
              ${availableQuestions.map((q) => {
                const asked = askedIds.includes(q.id);
                const cls = q.isAccusation ? "question-btn--accuse" : q.requiresEvidence ? "question-btn--evidence" : "";
                return `
                  <button class="question-btn ${cls}" data-ask-char="${esc(active.id)}" data-ask-q="${esc(q.id)}">
                    <span style="font-size:0.92rem; color:var(--text-primary);">${esc(q.label)}</span>
                    <span class="badge ${q.isAccusation ? "badge--crimson" : asked ? "badge--ivory" : ""}">
                      ${asked ? "ASKED" : q.isAccusation ? "CONFRONT" : q.requiresEvidence ? "PRESENT EVIDENCE" : "ASK"}
                    </span>
                  </button>
                `;
              }).join("")}
            </div>
          </div>
        ` : ""}

        <div>
          <div class="eyebrow" style="margin-bottom:0.45rem;">RECORDED DOSSIER NOTES</div>
          <div style="display:flex; flex-direction:column; gap:0.55rem;">
            ${baseNotes.map((n) => `<div class="dossier-note"><div class="eyebrow" style="font-size:0.68rem;">${esc(n.tag)}</div><div style="font-size:0.9rem;">${esc(n.text)}</div></div>`).join("")}
            ${disclosures.map((n) => `<div class="dossier-note dossier-note--branch"><div class="eyebrow" style="font-size:0.68rem;">${esc(n.tag)}</div><div style="font-size:0.9rem;">${esc(n.text)}</div></div>`).join("")}
          </div>
        </div>

        <div style="display:flex; gap:0.6rem; flex-wrap:wrap;">
          <button class="btn btn--sm" id="btn-pin-active-guest">Pin to Evidence Board</button>
        </div>
      </section>
    `;

    mainEl.querySelectorAll("[data-guest-id]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this.audio.playClick();
        this.state.ui.activeGuestId = btn.dataset.guestId;
        this.renderDossiersModule(mainEl);
      });
    });

    mainEl.querySelectorAll("[data-ask-q]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const q = this.engine.askQuestion(btn.dataset.askChar, btn.dataset.askQ);
        if (q) {
          this._lastInterviewReply = {
            characterId: btn.dataset.askChar,
            questionLabel: q.label,
            reply: q.reply
          };
          this.renderDossiersModule(mainEl);
        }
      });
    });

    document.getElementById("btn-pin-active-guest")?.addEventListener("click", () => {
      this.board.addNode({
        refId: active.id,
        nodeKind: "character",
        statusType: "fact",
        label: active.name,
        subtitle: active.role
      });
    });
  }

  renderJournalModule(mainEl) {
    const entries = this.state.session.journalEntries;
    mainEl.innerHTML = `
      <div class="module-head">
        <div>
          <span class="eyebrow">CHRONOLOGICAL FIELD NOTES</span>
          <h2 class="module-head__title">Case Journal</h2>
        </div>
        <span class="badge">${entries.length} ENTRIES</span>
      </div>

      <form class="journal-form" id="journal-note-form">
        <input class="noir-input" id="journal-note-input" type="text" placeholder="Record an observation, contradiction, or question..." required />
        <button class="btn btn--primary btn--sm" type="submit">Log Note</button>
      </form>

      <div class="journal-list">
        ${entries.length === 0
          ? `<div class="empty-state">No journal notes recorded yet.</div>`
          : entries.map((entry) => `
              <article class="journal-entry ${entry.category === "CONFRONTATION" || entry.category === "DISCOVERY" ? "journal-entry--conflict" : ""}">
                <div class="journal-entry__head">
                  <span class="badge ${entry.isUserNote ? "badge--ivory" : ""}">${esc(entry.category)}</span>
                  <span class="eyebrow">${esc(formatTime(entry.timestamp))}</span>
                </div>
                <h3 class="journal-entry__title">${esc(entry.title)}</h3>
                <p style="font-size:0.88rem; color:var(--text-ivory-soft); margin:0.45rem 0 0;">${esc(entry.text)}</p>
              </article>
            `).join("")}
      </div>
    `;

    document.getElementById("journal-note-form")?.addEventListener("submit", (ev) => {
      ev.preventDefault();
      const input = document.getElementById("journal-note-input");
      if (!input?.value.trim()) return;
      this.audio.playClick();
      this.engine.addJournalEntry({ title: "Investigator Note", category: "NOTE", text: input.value.trim(), isUserNote: true });
    });
  }

  renderTimelineModule(mainEl) {
    const events = this.state.session.timelineEvents;
    const bundle = this.state.getActiveBundle();
    const dateLabel = bundle?.caseData?.dateLabel || "23 October";
    mainEl.innerHTML = `
      <div class="module-head">
        <div>
          <span class="eyebrow">${esc(String(dateLabel).toUpperCase())} — SEQUENCE OF EVENTS</span>
          <h2 class="module-head__title">Timeline</h2>
        </div>
        <span class="badge">${events.length} ENTRIES</span>
      </div>

      <div class="timeline-track">
        ${events.map((evt) => `
          <article class="timeline-item ${evt.status === "conflict" ? "timeline-item--conflict" : ""}">
            <span class="timeline-item__dot ${evt.status === "conflict" ? "pulse-dot" : ""}"></span>
            <div style="display:flex; justify-content:space-between; gap:0.75rem; flex-wrap:wrap; align-items:center;">
              <span class="eyebrow ${evt.status === "conflict" ? "eyebrow--crimson" : ""}">${esc(evt.timeLabel)}</span>
              <span class="badge ${evt.status === "conflict" ? "badge--crimson" : ""}">${esc(evt.status === "conflict" ? "DISCREPANCY" : evt.status.toUpperCase())}</span>
            </div>
            <h3 style="font-family:var(--font-serif); font-size:1.3rem; margin:0.4rem 0 0;">${esc(evt.title)}</h3>
            <p style="font-size:0.86rem; color:var(--text-ivory-soft); margin:0.4rem 0 0;">${esc(evt.description)}</p>
          </article>
        `).join("")}
      </div>
    `;
  }

  renderHypothesesModule(mainEl) {
    const hypotheses = this.state.session.hypotheses;
    mainEl.innerHTML = `
      <div class="module-head">
        <div>
          <span class="eyebrow">WORKING NOTES</span>
          <h2 class="module-head__title">Working Theories</h2>
        </div>
        <span class="badge">${hypotheses.length} RECORDED</span>
      </div>

      <form class="hypothesis-composer" id="hyp-form">
        <div class="eyebrow eyebrow--crimson">LOG A THEORY</div>
        <input class="noir-input" id="hyp-title" type="text" placeholder="State a possible explanation..." required />
        <textarea class="noir-textarea" id="hyp-rationale" placeholder="What supports it? What assumptions does it rely on? What would overturn it?"></textarea>
        <div style="display:flex; gap:1rem; align-items:center; flex-wrap:wrap;">
          <div style="flex:1; min-width:200px;">
            <label class="control-label" for="hyp-confidence"><span>Current Confidence</span><span id="hyp-conf-out">50%</span></label>
            <input id="hyp-confidence" class="noir-slider" type="range" min="5" max="95" step="5" value="50" />
          </div>
          <button class="btn btn--primary btn--sm" type="submit">Add Theory</button>
        </div>
      </form>

      ${hypotheses.length === 0
        ? `<div class="empty-state">No working theories logged yet.</div>`
        : hypotheses.map((h) => `
          <article class="hypothesis-card">
            <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:0.5rem;">
              <span class="badge badge--ivory">${esc(h.status)}</span>
              <span class="eyebrow">CONFIDENCE: ${esc(h.confidence)}%${h.revisions.length ? ` · REVISED ${h.revisions.length}×` : ""}</span>
            </div>
            <h3 style="font-family:var(--font-serif); font-size:1.38rem; margin:0;">${esc(h.title)}</h3>
            <p style="font-size:0.86rem; color:var(--text-ivory-soft); margin:0;">${esc(h.rationale || "No notes entered.")}</p>
            <div class="meter-bar"><div class="meter-bar__fill" style="width:${esc(h.confidence)}%"></div></div>
            <div style="display:flex; gap:0.6rem; flex-wrap:wrap; padding-top:0.4rem;">
              <button class="btn btn--sm" data-action="revise-hyp" data-hyp-id="${esc(h.id)}" data-delta="-15">Lower (-15%)</button>
              <button class="btn btn--sm" data-action="revise-hyp" data-hyp-id="${esc(h.id)}" data-delta="15">Raise (+15%)</button>
              <button class="btn btn--sm btn--ghost" data-action="archive-hyp" data-hyp-id="${esc(h.id)}">${h.status === "ARCHIVED" ? "Reopen" : "Set Aside"}</button>
              <button class="btn btn--sm" data-action="pin-hyp-board" data-hyp-id="${esc(h.id)}">Pin to Board</button>
            </div>
          </article>
        `).join("")}
    `;

    const range = document.getElementById("hyp-confidence");
    const out = document.getElementById("hyp-conf-out");
    range?.addEventListener("input", () => { if (out) out.textContent = `${range.value}%`; });

    document.getElementById("hyp-form")?.addEventListener("submit", (ev) => {
      ev.preventDefault();
      this.audio.playClick();
      this.engine.addHypothesis({
        title: document.getElementById("hyp-title")?.value || "",
        rationale: document.getElementById("hyp-rationale")?.value || "",
        confidence: Number(document.getElementById("hyp-confidence")?.value || 50)
      });
    });

    mainEl.querySelectorAll("[data-action='revise-hyp']").forEach((btn) => {
      btn.addEventListener("click", () => {
        const h = hypotheses.find((x) => x.id === btn.dataset.hypId);
        if (!h) return;
        this.engine.reviseHypothesis(h.id, { confidence: Math.max(5, Math.min(95, h.confidence + Number(btn.dataset.delta))), note: "Adjusted confidence." });
      });
    });

    mainEl.querySelectorAll("[data-action='archive-hyp']").forEach((btn) => {
      btn.addEventListener("click", () => {
        const h = hypotheses.find((x) => x.id === btn.dataset.hypId);
        if (!h) return;
        this.engine.reviseHypothesis(h.id, { confidence: h.confidence, status: h.status === "ARCHIVED" ? "ACTIVE" : "ARCHIVED", note: "Updated status." });
      });
    });

    mainEl.querySelectorAll("[data-action='pin-hyp-board']").forEach((btn) => {
      btn.addEventListener("click", () => {
        const h = hypotheses.find((x) => x.id === btn.dataset.hypId);
        if (!h) return;
        this.board.addNode({
          refId: h.id,
          nodeKind: "hypothesis",
          statusType: "hypothesis",
          label: h.title.slice(0, 42) + (h.title.length > 42 ? "…" : ""),
          subtitle: `THEORY · ${h.confidence}%`
        });
      });
    });
  }

  renderBoardModule(mainEl) {
    const graph = this.board.getGraph();
    const linkingId = this.state.ui.linkingSourceNodeId;
    const getNodeName = (id) => graph.nodes.find((n) => n.id === id)?.label || id;

    mainEl.innerHTML = `
      <div class="module-head">
        <div>
          <span class="eyebrow">SPATIAL CASE MAPPING</span>
          <h2 class="module-head__title">Evidence Board</h2>
        </div>
        <span class="badge">${graph.nodes.length} ITEMS · ${graph.edges.length} LINKS</span>
      </div>

      <div class="board-toolbar">
        <div class="board-toolbar__group">
          <label class="eyebrow" for="board-link-type">Link As:</label>
          <select id="board-link-type" class="noir-select" style="width:auto; padding:0.4rem 0.6rem; font-size:0.7rem;">
            <option value="ESTABLISHED">Established Fact</option>
            <option value="ASSUMPTION">Assumption</option>
            <option value="HYPOTHESIS" selected>Theory</option>
            <option value="CONTRADICTION">Contradiction</option>
          </select>
          ${linkingId ? `<span class="badge badge--crimson">SELECT SECOND ITEM TO CONNECT</span>` : ""}
        </div>
        <div class="board-toolbar__group">
          <button class="btn btn--sm" id="btn-board-add-note">+ Add Note</button>
          <button class="btn btn--sm btn--ghost" id="btn-board-layout">Arrange</button>
        </div>
      </div>

      <div class="board-stage" id="board-stage">
        <svg class="board-svg" aria-hidden="true"></svg>
        ${graph.nodes.map((n) => `
          <div class="board-node board-node--${esc(n.statusType)} board-node--${esc(n.nodeKind)} ${linkingId === n.id ? "is-linking-source" : ""}" data-node-id="${esc(n.id)}" style="left:${esc(n.x)}px; top:${esc(n.y)}px;">
            <div class="board-node__type">${esc(n.subtitle)}</div>
            <div class="board-node__title">${esc(n.label)}</div>
            <div class="board-node__actions">
              <button class="eyebrow" data-action="link-node" data-node-id="${esc(n.id)}" style="font-size:0.68rem; color:${linkingId === n.id ? "var(--accent-crimson-bright)" : "var(--text-ivory-soft)"};">${linkingId === n.id ? "CANCEL" : linkingId ? "CONNECT HERE" : "LINK"}</button>
              <button class="eyebrow" data-action="remove-node" data-node-id="${esc(n.id)}" style="font-size:0.68rem;">REMOVE</button>
            </div>
          </div>
        `).join("")}
      </div>

      <div class="board-edge-list">
        ${graph.edges.map((e) => `
          <button class="badge ${e.type === "CONTRADICTION" ? "badge--crimson" : ""}" data-action="remove-edge" data-edge-id="${esc(e.id)}">
            ${esc(getNodeName(e.from))} ── [${esc(e.type === "HYPOTHESIS" ? "THEORY" : e.type)}] ── ${esc(getNodeName(e.to))} ×
          </button>
        `).join("")}
      </div>
    `;

    const stageEl = document.getElementById("board-stage");
    const linkSelect = document.getElementById("board-link-type");
    this.board.bindInteractions(stageEl, () => linkSelect?.value || "HYPOTHESIS");

    document.getElementById("btn-board-layout")?.addEventListener("click", () => this.board.autoLayout());
    document.getElementById("btn-board-add-note")?.addEventListener("click", () => {
      const label = window.prompt("Enter a note or assumption for the board:");
      if (!label?.trim()) return;
      this.board.addNode({ nodeKind: "assumption", statusType: "assumption", label: label.trim(), subtitle: "ASSUMPTION" });
    });

    mainEl.querySelectorAll("[data-action='remove-edge']").forEach((btn) => {
      btn.addEventListener("click", () => this.board.removeEdge(btn.dataset.edgeId));
    });
  }

  renderDecisionsModule(mainEl) {
    const history = this.state.session.decisionHistory;
    mainEl.innerHTML = `
      <div class="module-head">
        <div>
          <span class="eyebrow">CHRONOLOGICAL RECORD</span>
          <h2 class="module-head__title">Case Record</h2>
        </div>
        <span class="badge">${history.length} ENTRIES</span>
      </div>

      <div class="decision-log-list">
        ${history.length === 0
          ? `<div class="empty-state">No entries have been recorded yet.</div>`
          : history.map((rec, idx) => `
              <article class="decision-log-card">
                <div class="journal-entry__head">
                  <div style="display:flex; gap:0.5rem; flex-wrap:wrap; align-items:center;">
                    <span class="badge badge--ivory">ENTRY ${String(idx + 1).padStart(2, "0")}</span>
                    <span class="badge">CERTAINTY ${esc(rec.confidence)}%</span>
                  </div>
                  <span class="eyebrow">${esc(formatTime(rec.timestamp))}</span>
                </div>
                <h3 class="journal-entry__title">${esc(rec.optionLabel)}</h3>
                <blockquote class="reasoning-quote" style="font-size:0.98rem;">"${esc(rec.reasoning)}"</blockquote>
                <div class="eyebrow" style="color:var(--text-dim);">EXHIBITS IN FILE: ${esc(rec.availableEvidenceIds.join(", ") || "NONE")}</div>
              </article>
            `).join("")}
      </div>
    `;
  }

  /* ------------------------------------------------------------------------
     Case-Specific Final Judgement (Case 001: 9-field / Case 002: 11-field)
     ------------------------------------------------------------------------ */
  renderJudgementModule(mainEl) {
    const session = this.state.session;
    const bundle = this.state.getActiveBundle();

    if (session.isCompleted) {
      mainEl.innerHTML = `
        <div class="empty-state">
          Your Final Judgement has already been filed.
          <div style="margin-top:1rem;">
            <button class="btn btn--primary btn--sm" id="btn-j-open-report">Open Final Report</button>
          </div>
        </div>
      `;
      document.getElementById("btn-j-open-report")?.addEventListener("click", () => this.nav.setWorkspaceModule("report"));
      return;
    }

    const isHeist = bundle.caseData.judgementType === "heist" || bundle.caseData.caseId === "CASE-002";
    const guests = bundle.characters.filter((c) => c.interviewable);
    const evList = this.evidence.getAll().filter((e) => session.discoveredEvidenceIds.includes(e.id));

    if (isHeist) {
      mainEl.innerHTML = `
        <div class="module-head">
          <div>
            <span class="eyebrow eyebrow--crimson">ACT V — SEALING THE RECORD</span>
            <h2 class="module-head__title">Final Judgement</h2>
          </div>
          <span class="badge">${session.discoveredEvidenceIds.length} RECORDS · ${session.behaviorMetrics.guestsInterviewed.length}/5 INTERVIEWED</span>
        </div>

        <form class="judgement-form" id="final-judgement-form">
          <p class="prose-muted" style="margin:0;">
            Submit your complete reconstruction of the Helvetia ClearBank operation. Once submitted, the file seals and your debrief is generated.
          </p>

          <div class="judgement-grid">
            <div class="control-group">
              <label class="control-label" for="j-suspect">1. Who Controlled or Manipulated the Operation? *</label>
              <select id="j-suspect" class="noir-select" required>
                <option value="">Select conclusion...</option>
                ${guests.map((g) => `<option value="${esc(g.id)}">${esc(g.name)} (${esc(g.role)})</option>`).join("")}
                <option value="UNRESOLVED">Insufficient evidence to attribute manipulation</option>
              </select>
            </div>
            <div class="control-group">
              <label class="control-label" for="j-confidence">10. Confidence Level <span id="j-conf-out" style="color:var(--text-ivory);">55%</span></label>
              <input id="j-confidence" class="noir-slider" type="range" min="10" max="100" step="5" value="55" style="margin-top:1.1rem;" />
            </div>
          </div>

          <div class="control-group">
            <label class="control-label" for="j-motive">2. What Was Their Actual Objective? *</label>
            <input id="j-motive" class="noir-input" type="text" placeholder="Describe the real goal behind steering the operation..." required />
          </div>

          <div class="judgement-grid">
            <div class="control-group">
              <label class="control-label" for="j-beliefs">3. What Did Each Participant Believe the Plan Was? *</label>
              <textarea id="j-beliefs" class="noir-textarea" placeholder="Summarize how Victor, Priya, Daniel, Claire, and Tomas each understood the evening..." required></textarea>
            </div>
            <div class="control-group">
              <label class="control-label" for="j-withheld">4. Which Information Was Deliberately Withheld? *</label>
              <textarea id="j-withheld" class="noir-textarea" placeholder="Identify messages, offsets, or verification checks kept apart..." required></textarea>
            </div>
          </div>

          <div class="judgement-grid">
            <div class="control-group">
              <label class="control-label" for="j-mistakes">5. Genuine Mistakes vs. Strategic Decisions *</label>
              <textarea id="j-mistakes" class="noir-textarea" placeholder="Separate panicked errors from deliberate moves..." required></textarea>
            </div>
            <div class="control-group">
              <label class="control-label" for="j-trust">8. How Did Trust Influence the Operation? *</label>
              <textarea id="j-trust" class="noir-textarea" placeholder="Explain how compartmentalization or reliance on one person shaped outcomes..." required></textarea>
            </div>
          </div>

          <div class="judgement-grid">
            <div class="control-group">
              <label class="control-label" for="j-support">6. Strongest Supporting Evidence *</label>
              <input id="j-support" class="noir-input" type="text" placeholder="e.g., ${evList.slice(0, 3).map((e) => e.code).join(", ")}" required />
            </div>
            <div class="control-group">
              <label class="control-label" for="j-contradict">7. Evidence That Contradicts Your Theory *</label>
              <input id="j-contradict" class="noir-input" type="text" placeholder="List conflicting logs, missing channels, or weak links..." required />
            </div>
          </div>

          <div class="control-group">
            <label class="control-label" for="j-alt">9. What Alternative Explanation Remains Possible? *</label>
            <input id="j-alt" class="noir-input" type="text" placeholder="State the strongest competing interpretation of what happened..." required />
          </div>

          <div class="control-group">
            <label class="control-label" for="j-reasoning">11. Complete Written Final Reasoning * (min. 60 characters / 10 words)</label>
            <textarea id="j-reasoning" class="noir-textarea" style="min-height:120px;" placeholder="Explain why your reconstruction fits the recovered records better than competing theories, what assumptions remain, and what uncertainty still stands." required></textarea>
            <div class="reasoning-error ${this._judgementError ? "" : "hidden"}" id="j-error">${esc(this._judgementError)}</div>
          </div>

          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:0.75rem; padding-top:0.5rem; border-top:1px solid var(--line-subtle);">
            <span class="eyebrow" style="color:var(--text-dim);">Your written reasoning will be preserved verbatim inside the completed record.</span>
            <button type="submit" class="btn btn--primary">Submit Final Judgement</button>
          </div>
        </form>
      `;

      const cSlider = document.getElementById("j-confidence");
      const cOut = document.getElementById("j-conf-out");
      cSlider?.addEventListener("input", () => { if (cOut) cOut.textContent = `${cSlider.value}%`; });

      document.getElementById("final-judgement-form")?.addEventListener("submit", async (ev) => {
        ev.preventDefault();
        const suspectSelect = document.getElementById("j-suspect");
        const suspectId = suspectSelect?.value || "";
        const suspectLabel = suspectSelect?.options[suspectSelect.selectedIndex]?.text || suspectId;
        const finalReasoning = document.getElementById("j-reasoning")?.value || "";
        const rCheck = validateReasoning(finalReasoning, 60, 10);
        if (!rCheck.valid) {
          this._judgementError = rCheck.message;
          const errEl = document.getElementById("j-error");
          if (errEl) { errEl.textContent = rCheck.message; errEl.classList.remove("hidden"); }
          document.getElementById("j-reasoning")?.focus();
          return;
        }
        this._judgementError = "";

        const payload = {
          suspectedMurdererId: suspectId,
          suspectedMurdererLabel: suspectLabel,
          primaryMotive: document.getElementById("j-motive")?.value.trim(),
          deathReconstruction: document.getElementById("j-beliefs")?.value.trim(),
          paintingExplanation: document.getElementById("j-withheld")?.value.trim(),
          misleadingAccounts: document.getElementById("j-mistakes")?.value.trim(),
          trustAnalysis: document.getElementById("j-trust")?.value.trim(),
          alternativeExplanation: document.getElementById("j-alt")?.value.trim(),
          strongestEvidence: document.getElementById("j-support")?.value.trim(),
          contradictoryEvidence: document.getElementById("j-contradict")?.value.trim(),
          confidence: Number(cSlider?.value || 55),
          finalReasoning: finalReasoning.trim()
        };

        await this.anim.curtainTransition("SEALING FINAL JUDGEMENT", async () => {
          this.engine.submitFinalJudgement(payload);
        });
      });
      return;
    }

    mainEl.innerHTML = `
      <div class="module-head">
        <div>
          <span class="eyebrow eyebrow--crimson">ACT V — SEALING THE RECORD</span>
          <h2 class="module-head__title">Final Judgement</h2>
        </div>
        <span class="badge">${session.discoveredEvidenceIds.length} EXHIBITS · ${session.behaviorMetrics.guestsInterviewed.length}/5 INTERVIEWED</span>
      </div>

      <form class="judgement-form" id="final-judgement-form">
        <p class="prose-muted" style="margin:0;">
          Submit your complete reconstruction of the night of 23 October at Blackwood Manor. Once submitted, the file seals and your debrief opens.
        </p>

        <div class="judgement-grid">
          <div class="control-group">
            <label class="control-label" for="j-suspect">1. Suspected Murderer *</label>
            <select id="j-suspect" class="noir-select" required>
              <option value="">Select conclusion...</option>
              ${guests.map((g) => `<option value="${esc(g.id)}">${esc(g.name)} (${esc(g.role)})</option>`).join("")}
              <option value="UNRESOLVED">Insufficient evidence to name a killer</option>
            </select>
          </div>
          <div class="control-group">
            <label class="control-label" for="j-confidence">8. Confidence Level <span id="j-conf-out" style="color:var(--text-ivory);">55%</span></label>
            <input id="j-confidence" class="noir-slider" type="range" min="10" max="100" step="5" value="55" style="margin-top:1.1rem;" />
          </div>
        </div>

        <div class="control-group">
          <label class="control-label" for="j-motive">2. Primary Motive *</label>
          <input id="j-motive" class="noir-input" type="text" placeholder="What drove the fatal act—or why motive remains unresolved?" required />
        </div>

        <div class="judgement-grid">
          <div class="control-group">
            <label class="control-label" for="j-death">3. Reconstruction of the Death *</label>
            <textarea id="j-death" class="noir-textarea" placeholder="Summarize what happened inside the Private Library and approximate timing..." required></textarea>
          </div>
          <div class="control-group">
            <label class="control-label" for="j-painting">4. Explanation of the Missing Painting *</label>
            <textarea id="j-painting" class="noir-textarea" placeholder="Explain why 'The Orchard at Dusk' vanished and where you believe it went..." required></textarea>
          </div>
        </div>

        <div class="control-group">
          <label class="control-label" for="j-misleading">5. Deliberately Misleading Accounts *</label>
          <textarea id="j-misleading" class="noir-textarea" placeholder="Distinguish which guests lied—and explain why their secrets may or may not connect to the killing..." required></textarea>
        </div>

        <div class="judgement-grid">
          <div class="control-group">
            <label class="control-label" for="j-support">6. Strongest Supporting Evidence *</label>
            <input id="j-support" class="noir-input" type="text" placeholder="e.g., ${evList.slice(0, 3).map((e) => e.code).join(", ")}" required />
          </div>
          <div class="control-group">
            <label class="control-label" for="j-contradict">7. Contradictory or Limiting Evidence *</label>
            <input id="j-contradict" class="noir-input" type="text" placeholder="List conflicting statements or missing forensic verification..." required />
          </div>
        </div>

        <div class="control-group">
          <label class="control-label" for="j-reasoning">9. Complete Written Final Reasoning * (min. 60 characters / 10 words)</label>
          <textarea id="j-reasoning" class="noir-textarea" style="min-height:120px;" placeholder="Explain why your evidence supports this conclusion better than alternative explanations, what assumptions remain, and what uncertainty still stands." required></textarea>
          <div class="reasoning-error ${this._judgementError ? "" : "hidden"}" id="j-error">${esc(this._judgementError)}</div>
        </div>

        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:0.75rem; padding-top:0.5rem; border-top:1px solid var(--line-subtle);">
          <span class="eyebrow" style="color:var(--text-dim);">Your written reasoning will be preserved verbatim inside the completed record.</span>
          <button type="submit" class="btn btn--primary">Submit Final Judgement</button>
        </div>
      </form>
    `;

    const cSlider = document.getElementById("j-confidence");
    const cOut = document.getElementById("j-conf-out");
    cSlider?.addEventListener("input", () => { if (cOut) cOut.textContent = `${cSlider.value}%`; });

    document.getElementById("final-judgement-form")?.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const suspectSelect = document.getElementById("j-suspect");
      const suspectId = suspectSelect?.value || "";
      const suspectLabel = suspectSelect?.options[suspectSelect.selectedIndex]?.text || suspectId;
      const finalReasoning = document.getElementById("j-reasoning")?.value || "";
      const rCheck = validateReasoning(finalReasoning, 60, 10);
      if (!rCheck.valid) {
        this._judgementError = rCheck.message;
        const errEl = document.getElementById("j-error");
        if (errEl) { errEl.textContent = rCheck.message; errEl.classList.remove("hidden"); }
        document.getElementById("j-reasoning")?.focus();
        return;
      }
      this._judgementError = "";

      const payload = {
        suspectedMurdererId: suspectId,
        suspectedMurdererLabel: suspectLabel,
        primaryMotive: document.getElementById("j-motive")?.value.trim(),
        deathReconstruction: document.getElementById("j-death")?.value.trim(),
        paintingExplanation: document.getElementById("j-painting")?.value.trim(),
        misleadingAccounts: document.getElementById("j-misleading")?.value.trim(),
        strongestEvidence: document.getElementById("j-support")?.value.trim(),
        contradictoryEvidence: document.getElementById("j-contradict")?.value.trim(),
        confidence: Number(cSlider?.value || 55),
        finalReasoning: finalReasoning.trim()
      };

      await this.anim.curtainTransition("SEALING FINAL JUDGEMENT", async () => {
        this.engine.submitFinalJudgement(payload);
      });
    });
  }

  /* ------------------------------------------------------------------------
     Revised 8-Section Final Investigation Debrief (NO canonical walkthrough)
     ------------------------------------------------------------------------ */
  renderReportModule(mainEl) {
    const activeCaseId = this.state.ui.activeCaseId;
    const activeEntry = this.state.getCatalogEntry(activeCaseId);
    const codeLabel = activeEntry?.code || (activeCaseId === "CASE-002" ? "002" : "001");
    const isHeist = activeCaseId === "CASE-002";

    if (!this.state.session?.isCompleted) {
      mainEl.innerHTML = `
        <div class="empty-state">
          This report unlocks only after you complete Case ${esc(codeLabel)} and submit your Final Judgement.
          <div style="margin-top:1rem;">
            <button class="btn btn--primary btn--sm" id="btn-go-judgement">Go to Final Judgement</button>
          </div>
        </div>
      `;
      document.getElementById("btn-go-judgement")?.addEventListener("click", () => this.nav.setWorkspaceModule("judgement"));
      return;
    }

    const report = this.state.ui.activeReport || this.storage.getReports(activeCaseId)[0] || null;
    if (!report) {
      mainEl.innerHTML = `<div class="empty-state">Submit your Final Judgement to unlock your Final Investigation Debrief.</div>`;
      return;
    }

    if (!report.debriefSections) {
      mainEl.innerHTML = `
        <div class="module-head">
          <div><span class="eyebrow eyebrow--crimson">ARCHIVED REPORT</span><h2 class="module-head__title">${esc(report.caseTitle)} — ${esc(report.endingLabel)}</h2></div>
          <button class="btn btn--sm" id="btn-report-replay">Replay Case ${esc(codeLabel)}</button>
        </div>
        <article class="report-shell"><p class="prose-muted">${esc(report.disclaimer || "Archived debrief from an earlier run.")}</p></article>
      `;
      document.getElementById("btn-report-replay")?.addEventListener("click", () => this._restartFromReport());
      return;
    }

    const d = report.debriefSections;
    const ft = d.finalTheory;

    mainEl.innerHTML = `
      <div class="module-head">
        <div>
          <span class="eyebrow eyebrow--crimson">${esc(report.endingCode)} // CASE ${esc(codeLabel)} DEBRIEF</span>
          <h2 class="module-head__title">${esc(report.endingLabel)}</h2>
          <p class="prose-muted" style="margin:0.35rem 0 0; font-size:0.95rem;">${esc(report.endingSubtitle)}</p>
        </div>
        <button class="btn btn--sm" id="btn-report-replay">Replay Case ${esc(codeLabel)}</button>
      </div>

      <article class="report-shell">
        <div class="prototype-banner" style="border-color:var(--border-default); background:var(--bg-secondary); color:var(--text-secondary);">
          <span class="prototype-banner__text">${esc(report.disclaimer)}</span>
        </div>

        <section class="report-section">
          <span class="eyebrow">01</span>
          <h3 class="report-section__title">Your Final Theory</h3>
          <div class="dossier-note" style="margin-bottom:1rem;">
            <div class="eyebrow" style="color:var(--accent-secondary);">Submitted Conclusion · Certainty ${esc(ft.submittedConfidence)}%</div>
            <div style="font-family:var(--font-serif); font-size:1.35rem; color:var(--text-primary); margin:0.2rem 0;">${esc(ft.submittedSuspect)}</div>
            <div style="font-size:0.9rem; color:var(--text-secondary);"><strong>Stated Motive:</strong> ${esc(ft.submittedMotive)}</div>
            <blockquote class="reasoning-quote" style="font-size:1.02rem; margin:0.75rem 0 0;">"${esc(ft.submittedReasoning)}"</blockquote>
          </div>

          ${ft.specificErrorNote ? `
            <div class="dossier-note dossier-note--branch" style="margin-bottom:1rem;">
              <div class="eyebrow eyebrow--crimson">Specific Factual Note</div>
              <div style="font-size:0.92rem; color:var(--text-primary);">${esc(ft.specificErrorNote)}</div>
            </div>
          ` : ""}

          <div class="report-split-grid" style="margin-bottom:1rem;">
            <div class="dossier-note">
              <div class="eyebrow">Supported Parts</div>
              <ul class="report-list" style="margin-top:0.45rem; font-size:0.88rem;">${ft.supported.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>
            </div>
            <div class="dossier-note">
              <div class="eyebrow">Unsupported or Open Parts</div>
              <ul class="report-list" style="margin-top:0.45rem; font-size:0.88rem;">${ft.unsupported.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>
            </div>
          </div>

          <ul class="report-list" style="font-size:0.9rem;">
            <li><strong>Open Assumptions:</strong> ${esc(ft.assumptionsOpen)}</li>
            <li><strong>Does Your Evidence Establish It?</strong> ${esc(ft.evidenceEstablishesConclusion)}</li>
            <li><strong>Alternative Interpretations:</strong> ${esc(ft.alternativesAdequatelyConsidered)}</li>
          </ul>
        </section>

        <section class="report-section">
          <span class="eyebrow">02</span>
          <h3 class="report-section__title">Your Reasoning Journey</h3>
          ${d.reasoningJourney.map((st) => `
            <div class="reasoning-review-card">
              <div class="journal-entry__head">
                <span class="badge badge--ivory">${esc(st.label)}</span>
                <span class="eyebrow">CERTAINTY ${esc(st.confidence)}% · ${esc(st.evidenceAvailable)} ${isHeist ? "RECORDS" : "EXHIBITS"} IN FILE</span>
              </div>
              <blockquote class="reasoning-quote">"${esc(st.reasoning)}"</blockquote>
            </div>
          `).join("")}
        </section>

        <section class="report-section">
          <span class="eyebrow">03</span>
          <h3 class="report-section__title">The Logic Behind Your Decisions</h3>
          ${d.decisionLogic.map((dl) => `
            <div class="dossier-note" style="margin-bottom:0.65rem;">
              <div class="eyebrow">${esc(dl.label)} · Certainty ${esc(dl.confidence)}%</div>
              <ul class="report-list" style="margin-top:0.35rem; font-size:0.88rem;">${dl.notes.map((n) => `<li>${esc(n)}</li>`).join("")}</ul>
            </div>
          `).join("")}
        </section>

        <section class="report-section">
          <span class="eyebrow">04</span>
          <h3 class="report-section__title">Psychological Concepts Explained</h3>
          ${d.psychologicalConcepts.map((c) => `
            <div class="concept-card">
              <div style="font-family:var(--font-serif); font-size:1.38rem; font-weight:500; color:var(--text-primary);">${esc(c.name)}</div>
              <p style="margin:0; font-size:0.9rem; color:var(--text-secondary); line-height:1.62;">${esc(c.meaning)}</p>
              <div class="concept-card__grid">
                <div class="dossier-note"><div class="tendency-label">Observed in Your File</div><div style="font-size:0.86rem;">${esc(c.observed)}</div></div>
                <div class="dossier-note"><div class="tendency-label">How It Shaped Inquiry</div><div style="font-size:0.86rem;">${esc(c.impact)}</div></div>
                <div class="dossier-note"><div class="tendency-label">Alternative Interpretation</div><div style="font-size:0.86rem;">${esc(c.counterpoint)}</div></div>
                <div class="dossier-note"><div class="tendency-label">Practical Reflection</div><div style="font-size:0.86rem;">${esc(c.practice)}</div></div>
              </div>
              <blockquote class="reasoning-quote" style="font-size:0.98rem; margin:0.2rem 0 0;">"${esc(c.excerpt)}"</blockquote>
            </div>
          `).join("")}
        </section>

        <section class="report-section">
          <span class="eyebrow">05</span>
          <h3 class="report-section__title">Connections You Made and Missed</h3>
          <div class="report-split-grid">
            <div class="dossier-note">
              <div class="eyebrow">Connections Made</div>
              <ul class="report-list" style="margin-top:0.45rem; font-size:0.88rem;">${d.connections.made.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>
            </div>
            <div class="dossier-note">
              <div class="eyebrow">Connections Left Open</div>
              <ul class="report-list" style="margin-top:0.45rem; font-size:0.88rem;">${d.connections.missed.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>
            </div>
          </div>
        </section>

        <section class="report-section">
          <div class="report-split-grid">
            <div>
              <span class="eyebrow">06</span>
              <h3 class="report-section__title">Your Investigative Strengths</h3>
              <ul class="report-list">${d.strengths.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>
            </div>
            <div>
              <span class="eyebrow">07</span>
              <h3 class="report-section__title">Opportunities to Improve</h3>
              <ul class="report-list">${d.improvements.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>
            </div>
          </div>
        </section>

        <section class="report-section">
          <span class="eyebrow">08</span>
          <h3 class="report-section__title">Final Investigator Assessment</h3>
          <div class="dossier-note" style="border-left:3px solid var(--accent-secondary);">
            <div style="font-family:var(--font-serif); font-size:1.42rem; color:var(--text-primary); margin-bottom:0.4rem;">${esc(d.finalAssessment.headline)}</div>
            <p style="margin:0 0 0.55rem; font-size:0.95rem; color:var(--text-secondary); line-height:1.72;">${esc(d.finalAssessment.body)}</p>
            <div class="eyebrow" style="color:var(--text-muted);">${esc(d.finalAssessment.note)}</div>
          </div>
        </section>
      </article>
    `;

    document.getElementById("btn-report-replay")?.addEventListener("click", () => this._restartFromReport());
  }

  _restartFromReport() {
    const entry = this.state.getCatalogEntry(this.state.ui.activeCaseId);
    const codeLabel = entry ? `Case ${entry.code}` : "Case";
    this.clearTransientState();
    this.state.ensureSession({ restart: true });
    this.engine.enterCurrentSceneEffects();
    this.state.ui.activeReport = null;
    this.state.ui.activeModule = "scene";
    this.toast(`${codeLabel} restarted fresh from the beginning. Complete it again to unlock a new report.`);
    this.state.emit("replay");
  }

  openEvidenceModal(evidenceId) {
    const { item } = this.evidence.inspect(evidenceId);
    if (!item) return;

    const modalRoot = document.getElementById("modal-root");
    if (!modalRoot) return;

    modalRoot.innerHTML = `
      <div class="modal-backdrop" id="evidence-modal-backdrop" role="dialog" aria-modal="true" aria-label="${esc(item.title)}">
        <div class="modal-panel" id="evidence-modal-panel" style="position:relative;">
          <button class="modal-close" id="btn-close-modal" aria-label="Close exhibit viewer">×</button>
          <div class="modal-evidence-grid">
            <div class="modal-evidence-media">
              <img src="${esc(item.image)}" alt="${esc(item.title)}" />
              <span class="case-card__code-overlay">${esc(item.code)}</span>
            </div>
            <div class="modal-body">
              <div style="display:flex; gap:0.45rem; flex-wrap:wrap;">
                <span class="badge badge--ivory">${esc(item.code)}</span>
                <span class="badge">${esc(item.category)}</span>
              </div>
              <h2 class="section-title" style="font-size:1.85rem;">${esc(item.title)}</h2>
              <p style="font-size:0.9rem; color:var(--text-ivory-soft); margin:0; line-height:1.7;">${esc(item.description || item.summary)}</p>

              <div class="dossier-note">
                <div class="eyebrow" style="font-size:0.68rem;">SOURCE &amp; RELIABILITY</div>
                <div style="font-size:0.83rem;">${esc(item.source)} · ${esc(item.reliability)}</div>
              </div>

              <div class="dossier-note">
                <div class="eyebrow" style="font-size:0.68rem;">WHAT IT ESTABLISHES</div>
                <div style="font-size:0.83rem;">${esc(item.establishes)}</div>
              </div>

              <div class="dossier-note dossier-note--branch">
                <div class="eyebrow" style="font-size:0.68rem;">WHAT IT DOES NOT ESTABLISH</div>
                <div style="font-size:0.83rem;">${esc(item.doesNotEstablish)}</div>
              </div>

              <div style="display:flex; gap:0.6rem; flex-wrap:wrap; margin-top:auto; padding-top:0.5rem;">
                <button class="btn btn--sm btn--primary" id="btn-modal-pin">Pin to Evidence Board</button>
                <button class="btn btn--sm" id="btn-modal-journal">Log to Journal</button>
                <button class="btn btn--sm btn--ghost" id="btn-modal-done">Go Back</button>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;

    this.anim.animateModalOpen(document.getElementById("evidence-modal-panel"));

    const close = () => {
      modalRoot.innerHTML = "";
      if (this.state.ui.activeScreen === "workspace" && (this.state.ui.activeModule === "scene" || this.state.ui.activeModule === "locations" || this.state.ui.activeModule === "evidence")) {
        this.renderWorkspace();
      }
    };
    document.getElementById("btn-close-modal")?.addEventListener("click", close);
    document.getElementById("btn-modal-done")?.addEventListener("click", close);
    document.getElementById("evidence-modal-backdrop")?.addEventListener("click", (ev) => {
      if (ev.target.id === "evidence-modal-backdrop") close();
    });
    document.getElementById("btn-modal-pin")?.addEventListener("click", () => {
      this.board.addNode({
        refId: item.id,
        nodeKind: "evidence",
        statusType: "fact",
        label: item.title,
        subtitle: `${item.code} // ${item.category}`
      });
    });
    document.getElementById("btn-modal-journal")?.addEventListener("click", () => {
      this.audio.playClick();
      this.engine.addJournalEntry({
        title: `Exhibit Logged — ${item.code}: ${item.title}`,
        category: "EXHIBIT NOTE",
        text: `${item.establishes} (${item.source})`,
        isUserNote: false
      });
      this.toast(`Logged ${item.code} to your Case Journal.`);
    });
  }

  /* ------------------------------------------------------------------------
     Tutorial / Quick-Guide Popup Shown When Selecting a Case
     ------------------------------------------------------------------------ */
  openCaseGuideModal(caseId = null) {
    const modalRoot = document.getElementById("modal-root");
    if (!modalRoot) return;
    const targetCaseId = caseId || this.state.ui.activeCaseId || "CASE-001";
    const entry = this.state.getCatalogEntry(targetCaseId);
    const isHeist = targetCaseId === "CASE-002";
    const tutKey = isHeist ? "operational" : "investigator";
    const tutTitle = isHeist ? "The Operational Briefing" : "The Investigator's Briefing";
    const codeLabel = entry ? `Case ${entry.code}` : "Case";
    const curtainLabel = entry ? `CASE ${entry.code} — ${String(entry.title).toUpperCase()}` : "OPENING CASE FILE";
    this.audio.playDocumentOpen();

    const guideItems = isHeist
      ? [
          { title: "Case File", desc: "Read the operational status, open View Exhibit records, and log your strategic priority with written reasoning." },
          { title: "Locations", desc: "Inspect Helvetia ClearBank sectors—Meeting Room, Operations Room, Vault, and restricted archives." },
          { title: "Evidence", desc: "Review transaction slips, logs, and communications for source, reliability, and what they do not establish." },
          { title: "Participants", desc: "Compare what Victor, Priya, Daniel, Claire, and Tomas each believed—and present records to test discrepancies." },
          { title: "Journal & Timeline", desc: "Track UTC timestamps, the 02:18 vs 02:27 offset, and your saved analytical notes." },
          { title: "Theories & Board", desc: "Connect logs, people, and locations on the Evidence Board to separate facts from assumptions." }
        ]
      : [
          { title: "Case File", desc: "Read the current situation, examine inline View Exhibit cards, and record your next step with written reasoning." },
          { title: "Locations", desc: "Explore rooms individually and inspect points of interest. New areas unlock as records point toward them." },
          { title: "Evidence", desc: "Open any collected exhibit to inspect its source, reliability, what it establishes, and what it does not establish." },
          { title: "Guests & Interviews", desc: "Review dossiers, ask questions, and present collected evidence directly to uncover clarifications or contradictions." },
          { title: "Journal & Timeline", desc: "Track chronological events, discrepancies, and your own saved notes across the evening." },
          { title: "Theories & Evidence Board", desc: "Log working theories and drag/connect exhibits, people, and rooms to separate facts from assumptions." }
        ];

    modalRoot.innerHTML = `
      <div class="modal-backdrop" id="guide-modal-backdrop" role="dialog" aria-modal="true" aria-label="How to Investigate — ${esc(codeLabel)} Guide">
        <div class="modal-panel" id="guide-modal-panel" style="position:relative; padding:2.2rem;">
          <button class="modal-close" id="btn-close-guide" aria-label="Close tutorial popup">×</button>
          <div style="display:flex; flex-direction:column; gap:1.25rem;">
            <div>
              <span class="eyebrow eyebrow--crimson">${isHeist ? "OPERATIONAL ORIENTATION" : "HOW TO INVESTIGATE"}</span>
              <h2 class="section-title" style="margin-top:0.3rem; font-size:2rem;">Before You Open ${esc(codeLabel)}</h2>
              <p class="prose-muted" style="margin:0.45rem 0 0; font-size:0.95rem;">
                A quick guide to the workspace, controls, and investigation flow. Everything you discover saves automatically per case.
              </p>
            </div>

            <div class="guide-steps-strip">
              <div class="dossier-note">
                <div class="eyebrow" style="color:var(--accent-secondary);">Step 01</div>
                <div style="font-size:0.88rem; margin-top:0.2rem;">Read the scene and click <strong>View Exhibit</strong> on every available ${isHeist ? "log" : "record"}.</div>
              </div>
              <div class="dossier-note">
                <div class="eyebrow" style="color:var(--accent-secondary);">Step 02</div>
                <div style="font-size:0.88rem; margin-top:0.2rem;">Explore <strong>Locations</strong> and inspect highlighted points in each ${isHeist ? "sector" : "room"}.</div>
              </div>
              <div class="dossier-note">
                <div class="eyebrow" style="color:var(--accent-secondary);">Step 03</div>
                <div style="font-size:0.88rem; margin-top:0.2rem;">Interview <strong>${isHeist ? "Participants" : "Guests"}</strong> and present records when accounts conflict.</div>
              </div>
              <div class="dossier-note">
                <div class="eyebrow" style="color:var(--accent-secondary);">Step 04</div>
                <div style="font-size:0.88rem; margin-top:0.2rem;">Explain your <strong>written reasoning</strong> before major steps and <strong>Final Judgement</strong>.</div>
              </div>
            </div>

            <div class="guide-modal-grid">
              ${guideItems.map((g) => `
                <div class="guide-card">
                  <strong style="font-family:var(--font-serif); font-size:1.18rem; font-weight:500; color:var(--text-primary);">${esc(g.title)}</strong>
                  <p style="margin:0.25rem 0 0; font-size:0.86rem; color:var(--text-secondary); line-height:1.55;">${esc(g.desc)}</p>
                </div>
              `).join("")}
            </div>

            <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:1rem; padding-top:1rem; border-top:1px solid var(--border-subtle);">
              <label style="display:inline-flex; align-items:center; gap:0.5rem; font-size:0.84rem; color:var(--text-secondary); cursor:pointer;">
                <input type="checkbox" id="chk-hide-guide" style="accent-color:var(--accent-primary);" />
                <span>Don't show this popup automatically next time</span>
              </label>
              <div style="display:flex; gap:0.65rem; flex-wrap:wrap;">
                <button type="button" class="btn btn--sm" id="btn-guide-interactive">Start ${esc(tutTitle)}</button>
                <button type="button" class="btn btn--primary btn--sm" id="btn-guide-proceed">Proceed to ${esc(codeLabel)}</button>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;

    this.anim.animateModalOpen(document.getElementById("guide-modal-panel"));

    const persistPref = () => {
      const checked = Boolean(document.getElementById("chk-hide-guide")?.checked);
      if (checked) this.storage.setHideCaseGuidePopup(true);
    };

    const close = () => { modalRoot.innerHTML = ""; };

    document.getElementById("btn-close-guide")?.addEventListener("click", close);
    document.getElementById("guide-modal-backdrop")?.addEventListener("click", (ev) => {
      if (ev.target.id === "guide-modal-backdrop") close();
    });
    document.getElementById("btn-guide-interactive")?.addEventListener("click", () => {
      persistPref();
      close();
      this.tutorial.resetForRevisit(tutKey);
      this.nav.goTo("tutorial", tutTitle.toUpperCase());
    });
    document.getElementById("btn-guide-proceed")?.addEventListener("click", () => {
      persistPref();
      close();
      this.nav.goTo("case-intro", curtainLabel);
    });
  }
}
