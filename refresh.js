import {readFileSync, writeFileSync} from "node:fs";
import {preview} from "./lens.js";
import {dashboard} from "./report.js";
const workflow=readFileSync("example/release.yml","utf8")
process.chdir("example")
const html=dashboard(await preview(workflow,{require:[".well-known/probe.txt"]}))
for(const path of ["../ArtifactLens.html","../docs/demo.html"])writeFileSync(path,html)
