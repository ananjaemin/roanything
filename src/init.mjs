import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { PACKAGE, parse } from "./project.mjs";

export async function init(args) {
	const [folder] = parse(args, {}, 1).words;
	if (!folder) throw new Error("Usage: roblox-anything init <folder>");
	const target = resolve(folder);
	if (existsSync(target) && readdirSync(target).length > 0) throw new Error(`Folder is not empty: ${target}`);
	mkdirSync(target, { recursive: true });
	cpSync(join(PACKAGE, "template"), target, { recursive: true });
	// npm leaves .gitignore out of packages, so the template stores it without the dot.
	renameSync(join(target, "gitignore"), join(target, ".gitignore"));

	const project = join(target, "default.project.json");
	const data = JSON.parse(readFileSync(project, "utf8"));
	data.name = basename(target);
	writeFileSync(project, `${JSON.stringify(data, null, "\t")}\n`);

	// Claude Code reads .claude/skills, Codex and others read .agents/skills.
	for (const folder of [".claude", ".agents"]) {
		cpSync(join(PACKAGE, "skills"), join(target, folder, "skills"), { recursive: true });
	}
	console.log(`Created ${target}

Next:
  cd ${folder}
  roblox-anything check
  roblox-anything sim

Then open the folder in your coding agent and say what game you want.`);
	return true;
}
