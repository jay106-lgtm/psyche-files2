/**
 * THE PSYCHE FILES — State-Driven Investigation Engine
 * Powers Blackwood Manor locations, interactive hotspots, multi-path guest
 * interviews, mandatory reasoning validation, conditional unlocking, and
 * structured Final Judgement evaluation against immutable canonical truth.
 */

export const MIN_REASONING_CHARS = 40;
export const MIN_REASONING_WORDS = 6;

function uid(prefix) {
  return `${prefix}-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`;
}

export function validateReasoning(text, minChars = MIN_REASONING_CHARS, minWords = MIN_REASONING_WORDS) {
  const cleaned = String(text || "").trim();
  const words = cleaned ? cleaned.split(/\s+/).filter(Boolean) : [];
  if (cleaned.length === 0) {
    return {
      valid: false,
      chars: 0,
      words: 0,
      message: "Record your reasoning before proceeding—explain why this step, what evidence influenced you, assumptions made, alternatives considered, and remaining uncertainty."
    };
  }
  if (cleaned.length < minChars || words.length < minWords) {
    const needChars = Math.max(0, minChars - cleaned.length);
    const needWords = Math.max(0, minWords - words.length);
    const detail = needChars > 0
      ? `add at least ${needChars} more character${needChars === 1 ? "" : "s"}`
      : `use at least ${needWords} more word${needWords === 1 ? "" : "s"}`;
    return {
      valid: false,
      chars: cleaned.length,
      words: words.length,
      message: `Please expand your reasoning (${detail}; minimum ${minChars} characters and ${minWords} words).`
    };
  }
  return { valid: true, chars: cleaned.length, words: words.length, message: "" };
}

export class InvestigationEngine {
  constructor(state, evidenceManager, reportEngine, audioManager, toastFn) {
    this.state = state;
    this.evidence = evidenceManager;
    this.report = reportEngine;
    this.audio = audioManager;
    this.toast = toastFn;
  }

  getBundle() {
    return this.state.getActiveBundle();
  }

  getCurrentScene() {
    const bundle = this.getBundle();
    const session = this.state.session;
    if (!bundle || !session) return null;
    return bundle.caseData.scenes.find((s) => s.id === session.currentSceneId) || null;
  }

  getCurrentActLabel() {
    const scene = this.getCurrentScene();
    const session = this.state.session;
    if (session?.isCompleted) return "ACT V — THE FINAL JUDGEMENT";
    return scene?.act || "ACT I — THE ARRIVAL";
  }

  enterCurrentSceneEffects() {
    const scene = this.getCurrentScene();
    const session = this.state.session;
    if (!scene || !session) return;

    const alreadyVisited = session.visitedScenes.includes(scene.id);
    if (!alreadyVisited) {
      session.visitedScenes.push(scene.id);

      for (const evId of scene.autoUnlockEvidence || []) {
        this.evidence.unlock(evId, { silent: (scene.autoUnlockEvidence || []).length > 2 });
      }
      if ((scene.autoUnlockEvidence || []).length > 2) {
        const codes = scene.autoUnlockEvidence;
        this.toast?.(`Initial investigation packet logged (${codes[0]} through ${codes[codes.length - 1]}).`);
      }

      if (scene.journalEntry) {
        this.addJournalEntry({
          title: scene.journalEntry.title,
          category: scene.journalEntry.category,
          text: scene.journalEntry.text,
          sceneId: scene.id,
          isUserNote: false
        });
      }

      if (scene.timelineUnlock && !session.timelineEvents.some((t) => t.id === scene.timelineUnlock.id)) {
        session.timelineEvents.push({ ...scene.timelineUnlock, sceneId: scene.id });
      }

      this.state.saveSession();
    }
  }

  resolveDialogue(scene) {
    const session = this.state.session;
    if (!scene?.dialogueVariants || scene.dialogueVariants.length === 0) return null;

    for (const variant of scene.dialogueVariants) {
      const reqEv = variant.requiredEvidence || [];
      const reqFlags = variant.requiredFlags || [];
      const evOk = reqEv.every((id) => session.discoveredEvidenceIds.includes(id));
      const flagsOk = reqFlags.every((fl) => session.unlockedFlags.includes(fl));
      if (!variant.default && evOk && flagsOk) return variant;
    }
    return scene.dialogueVariants.find((v) => v.default) || null;
  }

  getAvailableOptions(decision) {
    const session = this.state.session;
    if (!decision?.options) return [];
    return decision.options.filter((opt) => {
      if (opt.requiresFlag && !session.unlockedFlags.includes(opt.requiresFlag)) return false;
      if (opt.requiresEvidence && !opt.requiresEvidence.every((id) => session.discoveredEvidenceIds.includes(id))) return false;
      return true;
    });
  }

