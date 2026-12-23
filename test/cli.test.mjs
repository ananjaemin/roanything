import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { main } from "../src/cli.mjs";
import { render } from "../src/report.mjs";
import { scan } from "../src/safety.mjs";
import { judge } from "../src/sim.mjs";

test("safety rules find risky code and keep line numbers", () => {
	assert.deepEqual(scan("src/server/a.luau", "--[[\nloadstring(x)\n]]\nrequire(123)"), [
		"src/server/a.luau:4: require by asset id runs code that someone else can change",
	]);
	assert.equal(scan("src/client/a.luau", 'game:GetService("DataStoreService")').length, 1);
	assert.equal(scan("src/server/a.luau", 'game:GetService("DataStoreService")').length, 0);
	assert.equal(scan("src/shared/a.luau", 'local url = "http://a--b" loadstring(url)').length, 1);
});

test("client arguments must be unknown", () => {
	const line = (args) => `remote.OnServerEvent:Connect(function(${args}) end)`;
	assert.equal(scan("src/server/a.luau", line("player, x: number")).length, 1);
	assert.equal(scan("src/server/a.luau", line("player: Player, x: unknown, y: number")).length, 1);
	assert.equal(scan("src/server/a.luau", line("player: Player, x: unknown")).length, 0);
	assert.equal(scan("src/server/a.luau", line("player, x")).length, 0);
	assert.equal(scan("src/server/a.luau", line("player: Player")).length, 0);
});

test("sim verdicts", () => {
	const bot = { stalled: 0, winRate: 0.5, low: 0.4, high: 0.6 };
	assert.equal(judge(bot), "ok");
	assert.equal(judge({ ...bot, winRate: 0.3 }), "too hard");
	assert.equal(judge({ ...bot, winRate: 0.7 }), "too easy");
	assert.match(judge({ ...bot, stalled: 2 }), /never ended/);
});

test("report escapes text and marks missing and old results", () => {
	const check = { ok: true, fingerprint: "old", at: "now", steps: [{ step: "<b>", ok: true, output: "" }] };
	const html = render("game", { check }, "new", ".");
	assert.match(html, /Out of date/);
	assert.match(html, /Not run/);
	assert.ok(!html.includes("Passed: <b>"));
});

test("init makes a project and refuses a folder in use", async () => {
	const base = mkdtempSync(join(tmpdir(), "roblox-anything-"));
	try {
		const target = join(base, "my-game");
		assert.equal(await main(["init", target]), 0);
		assert.equal(JSON.parse(readFileSync(join(target, "default.project.json"), "utf8")).name, "my-game");
		for (const file of [".gitignore", ".claude/skills/roblox-anything/SKILL.md", ".agents/skills/roblox-anything/SKILL.md"]) {
			assert.ok(existsSync(join(target, file)), file);
		}
		assert.equal(await main(["init", target]), 1);
	} finally {
		rmSync(base, { recursive: true, force: true });
	}
});

test("unknown commands fail", async () => {
	assert.equal(await main(["toString"]), 2);
});
