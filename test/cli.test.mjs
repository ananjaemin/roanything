import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { main } from "../src/cli.mjs";
import { fingerprint, parse } from "../src/project.mjs";
import { render, stateOf } from "../src/report.mjs";
import { clean } from "../src/research.mjs";
import { scan } from "../src/safety.mjs";
import { readJob } from "../src/model.mjs";
import { judge, LOOKS, swap } from "../src/sim.mjs";
import { createStage } from "../src/stage.mjs";
import { acquireStudioLock, crashes } from "../src/studio.mjs";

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
	for (const wins of [180, 205, 295, 305]) assert.equal(judge({ ...bot, wins }), "unclear", `${wins} wins`);
	assert.equal(judge({ ...bot, stalled: 1 }), "never ends");

	// 0% and 100% cannot be proven, so one round that goes the other way fails and none in all rounds passes
	const never = { ...bot, wins: 0, low: 0, high: 0 };
	assert.equal(judge(never), "ok");
	assert.equal(judge({ ...never, wins: 1 }), "too easy");
	assert.equal(judge({ ...never, high: 0.001 }), "unclear", "more games can prove this one");
	assert.equal(judge({ ...never, games: 5000, high: 0.001 }), "ok");
	const always = { ...bot, wins: 500, low: 1, high: 1 };
	assert.equal(judge(always), "ok");
	assert.equal(judge({ ...always, wins: 499 }), "too hard");
	assert.equal(judge({ ...bot, low: 0, high: 1 }), "ok");
	assert.equal(judge({ ...bot, low: 0.5, high: 0.5 }), "unclear", "no number of rounds proves exactly 50%");
});

// Chance of every number of wins in this many rounds
function binomial(rounds, rate) {
	const logs = [rounds * Math.log(1 - rate)];
	for (let wins = 1; wins <= rounds; wins++) logs.push(logs[wins - 1] + Math.log(((rounds - wins + 1) * rate) / (wins * (1 - rate))));
	return logs.map(Math.exp);
}

// The exact chance of each verdict for a bot wanted at 20-60% that really wins this often, over every way its rounds can go
function verdictsAt(rate, most) {
	const total = { rounds: 0, ok: 0, unclear: 0, "too hard": 0, "too easy": 0 };
	let open = [1]; // the chance to be undecided with this many wins
	for (const look of [...LOOKS.filter((look) => look < most), most]) {
		const rounds = look - open.length + 1;
		total.rounds += rounds * open.reduce((sum, chance) => sum + chance);
		const more = binomial(rounds, rate);
		const next = Array(look + 1).fill(0);
		open.forEach((chance, wins) => chance > 0 && more.forEach((other, extra) => (next[wins + extra] += chance * other)));
		open = next.map((chance, wins) => {
			if (chance < 1e-12) return 0;
			const verdict = judge({ stalled: 0, wins, games: look, low: 0.2, high: 0.6 });
			if (verdict === "unclear" && look < most) return chance;
			total[verdict] += chance;
			return 0;
		});
	}
	assert.ok(Math.abs(total.ok + total.unclear + total["too hard"] + total["too easy"] - 1) < 1e-6);
	return total;
}

test("sim hardly ever passes a win rate outside the range, and is quick about a good one", () => {
	for (const most of [500, 2000]) {
		assert.ok(verdictsAt(0.18, most).ok <= 0.005, `18% passes ${verdictsAt(0.18, most).ok}`);
		assert.ok(verdictsAt(0.62, most).ok <= 0.006, `62% passes ${verdictsAt(0.62, most).ok}`);
		const good = verdictsAt(0.4, most);
		assert.ok(good.ok >= 0.99 && good.rounds <= 200, JSON.stringify(good));
		// Right on the edge a pass is wrong half of the time, so it has to stay rare however often it is looked at
		for (const edge of [0.2, 0.6]) assert.ok(verdictsAt(edge, most).ok <= 0.05);
	}
});

test("sim changes one number of the rules", () => {
	assert.deepEqual(swap("local GOAL = 15 -- x\nRules.OTHER = 2", "GOAL", "5"), { changed: "local GOAL = 5 -- x\nRules.OTHER = 2", times: 1 });
	assert.equal(swap("Rules.GOAL = -1.5", "GOAL", "5").changed, "Rules.GOAL = 5");
	assert.equal(swap("local GOAL: number = 1e3", "GOAL", "5").changed, "local GOAL: number = 5");
	for (const other of ["MY_GOAL = 1", "GOAL_2 = 1", "if GOAL == 1 then", "state.GOAL = 1", "GOAL = other"]) assert.equal(swap(other, "GOAL", "5").times, 0, other);
});

