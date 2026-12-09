import { spawnSync } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath, URL } from "node:url";
import openapiTS, { astToString } from "openapi-typescript";

const backend = fileURLToPath(new URL("../../backend", import.meta.url));
const output = fileURLToPath(new URL("../src/api/generated.ts", import.meta.url));
const result = spawnSync("uv", ["run", "python", "-m", "scripts.export_openapi"], {
  cwd: backend,
  encoding: "utf8",
  shell: false,
});
if (result.status !== 0) {
  process.stderr.write(result.stderr || "OpenAPI export failed.\n");
  process.exit(1);
}
const schema = JSON.parse(result.stdout);
const content = astToString(await openapiTS(schema));
if (process.argv.includes("--check")) {
  const saved = await readFile(output, "utf8").catch(() => "");
  if (saved !== content) {
    process.stderr.write("API types are outdated. Run npm run api:generate.\n");
    process.exit(1);
  }
} else {
  await writeFile(output, content);
}
