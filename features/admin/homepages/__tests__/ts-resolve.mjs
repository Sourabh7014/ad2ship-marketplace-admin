import { registerHooks } from "node:module";
import { existsSync, readFileSync, statSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";
import ts from "typescript";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");

function resolveFileCandidate(basePath) {
  for (const candidate of [`${basePath}.ts`, `${basePath}.tsx`, basePath]) {
    if (existsSync(candidate) && statSync(candidate).isFile()) {
      return candidate;
    }
  }
  return null;
}

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("@/")) {
      const target = resolveFileCandidate(path.join(rootDir, specifier.slice(2)));
      if (target) {
        return nextResolve(pathToFileURL(target).href, context);
      }
    }
    if (specifier.startsWith("./") || specifier.startsWith("../")) {
      const parentPath = context.parentURL ? fileURLToPath(context.parentURL) : rootDir;
      if (parentPath.includes("node_modules")) {
        return nextResolve(specifier, context);
      }
      const target = resolveFileCandidate(path.resolve(path.dirname(parentPath), specifier));
      if (target) {
        return nextResolve(pathToFileURL(target).href, context);
      }
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url.startsWith("file://") && !url.includes("/node_modules/")) {
      const filePath = fileURLToPath(url);
      if (filePath.endsWith(".ts") || filePath.endsWith(".tsx")) {
        const source = readFileSync(filePath, "utf8");
        const { outputText } = ts.transpileModule(source, {
          fileName: filePath,
          compilerOptions: {
            module: ts.ModuleKind.ESNext,
            target: ts.ScriptTarget.ES2022,
            jsx: ts.JsxEmit.ReactJSX,
            esModuleInterop: true,
          },
        });
        return {
          format: "module",
          source: outputText,
          shortCircuit: true,
        };
      }
    }
    return nextLoad(url, context);
  },
});
