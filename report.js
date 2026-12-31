import { readFileSync } from "node:fs";
const esc = (s) =>
  String(s ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
function size(bytes) {
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1048576) return (bytes / 1024).toFixed(1) + " KiB";
  return (bytes / 1048576).toFixed(1) + " MiB";
}
export function summary(report) {
  const lines = [
    "ArtifactLens · " +
      report.uploads.length +
      " upload(s) · " +
      size(report.bytes) +
      " uncompressed",
  ];
  for (const u of report.uploads) {
    lines.push(
      "",
      "  " +
        u.id +
        " / " +
        u.name +
        " · " +
        (u.incomplete ? "INCOMPLETE" : "root " + u.root),
    );
    for (const msg of u.warnings) lines.push("  ! " + msg);
    for (const r of u.rows)
      lines.push(
        "  " +
          r.status.padEnd(10) +
          " " +
          (r.source || "—") +
          " → " +
          (r.member || "—") +
          " · " +
          (r.status === "Included" ? size(r.size) : r.reason),
      );
  }
  lines.push(
    "",
    Object.entries(report.counts)
      .map(([s, n]) => n + " " + s.toLowerCase())
      .join(" · "),
  );
  return lines.map((l) => l.replace(/[\u0000-\u001f\u007f]/g, " ")).join("\n");
}
function section(u) {
  const emptyArchive =
    !u.rows.some((r) => r.status === "Included") &&
    u.rows.some((r) => r.status === "Hidden" || r.status === "Excluded");
  const items = u.rows
    .map(
      (r) =>
        '<tr data-status="' +
        r.status +
        '"><td><span class="pill ' +
        r.status +
        '">' +
        r.status +
        "</span></td><td><code>" +
        esc(r.source || "—") +
        "</code></td><td><code>" +
        esc(r.member || "—") +
        "</code></td><td>" +
        esc(r.reason) +
        "</td><td>" +
        (r.status === "Missing" ? "—" : size(r.size)) +
        "</td></tr>",
    )
    .join("");
  const facts = u.incomplete
    ? "Preview incomplete"
    : (u.archive ? "Archive root · " + u.root : "Individual file") +
      "   /   " +
      size(u.bytes);
  return (
    '<article><div class="head"><div><small>' +
    esc(u.id) +
    " &nbsp; / &nbsp; " +
    esc(u.uses) +
    (u.conditional ? " · conditional" : "") +
    "</small><h2>" +
    esc(u.name) +
    '</h2></div><div class="facts">' +
    esc(facts) +
    "</div></div>" +
    u.warnings.map((w) => '<p class="warning">' + esc(w) + "</p>").join("") +
    (u.patterns
      ? "<details><summary>Upload rules</summary><pre>" +
        esc(u.patterns.join("\n")) +
        "</pre>Include hidden files · " +
        u.hidden +
        "</details>"
      : "") +
    (items
      ? '<div class="scroll"><table><thead><tr><th>Status</th><th>Workspace path</th><th>Artifact path</th><th>Reason</th><th>Size</th></tr></thead><tbody>' +
        items +
        "</tbody></table></div>"
      : "") +
    '<p class="empty" ' +
    (items ? "hidden" : "") +
    (emptyArchive ? " data-empty-archive" : "") +
    ">" +
    (items
      ? "No matches for this filter."
      : u.incomplete
        ? "Resolve the warning to preview this upload."
        : "No matching files.") +
    "</p></article>"
  );
}
export function dashboard(report) {
  const read = (file) => readFileSync(new URL(file, import.meta.url), "utf8");
  const buttons = Object.entries(report.counts)
    .map(
      ([label, n]) =>
        '<button class="metric ' +
        label +
        '" data-filter="' +
        label +
        '" aria-pressed="false"><i></i>' +
        label +
        "<b>" +
        n +
        "</b></button>",
    )
    .join("");
  const status = report.incomplete
    ? "Incomplete preview"
    : report.failed
      ? "Action required"
      : report.uploads.some((u) => u.warnings.length)
        ? "Review warnings"
        : "Preview complete";
  const values = {
    style: read("style.css"),
    script: read("view.js"),
    buttons,
    status,
    size: size(report.bytes),
    sections: report.uploads.map(section).join(""),
  };
  return read("dashboard.html").replace(/@@(\w+)@@/g, (_, k) => values[k]);
}
