import { parseDocument } from "yaml";
import { Minimatch } from "minimatch";
import { lstat, readdir } from "node:fs/promises";
import path from "node:path";

const rel = (p) =>
  path.relative(process.cwd(), p).split(path.sep).join("/") || ".";
const inside = (dir, p) => {
  const r = path.relative(dir, p);
  return !path.isAbsolute(r) && r !== ".." && !r.startsWith(".." + path.sep);
};
function common(roots) {
  let parent = roots[0];
  for (const root of roots)
    while (!inside(parent, root)) parent = path.dirname(parent);
  return parent;
}
async function guard(root) {
  if (!inside(process.cwd(), root))
    throw Error("Path outside the selected workspace.");
  let part = process.cwd();
  for (const segment of path.relative(part, root).split(path.sep)) {
    part = path.join(part, segment);
    try {
      if ((await lstat(part)).isSymbolicLink())
        throw Error("A search root crosses a symbolic link.");
    } catch (e) {
      if (e.code === "ENOENT") break;
      throw e;
    }
  }
}
// Keep workspace paths separate from patterns. A folder match also
// selects its descendants. Later rules may restore an earlier exclusion.
function rule(raw) {
  const negative = raw.startsWith("!");
  const pattern = negative ? raw.slice(1).trim() : raw;
  if (pattern.startsWith("!") || pattern.split("/").slice(1).includes("."))
    throw Error("Use a single ! and remove internal ./ segments.");
  const segments = pattern.split("/").filter((s) => s && s !== ".");
  const literal = [];
  for (const s of segments) {
    if (/[*?[]/.test(s)) break;
    literal.push(s);
  }
  const options = {
    dot: true,
    nobrace: true,
    nocase: process.platform === "win32",
    nocomment: true,
    noext: true,
    nonegate: true,
    platform: "linux",
  };
  const match = new Minimatch(segments.join("/"), options);
  return {
    raw,
    negative,
    root: path.resolve(...literal),
    match,
    dirOnly: pattern.endsWith("/") || !segments.length,
    all: !segments.length,
  };
}
async function discover(patterns, hidden) {
  if (patterns.length > 200 || patterns.some((x) => x.length > 2048))
    throw Error("Use at most 200 patterns of up to 2048 characters each.");
  const rules = patterns.map(rule);
  const starts = [
    ...new Set(rules.filter((r) => !r.negative).map((r) => r.root)),
  ];
  const roots = starts.filter(
    (r, i) =>
      !starts.some(
        (other, j) =>
          i !== j && inside(other, r) && (!inside(r, other) || j < i),
      ),
  );
  const paths = new Map(),
    all = new Set(),
    candidates = new Map(),
    reasons = new Map();
  let visited = 0;
  for (const root of roots) {
    await guard(root);
    const todo = [[root, false]];
    while (todo.length) {
      const [file, parentHidden] = todo.pop();
      if (++visited > 100000)
        throw Error("Over 100,000 entries. Narrow the search.");
      let st;
      try {
        st = await lstat(file);
      } catch (e) {
        if (e.code === "ENOENT") continue;
        throw e;
      }
      const name = rel(file),
        dot = parentHidden || path.basename(file).startsWith(".");
      const chunks = name.split("/");
      const ancestors = [];
      for (let i = 1; i < chunks.length; i++)
        ancestors.push(chunks.slice(0, i).join("/"));
      if (st.isDirectory()) {
        const descend =
          name === "." ||
          rules.some(
            (r) =>
              !r.negative &&
              (r.all ||
                r.match.match(name, true) ||
                ancestors.some((x) => r.match.match(x))),
          );
        if (descend)
          for (const child of await readdir(file))
            todo.push([path.join(file, child), dot]);
        continue;
      }
      let candidate = false,
        last;
      for (const r of rules) {
        if (
          r.all ||
          (!r.dirOnly && r.match.match(name)) ||
          ancestors.some((x) => r.match.match(x))
        ) {
          if (!r.negative) candidate = true;
          last = r;
        }
      }
      if (!candidate) continue;
      if (st.isSymbolicLink())
        throw Error(
          "Matched symlink " + name + ". Preview regular files only.",
        );
      if (!st.isFile()) continue;
      candidates.set(file, st.size);
      reasons.set(file, last.raw);
      if (last.negative) continue;
      all.add(file);
      if (hidden || !dot) paths.set(file, st.size);
    }
  }
  return { paths, roots, candidates, all, reasons };
}
function yes(value, defaultValue) {
  if (value == null) return defaultValue;
  if (!/^(true|false)$/i.test(String(value)))
    throw Error("Expected a static true or false input.");
  return String(value).toLowerCase() === "true";
}
function validPath(s) {
  return (
    typeof s === "string" &&
    s.length > 0 &&
    !/^(~|[A-Za-z]:|\/)/.test(s) &&
    !s.includes("\\") &&
    !s.split("/").includes("..") &&
    !s.includes("$" + "{{") &&
    !s.includes("\0")
  );
}
async function scan(step, requirements) {
  const input = step.with || {};
  const patterns =
    typeof input.path === "string"
      ? input.path
          .split(/\r?\n/)
          .map((s) => s.trim())
          .filter((s) => s && !s.startsWith("#"))
      : [];
  if (!patterns.length)
    throw Error("Missing with.path. Use a string or multiline YAML block.");
  if (patterns.some((s) => !validPath(s.replace(/^!+/, "").trim())))
    throw Error(
      "Use static workspace-relative paths with forward slashes. Expressions and parent paths are not expanded.",
    );
  const hidden = yes(input["include-hidden-files"], false),
    archive = yes(input.archive, true);
  const empty = String(input["if-no-files-found"] ?? "warn").toLowerCase();
  if (!["ignore", "warn", "error"].includes(empty))
    throw Error("Unknown if-no-files-found value.");
  const positive = patterns.filter((s) => !s.startsWith("!"));
  if (!positive.length) throw Error("No positive upload paths.");
  const { paths, roots, candidates, all, reasons } = await discover(
    patterns,
    hidden,
  );
  const root =
    roots.length === 1 && paths.size === 1 && paths.has(roots[0])
      ? path.dirname(roots[0])
      : common(roots);
  const rows = [],
    warnings = [],
    seen = new Map();
  let bytes = 0;
  for (const [p, size] of candidates) {
    const source = rel(p);
    const status = paths.has(p)
      ? "Included"
      : all.has(p)
        ? "Hidden"
        : "Excluded";
    const member =
      status === "Included"
        ? archive
          ? path.relative(root, p).split(path.sep).join("/")
          : path.basename(p)
        : null;
    if (member) {
      bytes += size;
      const key = member.toLowerCase();
      if (seen.has(key))
        warnings.push("Case collision: " + seen.get(key) + " and " + member);
      seen.set(key, member);
      if (/[":<>|*?\r\n\\]/.test(member))
        warnings.push("Check unsupported archive characters in " + member);
    }
    rows.push({
      source,
      member,
      status,
      size,
      reason:
        status === "Hidden"
          ? "Skipped by the default dotfile rule"
          : status === "Excluded"
            ? "Excluded by " + reasons.get(p)
            : "Matched " + reasons.get(p),
    });
  }
  const members = new Set(rows.map((x) => x.member));
  for (const name of requirements)
    if (!members.has(name)) {
      const possible = rows.filter(
        (r) => r.source === name || r.source?.endsWith("/" + name),
      );
      const hint = possible.length === 1 ? possible[0] : null;
      rows.push({
        source: hint?.source ?? null,
        member: name,
        status: "Missing",
        size: 0,
        reason: hint?.member
          ? "Stored as " + hint.member
          : hint?.reason || "Required archive path was not selected",
      });
    }
  rows.sort((a, b) =>
    String(a.member || a.source).localeCompare(
      String(b.member || b.source),
      "en",
    ),
  );
  if (!paths.size && empty !== "ignore")
    warnings.push("No files selected. Workflow policy: " + empty + ".");
  if (!archive && paths.size > 1)
    warnings.push("archive: false accepts only one file.");
  return {
    patterns,
    hidden,
    archive,
    root: rel(root),
    rows,
    bytes,
    warnings,
    invalid: (!archive && paths.size > 1) || (!paths.size && empty === "error"),
  };
}
export async function preview(text, { step, require: required = [] } = {}) {
  if (
    required.some(
      (x) => !validPath(x) || x.split("/").some((v) => !v || v === "."),
    )
  )
    throw Error("Require exact relative archive names, e.g. index.html.");
  const doc = parseDocument(text);
  if (doc.errors.length) throw Error("Invalid YAML: " + doc.errors[0].message);
  const data = doc.toJS({ maxAliasCount: 50 });
  const uploads = [];
  for (const [job, config] of Object.entries(data?.jobs || {})) {
    if (!Array.isArray(config?.steps)) continue;
    for (const [i, s] of config.steps.entries()) {
      const id = job + ":" + (i + 1);
      if (!/^actions\/upload-artifact@/i.test(s?.uses) || (step && step !== id))
        continue;
      const name = String(s.with?.name ?? "artifact");
      const base = {
        id,
        name,
        uses: s.uses,
        conditional: !!(s.if != null || config.if != null),
      };
      try {
        if (name.includes("$"+"{{"))base.dynamicName=true;
        const version = s.uses.match(/@v([4-7])(?:\.(\d+)(?:\.\d+)?)?$/i);
        if (!version || (version[1] === "4" && Number(version[2]) < 4))
          throw Error(
            "Use v4.4+ through v7 tags for this model. Other refs need a manual check.",
          );
        if (version[1] !== "7" && s.with?.archive != null)
          throw Error("The archive input is modeled for v7 only.");
        const result=await scan(s,[...new Set(required)])
        if(base.dynamicName)result.warnings.push("Artifact name is dynamic. File paths are previewed independently.")
        uploads.push({...base,...result});
      } catch (e) {
        uploads.push({
          ...base,
          rows: [],
          bytes: 0,
          warnings: [e.message],
          incomplete: true,
        });
      }
    }
  }
  if (!uploads.length)
    throw Error(
      step
        ? "No upload step with ID " + step
        : "No direct actions/upload-artifact steps found.",
    );
  const counts = { Included: 0, Hidden: 0, Excluded: 0, Missing: 0 };
  for (const x of uploads) for (const r of x.rows) counts[r.status]++;
  const names=new Map()
  for(const u of uploads){
    if(u.incomplete||u.dynamicName)continue
    if(names.has(u.name)){
      u.warnings.push("Artifact name also used in "+names.get(u.name)+". Check for conflicting uploads or mutually exclusive conditions.")
    }else names.set(u.name,u.id)
  }
  const incomplete = uploads.some((x) => x.incomplete);
  const failed = !!counts.Missing || uploads.some((x) => x.invalid);
  return {
    schema: 1,
    counts,
    bytes: uploads.reduce((n, x) => n + x.bytes, 0),
    incomplete,
    failed,
    uploads,
  };
}
