// Client bundle.
//
// Inside Muse, bundling is owned by the space SDK (@hatch/space-sdk).
// In a standalone checkout that package is absent, so fall back to a
// plain Bun.build with the same entry/output layout. The standalone
// output is only for previewing the UI: server actions (storage + AI)
// exist only inside a Muse Space.
import { cp, mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

let buildClient = null;
try {
  ({ buildClient } = await import("@hatch/space-sdk/build"));
} catch {
  buildClient = null;
}

if (buildClient) {
  await buildClient();
} else {
  const here = dirname(fileURLToPath(import.meta.url));
  const outdir = join(here, "dist");
  await mkdir(outdir, { recursive: true });
  const result = await Bun.build({
    entrypoints: [join(here, "src/main.tsx")],
    outdir,
    target: "browser",
    minify: true,
    naming: "main.[ext]",
  });
  if (!result.success) {
    for (const log of result.logs) console.error(log);
    process.exit(1);
  }
  const html = await readFile(join(here, "index.html"), "utf8");
  await writeFile(
    join(outdir, "index.html"),
    html
      .replace("./src/main.tsx", "./main.js")
      .replace("</head>", '    <link rel="stylesheet" href="./main.css" />\n  </head>'),
  );
  console.log("standalone client built to client/dist (preview only)");
}
