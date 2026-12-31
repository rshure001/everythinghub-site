#!/usr/bin/env node
/**
 * Narrowly scoped Vercel project-domain cleanup for Everything Hub.
 *
 * Safety:
 * - Targets only the two approved Everything Hub hostnames.
 * - Targets only the retired homepage project ID below.
 * - Defaults to a read-only preview. Pass --execute to delete.
 * - Reads the Vercel token from VERCEL_TOKEN; never embeds credentials.
 * - Does not change DNS, aliases, deployments, or any other project.
 *
 * Usage:
 *   VERCEL_TOKEN=... node scripts/remove-stale-everythinghub-domains.mjs
 *   VERCEL_TOKEN=... node scripts/remove-stale-everythinghub-domains.mjs --execute
 */

const TEAM_ID = "team_3E0pRg3pj5JUhlTORUhNFjVT";
const OLD_PROJECT_ID = "prj_cbClZyDtkrdJrcTZrqkPvbfLPazg";
const ALLOWED_DOMAINS = Object.freeze([
  "everythinghub.ink",
  "www.everythinghub.ink",
]);
const API_BASE = "https://api.vercel.com";
const execute = process.argv.includes("--execute");
const token = process.env.VERCEL_TOKEN;

if (!token) {
  console.error("Missing VERCEL_TOKEN. Set it in the environment; do not put it in source control.");
  process.exit(2);
}

async function request(method, domain) {
  const path = `/v9/projects/${OLD_PROJECT_ID}/domains/${encodeURIComponent(domain)}?teamId=${encodeURIComponent(TEAM_ID)}`;
  const response = await fetch(API_BASE + path, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/json",
    },
  });
  const bodyText = await response.text();
  let body;
  try { body = bodyText ? JSON.parse(bodyText) : null; }
  catch { body = bodyText; }
  return { status: response.status, ok: response.ok, body };
}

for (const domain of ALLOWED_DOMAINS) {
  if (!ALLOWED_DOMAINS.includes(domain)) throw new Error("Refusing an unapproved domain.");

  const before = await request("GET", domain);
  if (before.status === 404) {
    console.log(`Already absent from old project: ${domain}`);
    continue;
  }
  if (!before.ok) {
    console.error(`Preflight failed for ${domain} (HTTP ${before.status}). No deletion attempted for this domain.`);
    console.error(before.body);
    process.exitCode = 1;
    continue;
  }

  const attachedProject = before.body?.projectId ?? before.body?.project?.id;
  if (attachedProject && attachedProject !== OLD_PROJECT_ID) {
    console.error(`Safety stop: ${domain} is attached to unexpected project ${attachedProject}.`);
    process.exitCode = 1;
    continue;
  }

  if (!execute) {
    console.log(`DRY RUN: would remove ${domain} from old project ${OLD_PROJECT_ID}; no changes made.`);
    continue;
  }

  const removed = await request("DELETE", domain);
  if (!removed.ok && removed.status !== 404) {
    console.error(`Removal failed for ${domain} (HTTP ${removed.status}).`);
    console.error(removed.body);
    process.exitCode = 1;
    continue;
  }

  const after = await request("GET", domain);
  if (after.status === 404) {
    console.log(`VERIFIED REMOVED: ${domain} is no longer attached to the old project.`);
  } else {
    console.error(`Removal not verified for ${domain}; follow-up GET returned HTTP ${after.status}.`);
    console.error(after.body);
    process.exitCode = 1;
  }
}
