import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fingerprint, loadResult, openProject, OUT, parse } from "./project.mjs";
import { interval, percent } from "./sim.mjs";

const escape = (text) => String(text).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const mark = (ok) => (ok ? "ok" : "bad");
const list = (items) => items.map((item) => `<li>${escape(item)}</li>`).join("");

const body = {
	check: (result) =>
		`<ul>${result.steps
			.map((step) => `<li class="${mark(step.ok)}">${step.ok ? "Passed" : "Failed"}: ${escape(step.step)}${step.ok ? "" : `<pre>${escape(step.output)}</pre>`}</li>`)
			.join("")}${list(result.notes)}</ul>`,
	sim: (result) =>
		result.error
			? `<pre>${escape(result.error)}</pre>`
			: `<table><tr><th>Bot</th><th>Games</th><th>Wins</th><th>Likely</th><th>Wanted</th><th>Average length</th><th>Result</th></tr>${result.bots
					.map((bot) => {
						const likely = interval(bot.wins, bot.games).map(percent).join(" to ");
						return `<tr><td>${escape(bot.name)}</td><td>${bot.games}</td><td>${percent(bot.wins / bot.games)}</td><td>${likely}</td><td>${percent(bot.low)} to ${percent(bot.high)}</td><td>${bot.seconds.toFixed(0)}s</td><td class="${mark(bot.verdict === "ok")}">${escape(bot.verdict)}</td></tr>`;
					})
					.join("")}</table>${result.fresh ? "<p>Fresh rounds that were not used while tuning.</p>" : ""}`,
	play: (result, root) =>
		result.scenarios
			.map(
				(s) => `<h3 class="${mark(s.ok)}">${s.ok ? "Passed" : "Failed"}: ${escape(s.name)}</h3>${s.problems.map((p) => `<pre>${escape(p)}</pre>`).join("")}
<details${s.ok ? "" : " open"}><summary>${s.log.length} steps</summary><ol>${list(s.log)}</ol></details>${s.warnings.length > 0 ? `<p>Warnings</p><ul>${list(s.warnings)}</ul>` : ""}`,
			)
			.join("") +
		`<div class="shots">${result.shots
			.filter((shot) => existsSync(join(root, OUT, "shots", shot.file)))
			.map((shot) => {
				const type = shot.file.endsWith(".png") ? "png" : "jpeg";
				const data = readFileSync(join(root, OUT, "shots", shot.file)).toString("base64");
				return `<figure><img alt="${escape(shot.name)}" src="data:image/${type};base64,${data}"><figcaption>${escape(shot.name)}</figcaption></figure>`;
			})
			.join("")}</div>`,
};
const titles = { check: "Code checks", sim: "Difficulty", play: "Playtest in Roblox Studio" };

export function stateOf(result, current) {
	if (!result) return { ok: false, text: "Not run" };
	if (result.fingerprint !== current) return { ok: false, text: "Out of date: the game changed after this run" };
	if (!result.ok) return { ok: false, text: "Failed" };
	if (result.skipped?.length > 0) return { ok: false, text: `Partly run. Left out: ${result.skipped.join(", ")}` };
	return { ok: true, text: "Passed" };
}

// current: the fingerprint of the files as they are now, for each kind of result
export function render(name, results, current, root) {
	const sections = Object.keys(titles).map((kind) => {
		const result = results[kind];
		const state = stateOf(result, current[kind]);
		return `<section><h2>${titles[kind]}</h2><p class="${mark(state.ok)}"><b>${escape(state.text)}</b></p>${result ? `${body[kind](result, root)}<p><small>Run at ${escape(result.at)}</small></p>` : ""}</section>`;
	});
	return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>${escape(name)} report</title>
<style>:root{color-scheme:light dark}body{font:16px/1.5 system-ui,sans-serif;max-width:1000px;margin:2rem auto;padding:0 1.5rem}
table{border-collapse:collapse}td,th{padding:.3rem 1rem .3rem 0;text-align:left}pre{white-space:pre-wrap;overflow-wrap:anywhere;font-size:.85rem}
.ok{color:light-dark(#17692f,#7fd69a)}.bad{color:light-dark(#a3261d,#ff9d94)}section{margin:2.5rem 0}
.shots{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:1.5rem;margin-top:1.5rem}figure{margin:0}img{max-width:100%;max-height:420px}</style>
<h1>${escape(name)}</h1>${sections.join("\n")}
<section><h2>Still needs a person</h2><ul><li>Is it fun? Do people start another round without being asked?</li><li>How does it feel on a real phone?</li><li>Is it different enough from existing games?</li></ul></section></html>`;
}

export async function report(args) {
	parse(args, {});
	const { root, name } = openProject();
	const current = Object.fromEntries(Object.keys(titles).map((kind) => [kind, fingerprint(root, kind)]));
	const results = Object.fromEntries(Object.keys(titles).map((kind) => [kind, loadResult(root, kind)]));
	const file = join(root, OUT, "report.html");
	writeFileSync(file, render(name, results, current, root));
	const states = Object.keys(titles).map((kind) => ({ kind, ...stateOf(results[kind], current[kind]) }));
	for (const { kind, ok, text } of states) console.log(`${ok ? "ok  " : "FAIL"} ${kind}: ${text}`);
	console.log(`Report: ${file}`);
	return states.every((state) => state.ok);
}
