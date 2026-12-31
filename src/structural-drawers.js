/**
 * Read-only Alabaster drawers for Structural CAD metadata on household-mcp-3d.
 *
 * Security boundary:
 * - Authenticated `/3d/view/<id>`: full material legend, expandable lint findings,
 *   linked `/maker/view/<id>` takeoff paths, and share controls.
 * - Public share `/s/<token>`: stripped-down read-only subset ONLY — zero private
 *   `/3d` or `/maker/view/<id>` links, zero create/revoke controls, strict headers.
 */

export const SHARE_SECURITY_HEADERS = {
  "Cache-Control": "no-store",
  "X-Robots-Tag": "noindex, nofollow",
  "Referrer-Policy": "no-referrer",
};

function esc(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export async function loadStructuralContext(db, modelId) {
  const [{ results: members = [] }, lint, takeoff] = await Promise.all([
    db.prepare("SELECT role, nominal, material, qty FROM structural_members WHERE model_id = ?").bind(modelId).all(),
    db
      .prepare("SELECT * FROM structural_lint_reports WHERE model_id = ? ORDER BY checked_at DESC LIMIT 1")
      .bind(modelId)
      .first(),
    db
      .prepare("SELECT * FROM structural_takeoffs WHERE model_id = ? ORDER BY created_at DESC LIMIT 1")
      .bind(modelId)
      .first(),
  ]);

  return { members, lint, takeoff };
}

export function renderStructuralDrawers({ members = [], lint = null, takeoff = null }, { isPublicShare = false } = {}) {
  const materials = Array.from(new Set(members.map((m) => m.material))).sort();
  const findings = lint ? JSON.parse(lint.findings_json || "[]") : [];
  const summary = takeoff ? JSON.parse(takeoff.summary_json || "{}") : null;
  const makerRuns = takeoff ? JSON.parse(takeoff.maker_runs_json || "[]") : [];

  const legendHtml = materials.length
    ? `<ul>${materials.map((mat) => `<li><code>${esc(mat)}</code></li>`).join("")}</ul>`
    : "<p>No material metadata recorded.</p>";

  const lintHtml = lint
    ? `<p>${esc(lint.code_basis)}: ${lint.error_count} error · ${lint.warn_count} warn · ${lint.info_count} info</p>` +
      (isPublicShare
        ? `<ul>${findings.map((f) => `<li><code>${esc(f.code_tag)}</code> — ${esc(f.severity)}</li>`).join("")}</ul>`
        : `<ul>${findings
            .map(
              (f) =>
                `<li><strong>${esc(f.code_tag)}</strong> (${esc(f.severity)}): ${esc(f.measured)} vs ${esc(f.required)} — ${esc(f.remediation)}</li>`
            )
            .join("")}</ul>`)
    : "<p>No structural lint report attached.</p>";

  const takeoffHtml = summary
    ? `<p>Slab: ${esc(summary.slab_yd3_exact)} yd³ exact (${esc(summary.slab_yd3_with_waste)} yd³ w/ waste)</p>` +
      (isPublicShare
        ? ""
        : makerRuns.length
          ? `<ul>${makerRuns.map((id) => `<li><code>/maker/view/${esc(id)}</code></li>`).join("")}</ul>`
          : "")
    : "<p>No linked takeoff attached.</p>";

  return `
<section class="structural-drawers" data-surface="${isPublicShare ? "public-share" : "authenticated"}">
  <details open>
    <summary>Material legend</summary>
    ${legendHtml}
  </details>
  <details>
    <summary>IRC / IBC pre-check</summary>
    ${lintHtml}
  </details>
  <details>
    <summary>Linked takeoff</summary>
    ${takeoffHtml}
  </details>
</section>`.trim();
}
