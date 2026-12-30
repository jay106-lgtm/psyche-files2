/**
 * THE PSYCHE FILES — Final Investigation Debrief & Psychological Observation Engine
 *
 * Strictly enforces:
 * - Canonical truth is used INTERNALLY ONLY for factual evaluation, never dumped
 *   as a narrative walkthrough or theory-vs-truth spoiler section.
 * - Unvisited hidden clues are NOT spoiled so replay value stays intact.
 * - Zero invented scores, statistics, personality diagnoses, or IQ claims.
 * - Genuine traceable psychological literature clearly distinguished from
 *   individual behavioral interpretation.
 */

function inspectTextMarkers(text) {
  const lower = String(text || "").toLowerCase();
  return {
    evidenceRefs: /\b(evd-\d+|library|gallery|conservation|crate|b-04|provenance|certificate|bookend|runner|medical|window|correspondence|draft|watch|register|nadia|elena|marcus|richard|isabelle|ledger|lint|hardware|victor|priya|daniel|claire|tomas|aurelia|relay|02:18|02:27|02:38|offset|badge|trust|routing|settlement|helvetia|buffer|handshake|token|split|vault)\b/i.test(lower),
    assumptionAck: /\b(assum|presum|suppos|speculat|guess|believe|hypothesis|theory|feeling)\w*/i.test(lower),
    uncertaintyAck: /\b(uncertain|unknown|missing|incomplete|unless|however|although|alternativ|could also|might|possibly|perhaps|cannot prove|not yet|doubt|pending|remains)\w*/i.test(lower),
    contradictionAck: /\b(conflict|contradict|inconsisten|discrepanc|disagree|mismatch|10:15|gap|lie|conceal|evasiv|deflect|mislead|fake|forge|false)\w*/i.test(lower),
    decisiveLanguage: /\b(definitely|certainly|obviously|clearly|must be|undoubtedly|without question|proven|no doubt)\b/i.test(lower)
  };
}

export class ReportEngine {
  constructor(state, storage) {
    this.state = state;
    this.storage = storage;
  }

