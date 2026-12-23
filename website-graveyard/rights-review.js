/**
 * Rights-review gate for archive candidates.
 * Metadata only: this module never downloads, republishes, or indexes page content.
 */
function isHttpUrl(value) {
  try {
    const url = new URL(value);
    return (url.protocol === "https:" || url.protocol === "http:") &&
      !url.username && !url.password;
  } catch {
    return false;
  }
}

export function reviewArchiveCandidate(candidate) {
  if (!candidate || typeof candidate !== "object") {
    return { status: "rejected", reasons: ["Candidate metadata is required."] };
  }

  const reasons = [];
  if (!isHttpUrl(candidate.original_url)) reasons.push("A valid public HTTP(S) original_url is required.");
  if (!isHttpUrl(candidate.snapshot_url)) reasons.push("A valid public HTTP(S) snapshot_url is required.");
  if (typeof candidate.source !== "string" || !candidate.source.trim()) {
    reasons.push("Archive source provenance is required.");
  }
  if (typeof candidate.captured_at !== "string" ||
      Number.isNaN(Date.parse(candidate.captured_at))) {
    reasons.push("A valid capture timestamp is required.");
  }
  if (reasons.length) return { status: "rejected", reasons };

  const rightsVerified = candidate.rights_status === "verified" &&
    (isHttpUrl(candidate.license_url) || candidate.permission_reference);
  if (!rightsVerified) {
    return {
      status: "held",
      reasons: ["License evidence or explicit permission has not been verified."]
    };
  }
  if (candidate.personal_data_detected === true) {
    return {
      status: "held",
      reasons: ["Privacy review is required before any reuse."]
    };
  }
  if (candidate.attribution_required === true &&
      !(typeof candidate.attribution === "string" && candidate.attribution.trim())) {
    return {
      status: "held",
      reasons: ["Required attribution is missing."]
    };
  }
  if (candidate.review_status !== "approved") {
    return {
      status: "held",
      reasons: ["A human reviewer must approve the candidate before publication."]
    };
  }

  return { status: "eligible_for_manual_import", reasons: [] };
}
