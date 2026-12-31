/**
 * THE PSYCHE FILES — Multi-Case Narrative & Briefing Data Loader
 * Loads exactly the cases declared in manifest.json (CASE-001 & CASE-002)
 * plus both contextual tutorials (Investigator's & Operational Briefings).
 */

import { validateCaseBundle } from "./data-validator.js";

async function fetchJson(path) {
  const response = await fetch(path, { cache: "no-cache" });
  if (!response.ok) {
    throw new Error(`Failed to load ${path} (HTTP ${response.status})`);
  }
  return response.json();
}

export class DataLoader {
  async loadAll() {
    const manifest = await fetchJson("./data/manifest.json");
    const entries = manifest.cases || [];
    if (entries.length === 0) {
      throw new Error("Manifest defines no cases.");
    }

    const [catalogData, investigatorTutorial, operationalTutorial] = await Promise.all([
      fetchJson(`./${entries[0].catalogPath.replace(/^\.\//, "")}`),
      fetchJson("./data/tutorial/briefing.json"),
      fetchJson("./data/tutorial/operational-briefing.json")
    ]);

    const caseBundles = {};
    await Promise.all(
      entries.map(async (entry) => {
        const [caseData, characterData, evidenceData] = await Promise.all([
          fetchJson(`./${entry.casePath.replace(/^\.\//, "")}`),
          fetchJson(`./${entry.charactersPath.replace(/^\.\//, "")}`),
          fetchJson(`./${entry.evidencePath.replace(/^\.\//, "")}`)
        ]);
        const validation = validateCaseBundle(caseData, characterData, evidenceData);
        if (!validation.valid) {
          console.error(`[DataValidator:${entry.id}] Errors:`, validation.errors);
        }
        caseBundles[caseData.caseId] = {
          caseData,
          tutorialKey: entry.tutorialKey || "investigator",
          characters: characterData.characters || [],
          evidence: evidenceData.evidence || [],
          locations: evidenceData.locations || [],
          validation
        };
      })
    );

    return {
      manifest,
      tutorials: {
        investigator: investigatorTutorial,
        operational: operationalTutorial
      },
      tutorial: investigatorTutorial,
      catalog: catalogData.catalog || [],
      caseBundles
    };
  }
}
