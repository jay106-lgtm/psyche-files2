/**
 * THE PSYCHE FILES — Comprehensive Narrative Data Integrity Validator
 * Validates scenes, destinations, evidence dependencies, locations, hotspots,
 * character interview prerequisites, duplicate IDs, and canonical references.
 */

export function validateCaseBundle(caseData, characterData, evidenceData) {
  const errors = [];
  const warnings = [];

  if (!caseData || !Array.isArray(caseData.scenes)) {
    return {
      valid: false,
      errors: ["Case bundle missing valid scenes array."],
      warnings,
      stats: { scenes: 0, characters: 0, evidence: 0, locations: 0, decisions: 0, options: 0 }
    };
  }

  const sceneIds = new Set();
  const characterIds = new Set();
  const evidenceIds = new Set();
  const locationIds = new Set();
  const hotspotIds = new Set();
  const decisionIds = new Set();
  const optionIds = new Set();
  const questionIds = new Set();

  // Characters & duplicate IDs
  for (const ch of characterData?.characters || []) {
    if (!ch.id) {
      errors.push("Character entry missing id field.");
      continue;
    }
    if (characterIds.has(ch.id)) errors.push(`Duplicate character id: ${ch.id}`);
    characterIds.add(ch.id);
  }

  // Locations & hotspots
  for (const loc of evidenceData?.locations || []) {
    if (!loc.id) {
      errors.push("Location entry missing id field.");
      continue;
    }
    if (locationIds.has(loc.id)) errors.push(`Duplicate location id: ${loc.id}`);
    locationIds.add(loc.id);
    for (const hs of loc.hotspots || []) {
      if (hotspotIds.has(hs.id)) errors.push(`Duplicate hotspot id: ${hs.id}`);
      hotspotIds.add(hs.id);
    }
  }

  // Evidence IDs
  for (const ev of evidenceData?.evidence || []) {
    if (!ev.id) {
      errors.push("Evidence entry missing id field.");
      continue;
    }
    if (evidenceIds.has(ev.id)) errors.push(`Duplicate evidence id: ${ev.id}`);
    evidenceIds.add(ev.id);
  }

  // Validate evidence cross-references
  for (const ev of evidenceData?.evidence || []) {
    for (const locId of ev.relatedLocations || []) {
      if (!locationIds.has(locId)) errors.push(`Evidence ${ev.id} invalid relatedLocation: ${locId}`);
    }
    for (const chId of ev.relatedCharacters || []) {
      if (!characterIds.has(chId)) errors.push(`Evidence ${ev.id} invalid relatedCharacter: ${chId}`);
    }
    for (const relEv of ev.relatedEvidence || []) {
      if (!evidenceIds.has(relEv)) errors.push(`Evidence ${ev.id} invalid relatedEvidence: ${relEv}`);
    }
  }

  // Validate location hotspot unlocks
  for (const loc of evidenceData?.locations || []) {
    for (const hs of loc.hotspots || []) {
      if (hs.unlocksEvidence && !evidenceIds.has(hs.unlocksEvidence)) {
        errors.push(`Hotspot ${hs.id} references missing evidence: ${hs.unlocksEvidence}`);
      }
      if (hs.unlocksLocation && !locationIds.has(hs.unlocksLocation)) {
        errors.push(`Hotspot ${hs.id} references missing location: ${hs.unlocksLocation}`);
      }
    }
  }

  // Validate character relationships, unlockable notes, and interview questions
  for (const ch of characterData?.characters || []) {
    for (const rel of ch.relationships || []) {
      if (!characterIds.has(rel.targetId)) {
        errors.push(`Character ${ch.id} invalid relationship targetId: ${rel.targetId}`);
      }
    }
    for (const note of ch.unlockableNotes || []) {
      for (const reqEv of note.requiredEvidence || []) {
        if (!evidenceIds.has(reqEv)) errors.push(`Character note ${note.id} references missing evidence: ${reqEv}`);
      }
    }
    for (const q of ch.questions || []) {
      if (questionIds.has(q.id)) errors.push(`Duplicate question id: ${q.id}`);
      questionIds.add(q.id);
      if (q.requiresEvidence && !evidenceIds.has(q.requiresEvidence)) {
        errors.push(`Question ${q.id} (${ch.id}) requires missing evidence: ${q.requiresEvidence}`);
      }
      if (q.unlocksEvidence && !evidenceIds.has(q.unlocksEvidence)) {
        errors.push(`Question ${q.id} (${ch.id}) unlocks missing evidence: ${q.unlocksEvidence}`);
      }
    }
  }

  // Validate canonical truth references
  if (caseData.canonicalTruth) {
    if (!characterIds.has(caseData.canonicalTruth.culpritId)) {
      errors.push(`canonicalTruth.culpritId invalid: ${caseData.canonicalTruth.culpritId}`);
    }
    for (const evId of caseData.canonicalTruth.corroboratingEvidenceIds || []) {
      if (!evidenceIds.has(evId)) errors.push(`canonicalTruth corroborating evidence missing: ${evId}`);
    }
  }

  // Scenes
  for (const scn of caseData.scenes) {
    if (!scn.id) {
      errors.push("Scene entry missing id field.");
      continue;
    }
    if (sceneIds.has(scn.id)) errors.push(`Duplicate scene id: ${scn.id}`);
    sceneIds.add(scn.id);
  }
  if (!caseData.entrySceneId || !sceneIds.has(caseData.entrySceneId)) {
    errors.push(`Invalid entrySceneId: ${caseData.entrySceneId}`);
  }

  let decisionCount = 0;
  let optionCount = 0;

  for (const scn of caseData.scenes) {
    if (scn.locationId && !locationIds.has(scn.locationId)) {
      errors.push(`Scene ${scn.id} invalid locationId: ${scn.locationId}`);
    }
    if (scn.speakerId && !characterIds.has(scn.speakerId)) {
      errors.push(`Scene ${scn.id} invalid speakerId: ${scn.speakerId}`);
    }
    for (const evId of scn.autoUnlockEvidence || []) {
      if (!evidenceIds.has(evId)) errors.push(`Scene ${scn.id} missing autoUnlockEvidence: ${evId}`);
    }
    for (const v of scn.dialogueVariants || []) {
      for (const reqEv of v.requiredEvidence || []) {
        if (!evidenceIds.has(reqEv)) errors.push(`Scene ${scn.id} dialogueVariant missing evidence: ${reqEv}`);
      }
    }
    if (scn.nextSceneId && !sceneIds.has(scn.nextSceneId)) {
      errors.push(`Scene ${scn.id} invalid nextSceneId: ${scn.nextSceneId}`);
    }

    if (scn.decision) {
      decisionCount += 1;
      const dec = scn.decision;
      if (decisionIds.has(dec.id)) errors.push(`Duplicate decision id: ${dec.id}`);
      decisionIds.add(dec.id);

      for (const opt of dec.options || []) {
        optionCount += 1;
        if (optionIds.has(opt.id)) errors.push(`Duplicate option id: ${opt.id}`);
        optionIds.add(opt.id);
        if (!opt.nextSceneId || !sceneIds.has(opt.nextSceneId)) {
          errors.push(`Option ${opt.id} invalid nextSceneId: ${opt.nextSceneId}`);
        }
      }
    } else if (!scn.nextSceneId && !scn.isEnding && !scn.openJudgementOnContinue) {
      warnings.push(`Scene ${scn.id} has no continuation or ending marker.`);
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    stats: {
      scenes: sceneIds.size,
      characters: characterIds.size,
      evidence: evidenceIds.size,
      locations: locationIds.size,
      hotspots: hotspotIds.size,
      questions: questionIds.size,
      decisions: decisionCount,
      options: optionCount
    }
  };
}
