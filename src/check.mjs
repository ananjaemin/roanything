import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fingerprint, openProject, parse, projectFiles, run, runLuau, saveResult, uncheckedPaths } from "./project.mjs";
import { scan } from "./safety.mjs";
import { ensureTools } from "./tools.mjs";

export async function check(args) {
	const { options } = parse(args, { fix: "flag" });
	const { root, name } = openProject();
	const tools = await ensureTools();
	const call = (tool, ...rest) => run(tools[tool], rest, root);
	const luau = projectFiles(root).filter((file) => /\.luau?$/.test(file));
	const outside = uncheckedPaths(root);

	// Twice: stylua can want one more change in its own first output.
	if (options.fix) for (let pass = 0; pass < 2; pass++) call("stylua", "src");
	const tested = fingerprint(root, "check");

	const steps = {
		format: () => call("stylua", "--check", "src"),
		lint: () => call("selene", "src"),
		types: () => {
			const map = call("rojo", "sourcemap", "default.project.json", "-o", "sourcemap.json");
			if (!map.ok) return map;
			const types = call("luau-lsp", "analyze", `--definitions=${tools.types}`, "--sourcemap=sourcemap.json", "--base-luaurc=.luaurc", "src");
			return { ...types, output: types.output.replace(/^\[(INFO|WARN)\].*\r?\n?/gm, "") };
		},
		safety: () => {
			const inGame = luau.filter((file) => ["src", ...outside].some((path) => file === path || file.startsWith(`${path}/`)));
			const problems = scan(inGame.map((path) => ({ path, source: readFileSync(join(root, path), "utf8") })));
			return { ok: problems.length === 0, output: problems.join("\n") };
		},
		tests: () => {
			const tests = luau.filter((file) => /^tests\/[^/]+\.luau$/.test(file)).map((file) => file.slice(6, -5));
			if (tests.length === 0) return { ok: false, output: "No tests/*.luau files" };
			return runLuau(tools, root, "tests", tests, 120);
		},
		build: () => {
			mkdirSync(join(root, "build"), { recursive: true });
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
	const notes = outside.map((path) => `${path} is in the game, but only the safety rules look at it, not lint or types`);
	const files = projectFiles(root);
	for (const file of files.filter((path) => /^tests\/.*\/.*\.luau$/.test(path))) notes.push(`${file} was not run: only files directly in tests/ are`);
	for (const file of files.filter((path) => /\.rbxmx?$/.test(path))) notes.push(`${file} may contain scripts, which nothing here looks at`);
	for (const note of notes) console.log(`note ${note}`);
	const ok = results.every((result) => result.ok);
	saveResult(root, "check", tested, { ok, steps: results, notes });
	console.log(ok ? `\nAll checks passed: build/${name}.rbxl` : "\nCheck failed");
	return ok;
}