  enterLocation(locationId) {
    const session = this.state.session;
    const bundle = this.getBundle();
    if (!session || !bundle) return false;
    const loc = bundle.locations.find((l) => l.id === locationId);
    if (!loc) return false;
    if (!session.unlockedLocationIds.includes(locationId)) return false;

    session.currentLocationId = locationId;
    this.state.ui.activeLocationId = locationId;
    this.audio?.playClick();
    this.state.saveSession();
    this.state.emit("location");
    return true;
  }

  examineHotspot(locationId, hotspotId) {
    const session = this.state.session;
    const bundle = this.getBundle();
    if (!session || !bundle) return null;
    const loc = bundle.locations.find((l) => l.id === locationId);
    const hs = loc?.hotspots?.find((h) => h.id === hotspotId);
    if (!loc || !hs) return null;

    const firstTime = !session.examinedHotspotIds.includes(hotspotId);
    if (firstTime) {
      session.examinedHotspotIds.push(hotspotId);
    }

    let unlockedEvidence = null;
    if (hs.unlocksEvidence && this.evidence.unlock(hs.unlocksEvidence, { silent: false })) {
      unlockedEvidence = this.evidence.getById(hs.unlocksEvidence);
    }

    if (hs.unlocksFlag && !session.unlockedFlags.includes(hs.unlocksFlag)) {
      session.unlockedFlags.push(hs.unlocksFlag);
    }

    if (hs.unlocksLocation && !session.unlockedLocationIds.includes(hs.unlocksLocation)) {
      session.unlockedLocationIds.push(hs.unlocksLocation);
      const targetLoc = bundle.locations.find((l) => l.id === hs.unlocksLocation);
      this.toast?.(`New area accessible: ${targetLoc?.label || "Restricted Area"}.`);
      this.addJournalEntry({
        title: `Access Opened — ${targetLoc?.label || "New Area"}`,
        category: "LOCATION",
        text: `Records inside ${loc.label} indicate restricted access has opened to ${targetLoc?.label}.`,
        isUserNote: false
      });
    }

    if (firstTime) {
      this.addJournalEntry({
        title: `${loc.label} — ${hs.label}`,
        category: unlockedEvidence ? "DISCOVERY" : "EXAMINATION",
        text: hs.detail,
        isUserNote: false
      });
    }

    this.audio?.playDocumentOpen();
    this.state.saveSession();
    this.state.emit("location");
    return hs;
  }

  getCharacterQuestions(characterId) {
    const bundle = this.getBundle();
    const session = this.state.session;
    const ch = bundle?.characters?.find((c) => c.id === characterId);
    if (!ch || !session) return [];
    return (ch.questions || []).filter((q) => {
      if (q.requiresEvidence && !session.discoveredEvidenceIds.includes(q.requiresEvidence)) {
        return false;
      }
      return true;
    });
  }

  askQuestion(characterId, questionId) {
    const bundle = this.getBundle();
    const session = this.state.session;
    const ch = bundle?.characters?.find((c) => c.id === characterId);
    const q = ch?.questions?.find((x) => x.id === questionId);
    if (!ch || !q || !session) return null;

    if (!session.conversationStates[characterId]) {
      session.conversationStates[characterId] = [];
    }
    const alreadyAsked = session.conversationStates[characterId].includes(questionId);
    if (!alreadyAsked) {
      session.conversationStates[characterId].push(questionId);
      session.interviewHistory.push({
        id: uid("INT"),
        timestamp: new Date().toISOString(),
        characterId,
        characterName: ch.name,
        questionId,
        questionLabel: q.label,
        reply: q.reply,
        isAccusation: Boolean(q.isAccusation),
        presentedEvidenceId: q.requiresEvidence || null
      });
      if (!session.behaviorMetrics.guestsInterviewed.includes(characterId)) {
        session.behaviorMetrics.guestsInterviewed.push(characterId);
      }
      if (q.isAccusation && !session.behaviorMetrics.accusationsMade.includes(characterId)) {
        session.behaviorMetrics.accusationsMade.push(characterId);
      }
      if (q.disclosureNote) {
        if (!session.disclosedCharacterNotes[characterId]) {
          session.disclosedCharacterNotes[characterId] = [];
        }
        session.disclosedCharacterNotes[characterId].push({
          tag: q.isAccusation ? "RESPONSE TO ACCUSATION" : (q.requiresEvidence ? `SHOWN ${q.requiresEvidence}` : "STATEMENT"),
          text: q.disclosureNote
        });
      }
      if (q.unlocksFlag && !session.unlockedFlags.includes(q.unlocksFlag)) {
        session.unlockedFlags.push(q.unlocksFlag);
      }
      if (q.unlocksEvidence) {
        this.evidence.unlock(q.unlocksEvidence, { silent: false });
      }
      this.addJournalEntry({
        title: `Interview — ${ch.name}`,
        category: q.isAccusation ? "CONFRONTATION" : "INTERVIEW",
        text: `Asked: "${q.label}". Response noted: ${q.disclosureNote || q.reply}`,
        isUserNote: false
      });

      // Flag timeline contradictions when discovered in interviews
      if (questionId === "Q-ISA-1" && !session.timelineEvents.some((t) => t.id === "TL-ISA-CONFLICT")) {
        session.timelineEvents.push({
          id: "TL-ISA-CONFLICT",
          timeLabel: "10:15 PM vs 10:35–11:05 PM",
          title: "Gap Between Isabelle's Account & Medical Window",
          description: "Isabelle insists she left Adrian alive at 10:15 PM, placing her exit twenty minutes ahead of the preliminary fatal window (EVD-002).",
          status: "conflict"
        });
      }
      if (questionId === "Q-TOM-1" && !session.timelineEvents.some((t) => t.id === "TL-TOM-OFFSET")) {
        session.timelineEvents.push({
          id: "TL-TOM-OFFSET",
          timeLabel: "02:18 vs 02:27 UTC",
          title: "Nine-Minute Bridge Execution Offset",
          description: "Tomas confirms he triggered the console bridge at 02:27 UTC on a handwritten update (EVD-211)—nine minutes after Priya's primary window opened.",
          status: "conflict"
        });
      }
    }

    this.audio?.playDocumentOpen();
    this.state.saveSession();
    this.state.emit("interview");
    return q;
  }

