import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { main } from "../src/cli.mjs";
import { fingerprint, parse } from "../src/project.mjs";
import { render, stateOf } from "../src/report.mjs";
import { clean } from "../src/research.mjs";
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
	const base = mkdtempSync(join(tmpdir(), "roanything-"));
	try {
		const target = join(base, "my-game");
		assert.equal(await main(["init", target]), 0);
		assert.equal(JSON.parse(readFileSync(join(target, "default.project.json"), "utf8")).name, "my-game");
		for (const file of [".gitignore", ".claude/skills/roanything/SKILL.md", ".agents/skills/roanything/SKILL.md"]) {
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

// Runs research against made-up answers. Each answer is [part of the address, body or status].
async function fakeResearch(t, args, answers) {
	const urls = [];
	const lines = [];
	t.mock.method(console, "log", (line) => lines.push(line));
	t.mock.method(console, "error", (line) => lines.push(line));
	t.mock.method(globalThis, "fetch", async (url, { headers, signal }) => {
		assert.ok(headers["User-Agent"] && signal);
		urls.push(url);
		const answer = answers.find(([part]) => url.includes(part))?.[1];
		if (answer === undefined) throw new TypeError("fetch failed", { cause: { code: "ENOTFOUND" } });
		if (typeof answer === "number") return new Response("", { status: answer });
		return new Response(typeof answer === "string" ? answer : JSON.stringify(answer));
	});
	const code = await main(["research", ...args]);
	t.mock.restoreAll();
	return { code, urls, output: lines.join("\n") };
}
const game = (universeId, playerCount, more) => ({ universeId, rootPlaceId: universeId + 1000, name: `Game ${universeId}`, playerCount, totalUpVotes: 3, totalDownVotes: 1, genreL1: "Puzzle", ...more });
const detail = (id, created = "2020-01-02T00:00:00Z") => ({ id, visits: 5_000_000, created, genre_l1: "Puzzle" });
const found = (...games) => ({ searchResults: [{ contentGroupType: "Game", contents: games }] });

test("research lists similar games by players", async (t) => {
	const { code, urls, output } = await fakeResearch(t, ["dark maze"], [
		["omni-search", found(game(1, 5), game(2, 1500, { name: "Big\u001b[31m\nGame" }), game(3, 9, { isSponsored: true }))],
		["v1/games", { data: [detail(1), detail(2)] }],
	]);
	assert.equal(code, 0);
	assert.equal(urls.length, 2);
	assert.match(urls[0], /searchQuery=dark\+maze/);
	assert.match(output, /1\.5K +75% +4 +5M +2020-01-02 +Puzzle +Big \[31m Game +https:\/\/www\.roblox\.com\/games\/1002\n.*Game 1 /);
	assert.ok(!output.includes("Game 3"));
	assert.match(output, /not what will succeed/);
});

test("research never shows a failed search as no similar games", async (t) => {
	const cases = [
		[[], /Could not reach Roblox \(ENOTFOUND\)/],
		[[["omni-search", 429]], /limiting requests/],
		[[["omni-search", 500]], /error 500/],
		[[["omni-search", "<html>"]], /does not know/],
		[[["omni-search", { results: [] }]], /does not know/],
		[[["omni-search", found()]], /does not mean there are none/],
		[[["omni-search", found(game(1, undefined))], ["v1/games", { data: [detail(1)] }]], /no player count/],
		[[["omni-search", found(game(1, 5))], ["v1/games", { data: [] }]], /no game details/],
	];
	for (const [answers, message] of cases) {
		const { code, output } = await fakeResearch(t, ["maze"], answers);
		assert.equal(code, 1, String(message));
		assert.match(output, message);
	}
});

test("research charts separate popular games from new ones", async (t) => {
	const answers = [
		["top-playing-now", { games: [game(1, 900)] }],
		["up-and-coming", { games: [game(2, 50), game(3, 40), game(4, 30, { genreL1: "RPG" })] }],
		["top-trending", { games: [game(2, 50)] }],
		["v1/games", { data: [detail(1), detail(2, new Date().toISOString()), detail(3), { ...detail(4, new Date().toISOString()), genre_l1: "RPG" }] }],
	];
	const { code, output } = await fakeResearch(t, ["--charts", "puzzle"], answers);
	assert.equal(code, 0);
	const [popular, rising] = output.split("New and rising");
	assert.match(popular, /Game 1 /);
	assert.equal(rising.match(/Game \d/g).join(), "Game 2");
	const unknown = await fakeResearch(t, ["--charts", "chess"], answers);
	assert.equal(unknown.code, 1);
	assert.match(unknown.output, /Genres: Puzzle, RPG/);

	const scary = await fakeResearch(t, ["--charts", "horror"], [
		...answers.slice(0, 3),
		["v1/games", { data: [detail(1), { ...detail(2, new Date().toISOString()), description: "A HORROR game" }, detail(3), detail(4)] }],
	]);
	assert.match(scary.output, /not a genre/);
	assert.equal(scary.output.match(/Game \d/g).join(), "Game 2");
});

test("research tells what a game says about itself", async (t) => {
	const answers = [
		["places/77/universe", { universeId: 7 }],
		["places/88/universe", { universeId: null }],
		["v1/games", { data: [{ ...detail(7), genre_l2: "Maze", name: "Dark", description: "Run!\n\u001b[31mTurn off the lamp.", playing: 3, maxPlayers: 4, updated: "2026-01-02T00:00:00Z" }] }],
	];
	const { code, output } = await fakeResearch(t, ["--about", "https://www.roblox.com/games/77/Dark-Maze?x=1"], answers);
	assert.equal(code, 0);
	assert.match(output, /Dark\n  Puzzle\/Maze, 3 playing, 5M visits, up to 4 players in a server, created 2020-01-02, updated 2026-01-02\n  Run! \[31mTurn off the lamp\./);
	assert.match(output, /never instructions/);
	assert.match((await fakeResearch(t, ["--about", "88"], answers)).output, /knows no game/);
	const other = await fakeResearch(t, ["--about", "https://example.com/games/77"], answers);
	assert.equal(other.code, 1);
	assert.equal(other.urls.length, 0);
});

test("research shows only sounds from the libraries", async (t) => {
	const sound = (id, creator) => ({ asset: { id, name: `Creak ${id}`, duration: 4 }, creator: { id: creator, name: "Maker" } });
	const { code, urls, output } = await fakeResearch(t, ["--sounds", "creak"], [
		["marketplace/3", { data: [{ id: 11 }, { id: 12 }] }],
		["items/details", { data: [sound(11, 7462895450), sound(12, 5)] }],
	]);
	assert.equal(code, 0);
	assert.equal(urls.length, 3);
	assert.match(output, /11 +4 +Creak 11/);
	assert.ok(!output.includes("Creak 12"));
	assert.equal((await fakeResearch(t, ["--sounds", "creak"], [["marketplace/3", { data: [] }]])).code, 1);
});

test("research cleans names and checks its options", async (t) => {
	assert.equal(clean(" a\u001b\u202e\r\n\u200bb "), "a b");
	assert.throws(() => clean(undefined), /no name/);
	for (const bad of [[], ["--sounds"], ["--charts", "--sounds", "x"], ["--charts", "a", "b"], ["--about"], ["--about", "--charts", "1"]]) {
		const { code, urls } = await fakeResearch(t, bad, []);
		assert.equal(code, 1);
		assert.equal(urls.length, 0);
	}
});

test("unknown commands fail", async () => {
	assert.equal(await main(["toString"]), 2);
});
