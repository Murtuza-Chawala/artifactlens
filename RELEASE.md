Thanks to @ihprokinguni2042-crypto for distinguishing an empty archive from a search with no matches.

ArtifactLens now includes an installable CLI package, a short example task and direct links to share feedback or pick up a first contribution. The feedback link opens a public GitHub form. It sends no report data automatically.

Install the command in a project with Node 22.14+ and npm. This downloads the versioned package directly from GitHub Releases.

~~~sh
npm install --save-dev https://github.com/ontaraai1207/artifactlens/releases/download/v1.0.1/artifactlens-1.0.1.tgz
npx --no-install artifact-lens --help
~~~

Preview GitHub Actions uploads on a local build. Download **ArtifactLens-Demo.html** to explore a sample report. For the CLI, download the source archive, run `npm ci` with Node 22.14+ and try `npm run demo`. Includes strict required-file checks and warnings about duplicate and computed artifact names. Dynamic path expressions still need manual review.

[Explore the project](https://ontaraai1207.github.io/artifactlens/) · [Benchmark methods and results](https://github.com/ontaraai1207/artifactlens/blob/v1.0.1/BENCHMARKS.md)