  commitDecision(decision, optionId, confidence, reasoningText) {
    const session = this.state.session;
    const option = decision.options.find((o) => o.id === optionId);
    if (!option) throw new Error(`Invalid option ${optionId}`);

    const reasoningCheck = validateReasoning(reasoningText);
    if (!reasoningCheck.valid) {
      throw new Error(reasoningCheck.message);
    }

    const record = {
      recordId: uid("DR"),
      decisionId: decision.id,
      decisionTitle: decision.title || "Investigative Step",
      sceneId: session.currentSceneId,
      optionId: option.id,
      optionLabel: option.label,
      optionConsequence: option.sublabel || "",
      strategyTag: option.strategyTag || "GENERAL",
      branchTag: option.branchTag,
      timestamp: new Date().toISOString(),
      availableEvidenceIds: [...session.discoveredEvidenceIds],
      inspectedEvidenceIds: [...session.inspectedEvidenceIds],
      confidence: Number.isFinite(Number(confidence)) ? Number(confidence) : null,
      reasoning: String(reasoningText).trim(),
      resultingSceneId: option.nextSceneId
    };

    session.decisionHistory.push(record);

    if (option.branchTag && !session.activeBranches.includes(option.branchTag)) {
      session.activeBranches.push(option.branchTag);
    }

    if (option.journalNote) {
      this.addJournalEntry({
        title: option.label,
        category: "COMMITTED STEP",
        text: `${option.journalNote} Reasoning: "${record.reasoning}"`,
        sceneId: session.currentSceneId,
        isUserNote: false
      });
    }

    session.currentSceneId = option.nextSceneId;
    this.state.resetDecisionDraft();
    this.enterCurrentSceneEffects();
    this.state.saveSession();
    this.audio?.playReveal();
    this.toast?.("Entry recorded in the case file.");
    this.state.emit("scene-change");
    return record;
  }

  advanceToNextScene() {
    const scene = this.getCurrentScene();
    const session = this.state.session;
    if (!scene || !session) return;
    if (scene.openJudgementOnContinue) {
      this.state.ui.activeModule = "judgement";
      this.audio?.playTransition();
      this.state.emit("module");
      return;
    }
    if (!scene.nextSceneId) return;
    session.currentSceneId = scene.nextSceneId;
    this.enterCurrentSceneEffects();
    this.state.saveSession();
    this.audio?.playTransition();
    this.state.emit("scene-change");
  }