test("model needs a name, a picture and sizes above zero", () => {
	const base = mkdtempSync(join(tmpdir(), "roanything-"));
	try {
		const picture = join(base, "head.png");
		writeFileSync(picture, "");
		writeFileSync(join(base, "head.txt"), "");
		assert.deepEqual(readJob("Head=head.png", base), { name: "Head", picture, size: undefined });
		assert.deepEqual(readJob("Head=head.png:4,3.5,2", base).size, { x: 4, y: 3.5, z: 2 });
		assert.deepEqual(readJob(`Head=${picture}:1,1,1`, base), { name: "Head", picture, size: { x: 1, y: 1, z: 1 } });
		for (const bad of ["head.png", "2Head=head.png", "Head=other.png", "Head=head.txt", "Head=head.png:0,1,1", "Head=head.png:1,1"]) {
			assert.throws(() => readJob(bad, base), undefined, bad);
		}
	} finally {
		rmSync(base, { recursive: true, force: true });
	}
});

test("the report only passes what ran, passed and is current", () => {
	const result = { ok: true, fingerprint: "now" };
	assert.equal(stateOf(result, "now").ok, true);
	assert.equal(stateOf(null, "now").ok, false);
	assert.equal(stateOf(result, "later").ok, false);
	assert.equal(stateOf({ ...result, ok: false }, "now").ok, false);
	assert.equal(stateOf({ ...result, ok: false, next: "Cannot tell yet" }, "now").text, "Cannot tell yet");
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

test("stage refuses what a player cannot press and tells what a failure looked like", async () => {
	const clicks = [];
	const studio = {
		luau: async (id, side, code) => {
			if (code.includes("On the screen")) return ["Workspace: Phase=lobby"];
			throw new Error("Go is not visible");
		},
		mcp: { call: async (tool) => clicks.push(tool) },
		capture: async () => {
			throw new Error("no picture");
		},
	};
	const stage = createStage(studio, { server: "s", clients: ["c"] }, "x", []);
	await assert.rejects(stage.api.click("LocalPlayer.PlayerGui.Game.Go"), /not visible/);
	await assert.rejects(stage.api.tap("LocalPlayer.PlayerGui.Game.Go"), /not visible/);
	assert.deepEqual(clicks, []);
	assert.deepEqual(await stage.describeFailure(), ["Workspace: Phase=lobby", "could not look at the game: no picture"]);
});

test("crashes of Studio windows are found in their logs", () => {
	const folder = mkdtempSync(join(tmpdir(), "roanything-"));
	try {
		const start = Date.now() - 1000;
		writeFileSync(join(folder, "1_Studio_A_last.log"), "1,2 [LOGCHANNELS + 1] RBXCRASH: OutOfMemoryGraphics\n");
		writeFileSync(join(folder, "1_Studio_B_last.log"), "all is well\n");
		assert.deepEqual(crashes(start, folder), ["OutOfMemoryGraphics"]);
		assert.deepEqual(crashes(Date.now() + 60_000, folder), []);
		assert.deepEqual(crashes(start, join(folder, "missing")), []);
	} finally {
		rmSync(folder, { recursive: true, force: true });
	}
});

// A lock file in a folder of its own, polled quickly. "lines" is what the waiting runs said.
function lockFolder(t) {
	const folder = mkdtempSync(join(tmpdir(), "roanything-"));
	t.after(() => rmSync(folder, { recursive: true, force: true }));
	const file = join(folder, "home", "studio.lock");
	const lines = [];
	const acquire = (options) => acquireStudioLock({ file, pollMs: 5, log: (line) => lines.push(line), ...options });
	return { folder, file, lines, acquire, read: () => JSON.parse(readFileSync(file, "utf8")) };
}
const deadPid = () => spawnSync(process.execPath, ["-e", ""]).pid;

test("the Studio lock says who has it and is released once", async (t) => {
	const { file, lines, acquire, read } = lockFolder(t);
	const release = await acquire({ label: "a.rbxl" });
	const { pid, token, label, startedAt } = read();
	assert.deepEqual({ pid, label }, { pid: process.pid, label: "a.rbxl" });
	assert.ok(token && Date.parse(startedAt) <= Date.now());
	release();
	assert.ok(!existsSync(file));
	const next = await acquire();
	release();
	assert.notEqual(read().token, token, "releasing again leaves the next lock alone");
	next();
	assert.deepEqual(lines, []);
});

test("a second run waits for Studio and says so once", async (t) => {
	const { lines, acquire, read } = lockFolder(t);
	const release = await acquire({ label: "a.rbxl" });
	let second;
	const waiting = acquire({ label: "b.rbxl", graceMs: 0 }).then((done) => (second = done));
	await sleep(60);
	assert.equal(second, undefined);
	assert.equal(read().label, "a.rbxl");
	assert.equal(lines.length, 1);
	assert.match(lines[0], new RegExp(`a\\.rbxl.*${process.pid}`));
	release();
	await waiting;
	assert.equal(read().label, "b.rbxl");
	assert.equal(lines.length, 1);
	second();
});

test("a Studio lock left behind by a dead run is taken over", async (t) => {
	const { folder, file, lines, acquire, read } = lockFolder(t);
	(await acquire())();
	const pid = deadPid();
	writeFileSync(file, JSON.stringify({ pid, token: "old", label: "old.rbxl" }));
	(await acquire())();
	assert.deepEqual(lines, []);

	writeFileSync(file, JSON.stringify({ pid, token: "old", label: "old.rbxl" }));
	const asked = [];
	const release = await acquire({ label: "new.rbxl", isAlive: (id) => asked.push(id) < 0 });
	assert.deepEqual([...new Set(asked)], [pid]);
	assert.equal(read().label, "new.rbxl");
	release();

	// A run that was killed while it cleaned up must not block the others
	writeFileSync(file, JSON.stringify({ pid, token: "old" }));
	writeFileSync(`${file}.reap`, "");
	utimesSync(`${file}.reap`, new Date(0), new Date(0));
	(await acquire())();
	assert.deepEqual(readdirSync(join(folder, "home")), []);
});

test("a half-written Studio lock is taken over only when it is old", async (t) => {
	const { file, acquire, read } = lockFolder(t);
	(await acquire())();
	for (const text of ["", '{"pid":12', "null", '{"pid":-1,"token":"x"}', '{"pid":"1"}']) {
		writeFileSync(file, text);
		await assert.rejects(acquire({ graceMs: 60_000, signal: AbortSignal.timeout(30) }), { name: "AbortError" }, text);
		assert.equal(readFileSync(file, "utf8"), text);
		const old = new Date(Date.now() - 120_000);
		utimesSync(file, old, old);
		const release = await acquire({ graceMs: 60_000 });
		assert.equal(read().pid, process.pid);
		release();
	}
});

test("only the owner removes the Studio lock", async (t) => {
	const { file, acquire } = lockFolder(t);
	const release = await acquire();
	const other = JSON.stringify({ pid: process.pid, token: "other" });
	writeFileSync(file, other);
	release();
	assert.equal(readFileSync(file, "utf8"), other);

	const stop = new AbortController();
	const start = Date.now();
	const waiting = assert.rejects(acquire({ pollMs: 60_000, signal: stop.signal }), { name: "AbortError" });
	await sleep(20);
	stop.abort();
	await waiting;
	assert.ok(Date.now() - start < 5000);
	await assert.rejects(acquire({ signal: stop.signal }), { name: "AbortError" });
	assert.equal(readFileSync(file, "utf8"), other);
});

test("runs that find the same dead Studio lock get Studio one after another", async (t) => {
	const { folder, file, acquire } = lockFolder(t);
	(await acquire())();
	writeFileSync(file, JSON.stringify({ pid: deadPid(), token: "old" }));
	// Real processes, because the race is between them. "inside" exists while one of them has the lock.
	const code = `
		import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
		import { acquireStudioLock } from ${JSON.stringify(new URL("../src/studio.mjs", import.meta.url).href)};
		const [file, inside, go] = process.argv.slice(1);
		console.log("ready");
		while (!existsSync(go));
		const release = await acquireStudioLock({ file, pollMs: 5, log() {} });
		writeFileSync(inside, "", { flag: "wx" });
		const mine = readFileSync(file, "utf8");
		await new Promise((resolve) => setTimeout(resolve, 20));
		if (JSON.parse(mine).pid !== process.pid || readFileSync(file, "utf8") !== mine) throw new Error("lost the lock");
		rmSync(inside);
		release();`;
	const go = join(folder, "go");
	const runs = Array.from({ length: 5 }, () => {
		const child = spawn(process.execPath, ["--input-type=module", "-e", code, file, join(folder, "inside"), go], { stdio: ["ignore", "pipe", "pipe"] });
		let errors = "";
		child.stderr.on("data", (data) => (errors += data));
		return { ready: once(child.stdout, "data"), done: once(child, "close").then(([status]) => ({ status, errors })) };
	});
	await Promise.all(runs.map((run) => run.ready));
	writeFileSync(go, "");
	for (const run of runs) assert.deepEqual(await run.done, { status: 0, errors: "" });
	assert.deepEqual(readdirSync(join(folder, "home")), []);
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

	const named = (id, name) => ({ asset: { id, name, duration: 4 }, creator: { id: 7462895450, name: "Maker" } });
	const sorted = await fakeResearch(t, ["--sounds", "door Creak"], [
		["marketplace/3", { data: [{ id: 11 }] }],
		["items/details", { data: [named(1, "Dragon"), named(2, "Creak"), named(3, "Old DOOR creaking")] }],
	]);
	assert.equal(sorted.output.match(/Old DOOR|Creak {2}|Dragon/g).join(), "Old DOOR,Creak  ,Dragon");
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

test("unknown commands fail and --version prints package version", async () => {
	assert.equal(await main(["toString"]), 2);
	const { version } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
	for (const flag of ["--version", "-v"]) {
		const done = spawnSync(process.execPath, [fileURLToPath(new URL("../bin/roanything.mjs", import.meta.url)), flag], { encoding: "utf8" });
		assert.equal(done.status, 0);
		assert.equal(done.stdout.trim(), `roanything ${version}`);
	}
});
