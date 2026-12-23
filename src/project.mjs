import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export const OUT = ".roblox-anything";

export function openProject() {
	const root = process.cwd();
	if (!existsSync(join(root, "default.project.json"))) {
		throw new Error("No default.project.json here. Go to a project folder or run: roblox-anything init <folder>");
	}
	mkdirSync(join(root, OUT, "results"), { recursive: true });
	const { name } = JSON.parse(readFileSync(join(root, "default.project.json"), "utf8"));
	return { root, name: String(name ?? "game").replace(/[^\w-]+/g, "-") };
}

export function listFiles(root, folder, pattern) {
	const base = join(root, folder);
	if (!existsSync(base)) return [];
	return readdirSync(base, { recursive: true, withFileTypes: true })
		.filter((entry) => entry.isFile() && pattern.test(entry.name))
		.map((entry) => join(entry.parentPath, entry.name))
		.sort();
}

// Changes whenever the game changes, so the report can tell old results from current ones.
export function fingerprint(root) {
	const hash = createHash("sha256");
	const files = ["src", "tests", "sim", "play"].flatMap((folder) => listFiles(root, folder, /./));
	for (const file of [join(root, "default.project.json"), ...files]) {
		hash.update(file.slice(root.length)).update("\0").update(readFileSync(file)).update("\0");
	}
	return hash.digest("hex").slice(0, 16);
}

export function saveResult(root, kind, result) {
	const data = { ...result, at: new Date().toISOString(), fingerprint: fingerprint(root) };
	writeFileSync(join(root, OUT, "results", `${kind}.json`), JSON.stringify(data, null, "\t"));
}

export function loadResult(root, kind) {
	const file = join(root, OUT, "results", `${kind}.json`);
	return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : null;
}

export function run(command, args, cwd) {
	const done = spawnSync(command, args, { cwd, encoding: "utf8", maxBuffer: 64 * 1024 * 1024, windowsHide: true });
	const output = `${done.stdout ?? ""}${done.stderr ?? ""}`.trim();
	return { ok: done.status === 0, output: done.error ? `${done.error.message}\n${output}` : output };
}

export function option(args, name) {
	const at = args.indexOf(name);
	return at < 0 ? undefined : args[at + 1];
}