  generateAndPersistReport(ending, finalJudgement, canonicalTruth) {
    const session = this.state.session;
    const bundle = this.state.getActiveBundle();
    if (!session || !bundle) return null;

    const decisions = session.decisionHistory || [];
    const totalEvidence = bundle.evidence.length;
    const discoveredIds = session.discoveredEvidenceIds || [];
    const discovered = discoveredIds.length;
    const inspected = (session.inspectedEvidenceIds || []).length;
    const interviews = (session.behaviorMetrics.guestsInterviewed || []).length;
    const accusations = (session.behaviorMetrics.accusationsMade || []).length;
    const boardEdges = session.boardState?.edges?.length || 0;
    const contradictionLinks = session.behaviorMetrics.contradictionLinksCreated || 0;
    const hypothesesCount = (session.hypotheses || []).length;
    const revisions = session.behaviorMetrics.hypothesisRevisions || 0;

    const isHeist = bundle.caseData.caseId === "CASE-002";
    const peopleWord = isHeist ? "participants" : "guests";
    const personWord = isHeist ? "participant" : "guest";
    const recordWord = isHeist ? "record" : "exhibit";
    const recordsWord = isHeist ? "records" : "exhibits";
    const areaWord = isHeist ? "sectors" : "rooms";
    const caseCodeLabel = isHeist ? "Case 002" : "Case 001";

    // Internal-only factual checks (never exposed as a full canonical walkthrough)
    const suspectId = finalJudgement.suspectedMurdererId;
    const correctAccusation = suspectId === canonicalTruth.culpritId;
    const declinedAccusation = suspectId === "UNRESOLVED";
    const heldProvenance = discoveredIds.includes(isHeist ? "EVD-209" : "EVD-008");
    const heldExternalCorrob = discoveredIds.includes(isHeist ? "EVD-208" : "EVD-009");
    const heldDraft = discoveredIds.includes(isHeist ? "EVD-211" : "EVD-010");
    const heldGalleryTrace = discoveredIds.includes(isHeist ? "EVD-207" : "EVD-011");
    const heldStorage = discoveredIds.includes(isHeist ? "EVD-210" : "EVD-012");
    const askedKeyTime = isHeist
      ? (session.conversationStates?.["CHR-TOMAS"] || []).includes("Q-TOM-1")
      : (session.conversationStates?.["CHR-ISABELLE"] || []).includes("Q-ISA-1");
    const askedIsabelleTime = askedKeyTime;
    const coreHits = [heldProvenance, heldExternalCorrob, heldDraft, heldGalleryTrace, heldStorage].filter(Boolean).length;

    const analyzedSteps = [
      ...decisions.map((d, i) => ({
        index: i + 1,
        label: `Step ${i + 1} — ${d.optionLabel}`,
        action: d.optionLabel,
        confidence: d.confidence,
        reasoning: d.reasoning,
        evidenceAvailable: d.availableEvidenceIds.length,
        evidenceIds: [...d.availableEvidenceIds],
        markers: inspectTextMarkers(d.reasoning)
      })),
      {
        index: decisions.length + 1,
        label: `Final Judgement — ${finalJudgement.suspectedMurdererLabel}`,
        action: finalJudgement.suspectedMurdererLabel,
        confidence: finalJudgement.confidence,
        reasoning: finalJudgement.finalReasoning,
        evidenceAvailable: finalJudgement.availableEvidenceIds.length,
        evidenceIds: [...finalJudgement.availableEvidenceIds],
        markers: inspectTextMarkers(finalJudgement.finalReasoning)
      }
    ];

    const firstStep = analyzedSteps[0];
    const finalStep = analyzedSteps[analyzedSteps.length - 1];
    const evRefCount = analyzedSteps.filter((s) => s.markers.evidenceRefs).length;
    const uncAckCount = analyzedSteps.filter((s) => s.markers.uncertaintyAck).length;
    const contAckCount = analyzedSteps.filter((s) => s.markers.contradictionAck).length;
    const assumpAckCount = analyzedSteps.filter((s) => s.markers.assumptionAck).length;

    // ------------------------------------------------------------------
    // 1. Your Final Theory (concise evaluation, NO canonical walkthrough)
    // ------------------------------------------------------------------
    const supported = [];
    const unsupported = [];
    let specificErrorNote = "";

    if (declinedAccusation) {
      supported.push(`Declining to force an attribution avoided blaming an innocent ${personWord} beyond the weight of your current file.`);
      if (coreHits >= 3) {
        unsupported.push("Your file actually contained substantial converging material—meaning restraint here reflects caution about proof standards rather than an empty record.");
      }
    } else if (correctAccusation) {
      if (isHeist) {
        if (heldProvenance) supported.push("Your theory aligns with the suppressed verification exchange found in your operational records (EVD-209).");
        if (heldDraft) supported.push("You accounted for the handwritten nine-minute offset instruction passed outside shared channels (EVD-211).");
        if (heldStorage) supported.push("Your theory is corroborated by the blind offshore beneficiary record inside your file (EVD-210).");
        if (askedKeyTime) supported.push("You checked the gap between Priya's 02:18 UTC window and Tomas's 02:27 UTC execution minute.");
      } else {
        if (heldProvenance) supported.push("Your accusation aligns with documentary concerns found on the provenance record (EVD-008).");
        if (heldDraft) supported.push("You accounted for Adrian's private draft naming who he intended to question after dinner (EVD-010).");
        if (heldStorage) supported.push("Your theory is corroborated by the physical state of the painting inside your discovered records (EVD-012).");
        if (askedIsabelleTime) supported.push("You noted the discrepancy between the curator's stated departure hour and the preliminary medical window (EVD-002).");
      }
      if (coreHits < 3) {
        unsupported.push("Although your conclusion points in the right direction, several corroborating pieces were absent from your file—so the conclusion rested more heavily on inference than independent proof.");
      }
    } else {
      // Specific factual error ONLY (does not reveal the entire sequence or hidden clues)
      const suspectMap = isHeist
        ? {
            "CHR-VICTOR": "Victor Lindemann authored the five-way split design, yet no recovered filing or routing log ties him to a single-beneficiary trust or the nine-minute offset.",
            "CHR-PRIYA": "Priya Nair's technical signature opened the 02:18 UTC window only; she did not hold the beneficiary routing mandate or alter Tomas's launch clock.",
            "CHR-DANIEL": "Daniel Okafor edited his lobby badge timestamp *after* the transfer finished out of panic—never touching the destination routing or external override.",
            "CHR-TOMAS": "Tomas Novak executed at 02:27 UTC based on a handwritten offset slip passed to him privately; he believed the change was authorized."
          }
        : {
            "CHR-ELENA": "Elena Voss concealed personal tension regarding proposed changes to Adrian's will, yet no recovered record ties her to the fatal window or the north-wing hardware.",
            "CHR-MARCUS": "Marcus Voss's defensiveness stemmed from financial strain and a brief earlier visit to the gallery; no physical trace or correspondence ties him to the Private Library confrontation.",
            "CHR-RICHARD": "Richard Hale kept private legal/financial letters quiet to protect himself from exposure, not because those papers connect to the death or the missing canvas.",
            "CHR-NADIA": "Nadia Reed concealed independent research to protect a journalistic source—an interest directly opposed to silencing Adrian Voss."
          };
      specificErrorNote = suspectMap[suspectId] || (isHeist
        ? "Your attribution mistook visible role, technical access, or panicked concealment for controlling the manipulation."
        : "Your accusation conflated personal secrecy with proof of involvement in the fatal incident.");
      unsupported.push(`Naming ${finalJudgement.suspectedMurdererLabel} goes beyond what the recovered ${isHeist ? "operational and communication" : "physical and documentary"} record establishes.`);
      if (evRefCount >= 2) {
        supported.push("Even though the conclusion missed the mark, your written entries did attempt to cite observations from the file rather than guessing blindly.");
      }
    }

    if (supported.length === 0) {
      supported.push("You preserved a documented starting statement and explicit rationale that can be audited against what you actually observed.");
    }
    if (unsupported.length === 0) {
      unsupported.push(
        isHeist
          ? "No major internal contradiction was detected in your closing claim, though external bank clearing audits outside this night's file still bound absolute certainty."
          : "No major internal contradiction was detected in your closing claim, though pending forensic verification (e.g., full autopsy transfer testing) still bounds absolute certainty."
      );
    }

    const finalTheory = {
      submittedSuspect: finalJudgement.suspectedMurdererLabel,
      submittedMotive: finalJudgement.primaryMotive,
      submittedConfidence: finalJudgement.confidence,
      submittedReasoning: finalJudgement.finalReasoning,
      supported,
      unsupported,
      specificErrorNote,
      assumptionsOpen:
        assumpAckCount > 0
          ? "You explicitly identified assumptions in your notes. Keep separating inferred motives from facts directly established by corroborated records."
          : `Several claims inside your closing rationale rest on unstated assumptions about why a ${personWord} behaved defensively or withheld detail.`,
      evidenceEstablishesConclusion:
        correctAccusation && coreHits >= 3
          ? (isHeist
              ? "Largely yes—your collected logs and messages provide converging support, leaving only external clearing-house audits outside this file."
              : "Largely yes—your collected records provide converging support, leaving only formal external forensics outside the scope of this evening's packet.")
          : declinedAccusation
            ? "You treated the evidence as insufficient for a firm accusation—an honest standard when corroborating links feel incomplete."
            : "Not conclusively. Based on what was actually inside your file at submission, the gap between suspicion and corroborating proof remained significant.",
      alternativesAdequatelyConsidered:
        uncAckCount >= 2 || declinedAccusation
          ? "Yes—your written reasoning repeatedly acknowledged alternative explanations or missing pieces before closing."
          : "Limited. Testing at least one strong rival explanation for each suspicious behavior helps prevent mistaking an unrelated secret for control or guilt."
    };

    // ------------------------------------------------------------------
    // 3. The Logic Behind Your Decisions (context = ONLY evidence at submission time)
    // ------------------------------------------------------------------
    const decisionLogic = analyzedSteps.map((st) => {
      const notes = [];
      if (st.markers.evidenceRefs) {
        notes.push(`Grounded in specific ${recordsWord} among the ${st.evidenceAvailable} available at that moment.`);
      } else {
        notes.push(`Relied mainly on general impressions despite having ${st.evidenceAvailable} ${recordsWord} available to cite.`);
      }
      if (st.markers.uncertaintyAck) notes.push("Explicitly left room for uncertainty or competing explanations.");
      if (st.markers.contradictionAck) notes.push("Engaged directly with a conflict, discrepancy, or evasive statement.");
      if (st.markers.decisiveLanguage && st.evidenceAvailable < 9) {
        notes.push(`Used decisive wording even though several ${areaWord} remained unexamined at that point.`);
      }
      return {
        label: st.label,
        confidence: st.confidence,
        evidenceAvailable: st.evidenceAvailable,
        notes
      };
    });

    // ------------------------------------------------------------------
    // 4. Psychological Concepts Explained (case-specific emphasis!)
    // ------------------------------------------------------------------
    const concepts = [];

    if (isHeist) {
      concepts.push({
        name: "Theory of Mind & Asymmetric Beliefs",
        meaning: "The capacity to model what other people know, believe, and assume—distinct from what *you* know (Premack & Woodruff, 1978, Behavioral and Brain Sciences).",
        observed: `You interviewed ${interviews} of 5 participants and tracked ${discovered} of ${totalEvidence} operational records.`,
        excerpt: finalJudgement.misleadingAccounts || finalStep.reasoning,
        impact: "Every participant inside Helvetia ClearBank acted logically relative to their own incomplete message set. Separating what someone *believed* from what actually occurred reveals how control operated without physical force.",
        counterpoint: "In a high-stakes group failure, genuine miscommunication and deliberate compartmentalization often look identical from the outside.",
        practice: "Map what each participant knew *before* asking who lied—errors caused by missing messages differ sharply from strategic deception."
      });

      concepts.push({
        name: "Game Theory, Trust & Strategic Defection",
        meaning: "When a group depends on mutual cooperation without direct verification, a single actor holding information asymmetry can defect unilaterally while appearing cooperative (Axelrod, 1984, The Evolution of Cooperation).",
        observed: `You named ${finalJudgement.suspectedMurdererLabel} at ${finalJudgement.confidence}% certainty after ${decisions.length} interim strategic decision(s).`,
        excerpt: firstStep?.reasoning || finalStep.reasoning,
        impact: "Strict compartmentalization felt like sensible security hygiene to the team—yet simultaneously removed the mutual cross-checks that prevent private defection.",
        counterpoint: "Confidence in a structured plan does not always reflect naivety; specialists often rely on trusted intermediaries to manage coordination overhead.",
        practice: "Whenever one participant serves as the sole bridge between otherwise siloed roles, test their incentives before assuming neutrality."
      });

      concepts.push({
        name: "Attribution Bias & Strategic Deception",
        meaning: "The tendency to attribute nervous, defensive, or visibly anomalous behavior to guilt or malice rather than situational pressure (Ross, 1977, Advances in Experimental Social Psychology).",
        observed: `You made ${accusations} direct confrontation(s) and logged ${revisions} working-theory revision(s).`,
        excerpt: finalStep.reasoning,
        impact: "In this operation, panicked post-event concealment (such as an altered lobby timestamp) attracts immediate scrutiny—often pulling focus away from calm, poised control.",
        counterpoint: "Calmness alone never proves manipulation either; corroborating records remain essential to separate demeanor from intent.",
        practice: "Compare *timing* of concealment: did an action enable the outcome beforehand, or attempt to reduce exposure afterward?"
      });

      concepts.push({
        name: "Confidence Calibration & Cognitive Flexibility",
        meaning: "Calibration examines how closely stated certainty tracks corroborating evidence (Lichtenstein, Fischhoff, & Phillips, 1982). Cognitive flexibility reflects updating interpretations when new records emerge.",
        observed: `Certainty shifted from ${firstStep?.confidence ?? "—"}% to ${finalStep.confidence ?? "—"}% while holding ${discovered}/${totalEvidence} records.`,
        excerpt: finalStep.reasoning,
        impact: finalJudgement.confidence >= 80 && !correctAccusation
          ? "High certainty paired with an uncorroborated conclusion reflects locking onto one coherent story ahead of the relay logs."
          : "Measured certainty kept appropriate room for missing logs and unverified channels.",
        counterpoint: "Some players treat certainty sliders as narrative commitment rather than probability estimates.",
        practice: "Ask what single message or timestamp would dismantle your favored theory before setting final confidence."
      });
    } else if (!correctAccusation && !declinedAccusation) {
      concepts.push({
        name: "Confirmation Bias & Hypothesis Persistence",
        meaning: "The tendency to favor information confirming an initial expectation while underweighting disconfirming clues (Nickerson, 1998, Review of General Psychology).",
        observed: `You focused early on ${decisions.map((d) => `"${d.optionLabel}"`).join(" → ")} and ultimately named ${finalJudgement.suspectedMurdererLabel}.`,
        excerpt: firstStep?.reasoning || "",
        impact: "In an estate where innocent guests hide real personal secrets, an early suspicion readily reframes ordinary defensiveness as corroboration.",
        counterpoint: "A single case cannot prove a lasting personal bias; time pressure and salience also explain why a defensive suspect draws focus.",
        practice: "Before committing to a suspect, write the single strongest fact that argues *against* them—and investigate that lead first."
      });
    }

    if (!isHeist) {
      concepts.push({
        name: "Anchoring & Belief Revision",
        meaning: "Early statements or estimates often act as mental anchors from which later adjustments fall short (Tversky & Kahneman, 1974, Science).",
        observed: `Certainty shifted from ${firstStep?.confidence ?? "—"}% at your first entry to ${finalStep.confidence ?? "—"}% at Final Judgement. You logged ${hypothesesCount} working theory/theories and ${revisions} revision(s).`,
        excerpt: finalStep.reasoning,
        impact: "Initial intake summaries and early timestamps frame how subsequent disclosures feel—making it harder to recalibrate once a narrative locks into place.",
        counterpoint: "Holding steady certainty can reflect well-calibrated consistency just as easily as anchoring, depending on what new facts appeared.",
        practice: "Re-evaluate every early statement against fresh physical timelines independently of how convincing it sounded the first time."
      });

      concepts.push({
        name: "Source Monitoring & Attribution",
        meaning: "Distinguishing the *content* of a claim from the reliability, memory limits, and incentives of the *source* behind it (Johnson, Hashtroudi, & Lindsay, 1993, Psychological Bulletin).",
        observed: `You interviewed ${interviews} of 5 guests, initiated ${accusations} direct confrontation(s), and inspected ${inspected} of ${totalEvidence} exhibits closely.`,
        excerpt: finalJudgement.misleadingAccounts || finalJudgement.finalReasoning,
        impact: "All five guests withheld something private. Separating self-protective silence from deliberate fabrication depends on corroborating claims against independent records rather than demeanor alone.",
        counterpoint: "Healthy skepticism in a murder investigation naturally elevates suspicion toward guarded answers.",
        practice: "Ask of every secret: does concealing this protect someone from embarrassment, or specifically from being linked to the crime?"
      });

      concepts.push({
        name: "Confidence Calibration & Cognitive Closure",
        meaning: "Calibration tracks how well stated certainty reflects actual evidence strength (Lichtenstein, Fischhoff, & Phillips, 1982). Cognitive closure reflects preference for a settled answer over sustained ambiguity (Webster & Kruglanski, 1994, Journal of Personality and Social Psychology).",
        observed: `You closed at ${finalJudgement.confidence}% certainty with ${discovered} of ${totalEvidence} exhibits collected.`,
        excerpt: finalStep.reasoning,
        impact: finalJudgement.confidence >= 80 && !correctAccusation
          ? "Pairing high closing certainty with an uncorroborated conclusion reflects reaching for closure faster than the record could sustain."
          : declinedAccusation
            ? "Declining to force an accusation resisted premature closure when the case felt incomplete."
            : "Measured certainty kept appropriate distance between strong suspicion and proven fact.",
        counterpoint: "Some investigators treat confidence sliders as commitment intensity rather than literal probability.",
        practice: "Before setting final certainty, name one piece of pending evidence that could still alter your conclusion."
      });
    }

    // ------------------------------------------------------------------
    // 5. Connections You Made and Missed (NO spoiling unvisited clues!)
    // ------------------------------------------------------------------
    const connectionsMade = [];
    if (boardEdges > 0) connectionsMade.push(`Mapped ${boardEdges} explicit relationship(s) on the Evidence Board (${contradictionLinks} marked as contradictions).`);
    if (interviews >= 3) connectionsMade.push(`Cross-referenced accounts across ${interviews} ${personWord} interviews.`);
    if (isHeist) {
      if (heldProvenance) connectionsMade.push("Connected the stalled five-way split to a suppressed verification thread (EVD-209).");
      if (heldGalleryTrace) connectionsMade.push("Noted the post-event timing of Daniel's badge edit versus the actual transfer window (EVD-207).");
      if (heldDraft) connectionsMade.push("Identified the handwritten nine-minute offset note passed outside shared channels (EVD-211).");
      if (askedKeyTime) connectionsMade.push("Compared Priya's 02:18 UTC window against Tomas's 02:27 UTC execution minute.");
    } else {
      if (heldProvenance) connectionsMade.push("Connected the missing painting inquiry to irregularities inside its provenance documentation.");
      if (heldGalleryTrace) connectionsMade.push("Noted that the physical gallery mount pointed away from a panicked break-in.");
      if (heldDraft) connectionsMade.push("Distinguished Adrian's private correspondence from unrelated household secrets.");
      if (askedIsabelleTime) connectionsMade.push("Checked a claimed departure time against the preliminary medical window.");
    }
    if (connectionsMade.length === 0) connectionsMade.push("Relied primarily on initial briefing records without building extensive cross-file connections.");

    const connectionsMissed = [];
    if (interviews < 5) connectionsMissed.push(`${5 - interviews} ${personWord} account(s) remained uninterviewed—leaving potential cross-checks untested.`);
    if (boardEdges === 0) connectionsMissed.push("No structured links were drawn on the Evidence Board to separate facts from assumptions.");
    if (isHeist) {
      if (!heldProvenance || !heldDraft) connectionsMissed.push("Key communication and offset records inside accessible operational areas went unexamined.");
      if (!heldGalleryTrace) connectionsMissed.push("Audit of the settlement vault badge timestamps remained incomplete.");
      if (!askedKeyTime) connectionsMissed.push("Not every participant's execution or launch timestamp was checked against the 02:18 UTC window.");
      if (!heldStorage || !heldExternalCorrob) {
        connectionsMissed.push("At least one corroborating link between relay logs and beneficiary filings remained undiscovered—preserving room for deeper discovery on replay.");
      }
    } else {
      if (!heldProvenance || !heldDraft) connectionsMissed.push("Key documentary leads inside the accessible estate rooms went unexamined.");
      if (!heldGalleryTrace) connectionsMissed.push("Close physical examination of the north-wing gallery remained incomplete.");
      if (!askedIsabelleTime) connectionsMissed.push("Not every guest's claimed last-seen timestamp was probed against the medical window.");
      if (!heldStorage || !heldExternalCorrob) {
        connectionsMissed.push("At least one corroborating link between records and physical access remained undiscovered—preserving room for deeper discovery on replay.");
      }
    }
    if (connectionsMissed.length === 0) {
      connectionsMissed.push(`You established a remarkably thorough web of connections across the ${areaWord}, ${recordsWord}, and interviews.`);
    }

    // ------------------------------------------------------------------
    // 6. Strengths & 7. Opportunities to Improve
    // ------------------------------------------------------------------
    const strengths = [];
    if (evRefCount >= 2) strengths.push("Consistently tied written reasoning to concrete records rather than vague intuition.");
    if (uncAckCount >= 1) strengths.push("Acknowledged ambiguity and alternative interpretations inside your written notes.");
    if (interviews >= 4) strengths.push(`Broadly surveyed ${interviews} of 5 ${peopleWord} before forming your closing view.`);
    if (revisions > 0) strengths.push("Demonstrated willingness to revise working theories as perspective shifted.");
    if (boardEdges > 0) strengths.push("Used the Evidence Board to externalize relationships spatially.");
    if (declinedAccusation) strengths.push(`Resisted blaming an innocent ${personWord} without sufficient corroboration.`);
    if (strengths.length === 0) strengths.push("Completed the full record with verbatim reasoning preserved for reflection.");

    const improvements = [];
    if (interviews < 5) improvements.push(`Interview every available ${personWord} before closing—even those who initially appear peripheral.`);
    if (evRefCount < analyzedSteps.length) improvements.push(`Cite specific ${recordsWord} or timestamps inside every reasoning entry to test whether claims truly hold up.`);
    if (assumpAckCount === 0) improvements.push("Explicitly name one assumption you are making at each major step.");
    if (contradictionLinks === 0) improvements.push("Tag conflicting statements directly as Contradictions on the Evidence Board so tensions stay visible.");
    if (revisions === 0) improvements.push("Use Working Theories to record initial impressions early and revisit them as new records emerge.");
    if (improvements.length === 0) improvements.push("On future cases, keep testing whether confidence stays calibrated when multiple accounts sound equally persuasive.");

    // ------------------------------------------------------------------
    // 8. Final Investigator Assessment (non-diagnostic, preserves replay value)
    // ------------------------------------------------------------------
    let assessmentHeadline = "";
    let assessmentBody = "";
    if (correctAccusation && coreHits >= 3) {
      assessmentHeadline = "Disciplined & Well-Corroborated Inquiry";
      assessmentBody = isHeist
        ? "You paired an accurate attribution with concrete logs and visible reasoning. Even where external clearing-house audits remain beyond one night's file, your method respected the gap between suspicion and proof."
        : "You paired an accurate conclusion with concrete records and visible reasoning. Even where formal external forensics remain beyond a single night's packet, your method respected the gap between suspicion and proof.";
    } else if (correctAccusation) {
      assessmentHeadline = "Accurate Conclusion, Incomplete Foundation";
      assessmentBody = `You reached the right name, yet important parts of the underlying record remained outside your file. In real investigations, arriving at the right ${personWord} without corroboration leaves a fragile case—replaying to test every ${isHeist ? "location" : "room"} and interview will show how differently that proof reads.`;
    } else if (declinedAccusation) {
      assessmentHeadline = "Measured Restraint Under Uncertainty";
      assessmentBody = `You chose not to accuse someone on grounds that felt insufficient. That discipline avoids false blame—though if you replay, pushing deeper into unexamined ${areaWord} and presenting documents during interviews may give you the foundation you were missing.`;
    } else {
      assessmentHeadline = isHeist
        ? "Thoughtful Effort Diverted by Asymmetric Information"
        : "Thoughtful Effort Diverted by Competing Secrets";
      assessmentBody = isHeist
        ? "Your conclusion diverged from the actual record, highlighting how easily visible technical access or panicked concealment pulls attention away from calm control over channels. Reviewing your Reasoning Journey above shows exactly where evidence stopped and assumption took over. Unexamined sectors, logs, and interview paths remain open if you choose to replay."
        : "Your conclusion diverged from the actual record, highlighting how easily real non-murder secrets pull attention in the wrong direction. Reviewing your Reasoning Journey above shows exactly where evidence stopped and assumption took over. Unexamined rooms, documents, and interview paths remain open if you choose to replay.";
    }

    const report = {
      reportId: `RPT-${Date.now().toString(36).toUpperCase()}`,
      caseId: bundle.caseData.caseId,
      caseTitle: bundle.caseData.title,
      generatedAt: new Date().toISOString(),
      endingId: ending.id,
      endingCode: ending.code,
      endingLabel: ending.title,
      endingSubtitle: ending.subtitle,
      debriefVersion: 2,
      summary: {
        discoveredEvidence: discovered,
        totalEvidence,
        inspectedEvidence: inspected,
        interviewsCompleted: interviews,
        boardConnections: boardEdges,
        closingConfidence: finalJudgement.confidence
      },
      // Internal structured archive kept for potential future deeper analysis
      structuredReasoningArchive: analyzedSteps,
      debriefSections: {
        finalTheory,
        reasoningJourney: analyzedSteps,
        decisionLogic,
        psychologicalConcepts: concepts,
        connections: { made: connectionsMade, missed: connectionsMissed },
        strengths,
        improvements,
        finalAssessment: {
          headline: assessmentHeadline,
          body: assessmentBody,
          note: `Replaying ${caseCodeLabel} preserves this report in your Archive while letting you explore missed ${areaWord}, ${recordsWord}, and conversations.`
        }
      },
      disclaimer:
        "This debrief evaluates your recorded investigative process and written reasoning—not a diagnosis, personality type, or measure of intelligence. It deliberately avoids retelling the complete hidden mystery so replay value remains intact."
    };

    this.storage.saveReport(report);
    this.state.ui.activeReport = report;
    return report;
  }
}
