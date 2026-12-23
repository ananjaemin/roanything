import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

export const OUT = ".roblox-anything";
export const PACKAGE = join(dirname(fileURLToPath(import.meta.url)), "..");
export const VERSION = JSON.parse(readFileSync(join(PACKAGE, "package.json"), "utf8")).version;

export function openProject() {
	const root = process.cwd();
	if (!existsSync(join(root, "default.project.json"))) {
		throw new Error("No default.project.json here. Go to a project folder or run: roblox-anything init <folder>");
	}
	mkdirSync(join(root, OUT, "results"), { recursive: true });
	const { name } = JSON.parse(readFileSync(join(root, "default.project.json"), "utf8"));
	return { root, name: String(name ?? "game").replace(/[^\w-]+/g, "-") };
}

const SKIP = new Set(["build", "node_modules", "sourcemap.json"]);

// Every project file as a path with forward slashes. Leaves out hidden, built and installed files.
export function projectFiles(root, folder = "") {
	const base = join(root, folder);
	if (!existsSync(base)) return [];
	return readdirSync(base, { withFileTypes: true })
		.filter((entry) => !(folder === "" && SKIP.has(entry.name)) && (!entry.name.startsWith(".") || entry.name === ".luaurc"))
		.flatMap((entry) => {
			const path = folder ? `${folder}/${entry.name}` : entry.name;
			return entry.isDirectory() ? projectFiles(root, path) : [path];
		})
		.sort();
}

// What each command does not look at. A new playtest does not make the difficulty results old.
const UNUSED = {
	check: /^(play|sim)\/|\.md$/,
	sim: /^(play|tests|src\/client)\/|\.md$/,
	play: /^(sim|tests)\/|\.md$/,
};

// Changes whenever the files behind a result or this tool change, so a report can tell old results from current ones.
export function fingerprint(root, kind) {
	const hash = createHash("sha256");
	const add = (folder, files) => {
		for (const file of files) hash.update(file).update("\0").update(readFileSync(join(folder, file))).update("\0");
	};
	add(join(PACKAGE, "src"), projectFiles(join(PACKAGE, "src")));
	add(root, projectFiles(root).filter((path) => !UNUSED[kind].test(path)));
	return hash.digest("hex").slice(0, 16);
}

// "tested" is the fingerprint from before the run: an edit made during the run must not look tested.
export function saveResult(root, kind, tested, result) {
	const data = { ...result, at: new Date().toISOString(), fingerprint: tested };
	writeFileSync(join(root, OUT, "results", `${kind}.json`), JSON.stringify(data, null, "\t"));
	if (fingerprint(root, kind) !== tested) console.log("Files changed during this run, so the result is already out of date.");
}

export function loadResult(root, kind) {
	const file = join(root, OUT, "results", `${kind}.json`);
	return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : null;
}

export function run(command, args, cwd, seconds = 300) {
	const done = spawnSync(command, args, {
		cwd,
		encoding: "utf8",
		maxBuffer: 64 * 1024 * 1024,
		windowsHide: true,
		timeout: seconds * 1000,
		killSignal: "SIGKILL",
	});
	let output = `${done.stdout ?? ""}${done.stderr ?? ""}`.trim();
	if (done.error?.code === "ETIMEDOUT") output = `Stopped after ${seconds}s. Is there an endless loop?\n${output}`;
	else if (done.error) output = `${done.error.message}\n${output}`;
	return { ok: done.status === 0 && !done.error, output };
}

// Copies one of our Luau runners into the project, because Lune resolves requires from the file's own place.
export function runLuau(tools, root, name, args, seconds) {
	writeFileSync(join(root, OUT, `${name}.luau`), readFileSync(join(PACKAGE, "src", "luau", `${name}.luau`)));
	return run(tools.lune, ["run", `${OUT}/${name}.luau`, ...args], root, seconds);
}

// Reads "--name value" and "--flag" options. Anything unexpected is an error, not silence.
export function parse(args, allowed, maxWords = 0) {
	const options = {};
	const words = [];
	for (let i = 0; i < args.length; i++) {
		if (!args[i].startsWith("--")) {
			words.push(args[i]);
			continue;
		}
		const name = args[i].slice(2);
		if (!Object.hasOwn(allowed, name)) throw new Error(`Unknown option: ${args[i]}`);
		if (allowed[name] === "flag") options[name] = true;
		else {
			const value = args[++i];
			if (value === undefined) throw new Error(`${args[i - 1]} needs a value`);
			if (allowed[name] === "number" && !/^[1-9]\d{0,8}$/.test(value)) throw new Error(`--${name} needs a whole number above 0`);
			options[name] = value;
		}
	}
	if (words.length > maxWords) throw new Error(`Did not expect: ${words[maxWords]}`);
	return { options, words };
}

// Folders that Rojo puts in the game but lint and type checks do not cover.
export function uncheckedPaths(root) {
	const paths = [];
	JSON.parse(readFileSync(join(root, "default.project.json"), "utf8"), (key, value) => {
		if (key === "$path") paths.push(relative(root, join(root, value.optional ?? value)).replaceAll("\\", "/"));
		return value;
	});
	return [...new Set(paths)].filter((path) => path !== "src" && !path.startsWith("src/"));
}
