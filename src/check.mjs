import { mkdirSync, readFileSync } from "node:fs";
import { relative } from "node:path";
import { listFiles, openProject, run, saveResult } from "./project.mjs";
import { scan } from "./safety.mjs";
import { ensureTools } from "./tools.mjs";

export async function check(args) {
	const { root, name } = openProject();
	const tools = await ensureTools();
	const call = (tool, ...rest) => run(tools[tool], rest, root);
	const tests = listFiles(root, "tests", /\.luau$/).map((file) => relative(root, file).replaceAll("\\", "/"));

	const steps = {
		format: () => call("stylua", ...(args.includes("--fix") ? [] : ["--check"]), "src"),
		lint: () => call("selene", "src"),
		types: () => {
			const map = call("rojo", "sourcemap", "default.project.json", "-o", "sourcemap.json");
			if (!map.ok) return map;
			return call("luau-lsp", "analyze", `--definitions=${tools.types}`, "--sourcemap=sourcemap.json", "--base-luaurc=.luaurc", "src");
		},
		safety: () => {
			const problems = listFiles(root, "src", /\.luau?$/).flatMap((file) =>
				scan(relative(root, file).replaceAll("\\", "/"), readFileSync(file, "utf8")),
			);
			return { ok: problems.length === 0, output: problems.join("\n") };
		},
		tests: () => {
			if (tests.length === 0) return { ok: false, output: "No tests/*.luau files" };
			const results = tests.map((file) => call("lune", "run", file));
			return { ok: results.every((result) => result.ok), output: results.map((result) => result.output).join("\n") };
		},
		build: () => {
			mkdirSync("build", { recursive: true });
			return call("rojo", "build", "default.project.json", "-o", `build/${name}.rbxl`);
		},
	};

	// Every step runs even after a failure, so one run shows everything there is to fix.
	const results = [];
	for (const [step, action] of Object.entries(steps)) {
		const { ok, output } = action();
		results.push({ step, ok, output: output.slice(0, 20000) });
		console.log(`${ok ? "ok  " : "FAIL"} ${step}`);
		if (!ok) console.log(output.replace(/^/gm, "     "));
	}
	const ok = results.every((result) => result.ok);
	saveResult(root, "check", { ok, steps: results });
	console.log(ok ? `\nAll checks passed: build/${name}.rbxl` : "\nCheck failed");
	return ok;
}
