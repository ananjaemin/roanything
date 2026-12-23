import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { main } from "../src/cli.mjs";
import { fingerprint, parse } from "../src/project.mjs";
import { render, stateOf } from "../src/report.mjs";
import { scan } from "../src/safety.mjs";
import { judge } from "../src/sim.mjs";
import { createStage } from "../src/stage.mjs";

const one = (path, source) => scan([{ path, source }]);

test("safety rules find risky code and keep line numbers", () => {
	assert.deepEqual(one("src/server/a.luau", "--[[\nloadstring(x)\n]]\nrequire(123)"), [
		"src/server/a.luau:4: require by asset id runs code that someone else can change",
	]);
	assert.equal(one("src/client/a.luau", 'game:GetService("DataStoreService")').length, 1);
	assert.equal(one("src/server/a.luau", 'game:GetService("DataStoreService")').length, 0);
	assert.equal(one("src/shared/a.luau", 'local url = "http://a--b" loadstring(url)').length, 1);
	assert.equal(one("src/server/a.luau", "remote:InvokeClient(player)").length, 1);
	assert.equal(one("src/server/a.luau", "remote:InvokeClient(player) -- safety: allow only used in the admin tool").length, 0);
	assert.equal(one("src/server/a.luau", "remote:InvokeClient(player) -- safety: allow").length, 1);
});

test("client arguments must be unknown", () => {
	const line = (args) => `remote.OnServerEvent:Connect(function(${args}) end)`;
	for (const bad of ["player, x: number", "player: Player, x: unknown, y: number", "player, x: { number }", "player, x: (number)", "player, x: \"buy\" | \"sell\""]) {
		assert.equal(one("src/server/a.luau", line(bad)).length, 1, bad);
	}
	for (const good of ["player: Player, x: unknown", "player, x", "player: Player"]) {
		assert.equal(one("src/server/a.luau", line(good)).length, 0, good);
	}
	const named = (type) => `local function onTap(player: Player, x: ${type}) end\nremote.OnServerEvent:Connect(onTap)`;
	assert.equal(one("src/server/a.luau", named("number")).length, 1);
	assert.equal(one("src/server/a.luau", named("unknown")).length, 0);
});

test("saving and purchases", () => {
	const save = 'local s = game:GetService("DataStoreService"):GetDataStore("a")\n';
	assert.equal(one("src/server/a.luau", `${save}s:SetAsync("k", 1)`).length, 2);
	assert.equal(one("src/server/a.luau", `${save}pcall(function() s:SetAsync("k", 1) end) game:BindToClose(f)`).length, 0);
	assert.equal(one("src/server/a.luau", "Market.ProcessReceipt = grant").length, 1);
	assert.equal(one("src/server/a.luau", "Market.ProcessReceipt = function(r) return done[r.PurchaseId] end").length, 0);
	assert.equal(one("src/server/a.luau", "M.ProcessReceipt = a M.ProcessReceipt = b local x = r.PurchaseId").length, 1);
});

test("sim verdicts", () => {
	const bot = { stalled: 0, wins: 250, games: 500, low: 0.4, high: 0.6 };
	assert.equal(judge(bot), "ok");
	assert.equal(judge({ ...bot, wins: 100 }), "too hard");
	assert.equal(judge({ ...bot, wins: 400 }), "too easy");
	assert.match(judge({ ...bot, wins: 305 }), /unclear/);
	assert.equal(judge({ ...bot, stalled: 2 }), "never ends");
});

test("the report only passes what ran, passed and is current", () => {
	const result = { ok: true, fingerprint: "now" };
	assert.equal(stateOf(result, "now").ok, true);
	assert.equal(stateOf(null, "now").ok, false);
	assert.equal(stateOf(result, "later").ok, false);
	assert.equal(stateOf({ ...result, ok: false }, "now").ok, false);
	assert.equal(stateOf({ ...result, skipped: ["trade"] }, "now").ok, false);
	const check = { ...result, at: "", notes: [], steps: [{ step: "<b>", ok: true, output: "" }] };
	assert.ok(!render("game", { check }, { check: "now" }, ".").includes("Passed: <b>"));
});

test("options are checked", () => {
	assert.deepEqual(parse(["a", "--games", "20", "--fresh"], { games: "number", fresh: "flag" }, 1), { options: { games: "20", fresh: true }, words: ["a"] });
	for (const bad of [["--games=20"], ["--games", "0"], ["--games"], ["--nope"], ["extra"]]) assert.throws(() => parse(bad, { games: "number" }));
});

test("stage checks accept only true or false", async () => {
	const { api, counts } = createStage({}, { server: "s", clients: ["c"] }, "x", []);
	assert.throws(() => api.expect("false", "text"), /not true or false/);
	await assert.rejects(api.waitFor("text", () => "false"), /not true or false/);
	assert.throws(() => api.expect(false, "no"), /Expected: no/);
	assert.equal(counts.checks, 0);
	api.expect(true, "yes");
	assert.equal(counts.checks, 1);
	assert.throws(() => api.player(2), /no player 2/);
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

		const kinds = ["check", "sim", "play"];
		const now = () => kinds.map((kind) => fingerprint(target, kind));
		const before = now();
		writeFileSync(join(target, "src", "client", "new.luau"), "");
		const after = now();
		assert.deepEqual(kinds.filter((_, i) => before[i] !== after[i]), ["check", "play"], "a client change makes these old");
	} finally {
		rmSync(base, { recursive: true, force: true });
	}
});

test("unknown commands fail", async () => {
	assert.equal(await main(["toString"]), 2);
});
