#!/usr/bin/env node
import { buildPulseSnapshot } from "./analytics.mjs";

const snap = await buildPulseSnapshot();
console.log(`=== SolPulse Daily Solana Brief (${snap.generatedAt}) ===\n`);
for (const ins of snap.insights) {
  console.log(`[${ins.tag}] ${ins.headline}\n  ${ins.detail}\n`);
}
console.log("--- Ready-to-Publish X Thread ---\n");
for (const post of snap.threadDraft) {
  console.log(post + "\n---\n");
}
console.log(snap.attribution);

