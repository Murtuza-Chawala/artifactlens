# File selection checks

I ran ArtifactLens against three installed package folders. For each folder I excluded source maps and independently walked the same directory with Node's recursive readdir. The complete sorted member list and uncompressed byte total agreed for each package.

| Package folder | Included | Excluded | Bytes | Preview ms |
| --- | ---: | ---: | ---: | ---: |
| jsdom/lib | 759 | 0 | 7,020,344 | 1,305 |
| yaml/dist | 153 | 0 | 395,157 | 184 |
| minimatch/dist | 20 | 18 | 284,809 | 54 |

Run `npm ci` then `node benchmark.js`. Timings are one local run on Linux, Node 24, excluding startup and the reference walk. Filesystem and package versions affect results.

## Hosted check

[GitHub Actions run 52921388792](https://github.com/ontaraai1207/artifactlens/actions/runs/52921388792) uploaded the sample website, downloaded the result and compared its members with the local prediction. Both contained exactly index.html and assets/theme.css. The map and hidden probe were omitted.

The test suite also checks 70 selection and root cases. Those fixtures cover common path rules, not every runner and workflow combination. To replay the Chromium dashboard test, run `npx playwright install chromium` then `npm run browser`.
