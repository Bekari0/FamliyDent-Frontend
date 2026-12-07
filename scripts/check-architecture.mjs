import { readFileSync } from "node:fs";
import { isBuiltin } from "node:module";
import path from "node:path";
import ts from "typescript";

const root = path.resolve(import.meta.dirname, "..");
const absolute = (file) => path.resolve(root, file);
const relative = (file) => path.relative(root, file);
const manifest = (directory) => JSON.parse(readFileSync(absolute(path.join(directory, "package.json")), "utf8"));
const sourceExtensions = [".ts", ".tsx", ".mts", ".cts", ".js", ".mjs", ".cjs"];

function projectOptions(config) {
  const file = absolute(config);
  const { config: contents, error } = ts.readConfigFile(file, ts.sys.readFile);
  if (error) throw new Error(ts.flattenDiagnosticMessageText(error.messageText, "\n"));
  return ts.parseJsonConfigFileContent(contents, ts.sys, path.dirname(file)).options;
}

function sourceFiles(directories) {
  return directories.flatMap(directory =>
    ts.sys.readDirectory(absolute(directory), sourceExtensions, ["**/node_modules/**", "**/dist/**"]).map(path.normalize),
  );
}

const webOptions = projectOptions("tsconfig.json");
const groups = [
  { workspace: ".", options: webOptions, entries: [absolute("vite.config.ts"), ...sourceFiles(["src", "scripts"])] },
  { workspace: "backend", options: projectOptions("backend/tsconfig.json"), entries: sourceFiles(["backend/src", "backend/scripts", "backend/tests"]) },
  { workspace: "packages/contracts", options: webOptions, entries: sourceFiles(["packages/contracts"]) },
  { workspace: ".", options: webOptions, entries: [absolute("playwright.config.ts"), ...sourceFiles(["tests"])], integration: true },
];
const owners = new Map(groups.flatMap(group => group.entries.map(file => [file, group])));
const imports = new Map();
const problems = [];
const isTest = file => /[.](?:test|integration)[.][a-z]+$/.test(file);

for (const group of groups) {
  const pkg = manifest(group.workspace);
  const cache = ts.createModuleResolutionCache(root, ts.sys.realpath, group.options);
  for (const file of group.entries) {
    const browser = relative(file).startsWith("src" + path.sep) && !isTest(file);
    const dependencies = { ...pkg.dependencies, ...(browser ? {} : pkg.devDependencies) };
    const edges = [];
    imports.set(file, edges);
    const { importedFiles } = ts.preProcessFile(readFileSync(file, "utf8"), true, true);
    for (const { fileName: specifier } of importedFiles) {
      const report = message => problems.push(`${relative(file)} imports ${specifier}. ${message}`);
      if (isBuiltin(specifier)) {
        if (browser || group.workspace === "packages/contracts") report("Node built-ins belong in server or build tooling.");
      } else if (specifier.startsWith(".") || specifier.startsWith("@/") || path.isAbsolute(specifier)) {
        const { resolvedModule } = ts.resolveModuleName(specifier, file, group.options, ts.sys, cache);
        if (!resolvedModule) continue; // TypeScript and Vite handle unresolved modules and asset imports.
        const target = path.normalize(resolvedModule.resolvedFileName);
        const owner = owners.get(target);
        if (!owner || (owner.workspace !== group.workspace && !group.integration)) {
          report("Cross-workspace imports must use a declared package export.");
        } else if ((!group.integration && owner.integration) || (!isTest(file) && !group.integration && isTest(target))) {
          report("Application modules must not import tests.");
        } else {
          edges.push(target);
        }
      } else {
        const name = specifier.split("/").slice(0, specifier.startsWith("@") ? 2 : 1).join("/");
        if (name.startsWith("@familydent/") &&
            (name !== "@familydent/contracts" || group.workspace === "packages/contracts")) {
          report("Only applications may depend on the contracts workspace.");
        } else if (!Object.hasOwn(dependencies, name)) {
          report(`Declare ${name} in the owning package.json.`);
        }
      }
    }
  }
}

const active = new Set();
const visited = new Set();
function visit(file) {
  if (active.has(file)) {
    const chain = [...active].slice([...active].indexOf(file)).concat(file);
    problems.push("Circular import: " + chain.map(relative).join(" → "));
    return;
  }
  if (visited.has(file)) return;
  active.add(file);
  for (const target of imports.get(file) ?? []) visit(target);
  active.delete(file);
  visited.add(file);
}

for (const file of imports.keys()) visit(file);

if (problems.length) {
  console.error(problems.join("\n"));
  process.exitCode = 1;
} else {
  console.log(`Checked imports and local cycles in ${imports.size} files.`);
}
