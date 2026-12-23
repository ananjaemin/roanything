import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fingerprint, loadResult, openProject, OUT } from "./project.mjs";

const escape = (text) => String(text).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const percent = (value) => `${Math.round(value * 100)}%`;

const body = {
	check: (result) =>
		result.steps
			.map((step) => `<li class="${step.ok ? "ok" : "bad"}">${step.ok ? "Passed" : "Failed"}: ${escape(step.step)}${step.ok ? "" : `<pre>${escape(step.output)}</pre>`}</li>`)
			.join(""),
	sim: (result) =>
		result.error
			? `<pre>${escape(result.error)}</pre>`
			: `<p>${result.games} games per bot</p><table><tr><th>Bot</th><th>Wins</th><th>Wanted</th><th>Average length</th><th>Result</th></tr>${result.bots
					.map((bot) => `<tr><td>${escape(bot.name)}</td><td>${percent(bot.winRate)}</td><td>${percent(bot.low)} to ${percent(bot.high)}</td><td>${bot.seconds.toFixed(0)}s</td><td class="${bot.verdict === "ok" ? "ok" : "bad"}">${escape(bot.verdict)}</td></tr>`)
					.join("")}</table>`,
	play: (result, root) =>
		result.scenarios
			.map((s) => `<h3 class="${s.ok ? "ok" : "bad"}">${s.ok ? "Passed" : "Failed"}: ${escape(s.name)}</h3>${s.problems.map((p) => `<pre>${escape(p)}</pre>`).join("")}<ol>${s.log.map((l) => `<li>${escape(l)}</li>`).join("")}</ol>`)
			.join("") +
		result.shots
			.filter((shot) => existsSync(join(root, OUT, "shots", shot.file)))
			.map((shot) => {
				const type = shot.file.endsWith(".png") ? "png" : "jpeg";
				const data = readFileSync(join(root, OUT, "shots", shot.file)).toString("base64");
				return `<figure><img alt="${escape(shot.name)}" src="data:image/${type};base64,${data}"><figcaption>${escape(shot.name)}</figcaption></figure>`;
			})
			.join(""),
};
const titles = { check: "Code checks", sim: "Difficulty", play: "Playtest in Roblox Studio" };

export function render(name, results, current, root) {
	const sections = Object.keys(titles).map((kind) => {
		const result = results[kind];
		if (!result) return `<section><h2>${titles[kind]}</h2><p class="bad">Not run</p></section>`;
		const old = result.fingerprint !== current;
		const state = old ? "Out of date: the game changed after this run" : result.ok ? "Passed" : "Failed";
		return `<section><h2>${titles[kind]}</h2><p class="${result.ok && !old ? "ok" : "bad"}"><b>${state}</b> · ${escape(result.at)}</p>${body[kind](result, root)}</section>`;
	});
	return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>${escape(name)} report</title>
<style>:root{color-scheme:light dark}body{font:16px/1.5 system-ui,sans-serif;max-width:860px;margin:2rem auto;padding:0 1rem}
table{border-collapse:collapse}td,th{padding:.3rem .9rem .3rem 0;text-align:left}pre{white-space:pre-wrap;overflow-wrap:anywhere;font-size:.85rem}
.ok{color:light-dark(#17692f,#7fd69a)}.bad{color:light-dark(#a3261d,#ff9d94)}figure{margin:1.5rem 0}img{max-width:100%}section{margin:2.5rem 0}</style>
<h1>${escape(name)}</h1>${sections.join("\n")}
<section><h2>Still needs a person</h2><ul><li>Is it fun? Do people start another round without being asked?</li><li>Does it work by touch on a real phone?</li><li>Is it different enough from existing games?</li></ul></section></html>`;
}

export async function report() {
	const { root, name } = openProject();
	const results = Object.fromEntries(Object.keys(titles).map((kind) => [kind, loadResult(root, kind)]));
	const file = join(root, OUT, "report.html");
	writeFileSync(file, render(name, results, fingerprint(root), root));
	console.log(`Report: ${file}`);
	return true;
}