  submitFinalJudgement(payload) {
    const session = this.state.session;
    const bundle = this.getBundle();
    if (!session || !bundle) throw new Error("Missing active session.");

    const rCheck = validateReasoning(payload.finalReasoning, 60, 10);
    if (!rCheck.valid) {
      throw new Error(rCheck.message);
    }

    const truth = bundle.caseData.canonicalTruth;
    const suspectId = payload.suspectedMurdererId;
    const evidenceIds = session.discoveredEvidenceIds;
    const isHeist = bundle.caseData.caseId === "CASE-002";

    // Determine one of the 4 endings WITHOUT ever changing canonical truth
    let endingId = bundle.caseData.endings[2]?.id || "END-03";
    if (suspectId === "UNRESOLVED") {
      endingId = bundle.caseData.endings[3]?.id || "END-04";
    } else if (suspectId === truth.culpritId) {
      if (isHeist) {
        const coreHits = ["EVD-208", "EVD-209", "EVD-210", "EVD-211"].filter((id) => evidenceIds.includes(id)).length;
        const mentionedMech = /offset|02:27|trust|aurelia|compartment|relay|nine-minute/i.test(
          `${payload.primaryMotive} ${payload.paintingExplanation} ${payload.finalReasoning}`
        );
        endingId = coreHits >= 2 && mentionedMech ? "END-C2-01" : "END-C2-02";
      } else {
        const coreHits = ["EVD-008", "EVD-010", "EVD-012"].filter((id) => evidenceIds.includes(id)).length;
        const mentionedPainting = /conservation|crate|b-04|provenance|certificate|authentication/i.test(
          `${payload.primaryMotive} ${payload.paintingExplanation} ${payload.finalReasoning}`
        );
        endingId = coreHits >= 2 && mentionedPainting ? "END-01" : "END-02";
      }
    }

    const ending = bundle.caseData.endings.find((e) => e.id === endingId) || bundle.caseData.endings[0];

    session.finalJudgement = {
      ...payload,
      submittedAt: new Date().toISOString(),
      availableEvidenceIds: [...session.discoveredEvidenceIds],
      inspectedEvidenceIds: [...session.inspectedEvidenceIds],
      interviewedGuestIds: [...session.behaviorMetrics.guestsInterviewed]
    };
    session.endingId = ending.id;
    session.isCompleted = true;

    const generated = this.report.generateAndPersistReport(ending, session.finalJudgement, truth);
    session.lastReportId = generated.reportId;

    this.addJournalEntry({
      title: `Final Judgement Filed — ${ending.title}`,
      category: "CLOSED",
      text: `Named suspect: ${payload.suspectedMurdererLabel}. Confidence: ${payload.confidence}%.`,
      isUserNote: false
    });

    this.state.saveSession();
    this.audio?.playReveal();
    this.state.ui.activeModule = "report";
    this.toast?.("Final judgement recorded. Your debrief is now available.");
    this.state.emit("completed");
    return generated;
  }

  addJournalEntry({ title, category = "NOTE", text, sceneId = null, isUserNote = true }) {
    const session = this.state.session;
    if (!session || !text?.trim()) return;
    session.journalEntries.unshift({
      id: uid("JRN"),
      timestamp: new Date().toISOString(),
      title: title?.trim() || "Field Note",
      category,
      text: text.trim(),
      sceneId: sceneId || session.currentSceneId,
      isUserNote
    });
    if (isUserNote) {
      session.behaviorMetrics.userJournalNotesCount += 1;
      this.toast?.("Note added to Case Journal.");
    }
    this.state.saveSession();
    this.state.emit("journal");
  }

  addHypothesis({ title, rationale, confidence }) {
    const session = this.state.session;
    if (!session || !title?.trim()) return;
    const hyp = {
      id: uid("HYP"),
      title: title.trim(),
      rationale: (rationale || "").trim(),
      confidence: Math.max(0, Math.min(100, Number(confidence) || 50)),
      status: "ACTIVE",
      createdAt: new Date().toISOString(),
      revisions: []
    };
    session.hypotheses.unshift(hyp);
    this.state.saveSession();
    this.toast?.("Working theory added to your notes.");
    this.state.emit("hypothesis");
    return hyp;
  }

  reviseHypothesis(hypId, { confidence, status, note }) {
    const session = this.state.session;
    const hyp = session?.hypotheses.find((h) => h.id === hypId);
    if (!hyp) return;
    hyp.revisions.push({
      timestamp: new Date().toISOString(),
      previousConfidence: hyp.confidence,
      newConfidence: Number(confidence),
      previousStatus: hyp.status,
      newStatus: status || hyp.status,
      note: (note || "").trim()
    });
    hyp.confidence = Math.max(0, Math.min(100, Number(confidence)));
    if (status) hyp.status = status;
    session.behaviorMetrics.hypothesisRevisions += 1;
    this.state.saveSession();
    this.state.emit("hypothesis");
  }

  recordDossierView(characterId) {
    const session = this.state.session;
    if (!session) return;
    if (!session.behaviorMetrics.dossierViews.includes(characterId)) {
      session.behaviorMetrics.dossierViews.push(characterId);
      this.state.saveSession();
    }
  }
}
