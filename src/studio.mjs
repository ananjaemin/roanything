import { spawn } from "node:child_process";
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { StudioMcp } from "./mcp.mjs";
import { run } from "./project.mjs";
import { findStudio } from "./tools.mjs";

const WINDOWS = process.platform === "win32";
// Remembers the user's own device setting, in case we are killed before putting it back.
const OLD_DEVICE = join(homedir(), ".roanything", "old-device.json");
const TURN_ON = `Studio opened, but its MCP server did not list it. In Roblox Studio:
  1. Log in.
  2. Open Assistant, then its settings, then MCP Servers, and turn on "Studio as MCP server".
  3. Turning that on may also turn on data sharing for prompts. Check that setting if you do not want it.
Then run this again.`;

function powershell(script) {
	return run("powershell.exe", ["-NoProfile", "-EncodedCommand", Buffer.from(script, "utf16le").toString("base64")], undefined, 60);
}

// Studio draws nothing while the display is asleep, so screenshots and rendering would hang.
function wakeDisplay() {
	if (!WINDOWS) return run("/usr/bin/caffeinate", ["-u", "-t", "1"]);
	return powershell(`$m = Add-Type -PassThru -Name Mouse -Namespace Wake -MemberDefinition '[DllImport("user32.dll")] public static extern void mouse_event(uint f, int x, int y, uint d, System.UIntPtr e);'
$m::mouse_event(1, 1, 0, 0, [UIntPtr]::Zero); $m::mouse_event(1, -1, 0, 0, [UIntPtr]::Zero)`);
}

// Our own Studio process, with our own copy of the game. Windows that were already open are never touched.
export class Studio {
	#process;
	#place;
	#known = new Set();
	#token = `roanything-${process.pid}-${Date.now()}`;
	#closed = false;

	constructor(place) {
		const found = findStudio();
		if (!found || !existsSync(found.mcp)) throw new Error("Roblox Studio not found. Install it from https://create.roblox.com and log in.");
		this.#place = place;
		this.program = found.studio;
		this.mcp = new StudioMcp(found.mcp);
	}

	async #list() {
		return JSON.parse((await this.mcp.call("list_roblox_studios")).text).studios ?? [];
	}

	async open() {
		await this.mcp.start();
		const awake = wakeDisplay();
		if (!awake.ok) console.log(`Could not wake the display: ${awake.output}`);
		let failed;
		this.#process = spawn(this.program, [this.#place], { detached: true, stdio: "ignore" });
		this.#process.on("error", (error) => (failed = error));
		this.#process.unref();
		for (let second = 0; second < 120; second++) {
			if (failed) throw failed;
			this.edit = (await this.#list()).find((studio) => studio.file === basename(this.#place))?.id;
			if (this.edit) {
				if (existsSync(OLD_DEVICE)) this.oldDevice = JSON.parse(readFileSync(OLD_DEVICE, "utf8"));
				return;
			}
			await sleep(1000);
		}
		throw new Error(TURN_ON);
	}

	// Runs Luau and returns its value. Tables, numbers, strings and booleans arrive as real JavaScript values.
	async luau(id, side, code, seconds = 60) {
		const { text } = await this.mcp.call(
			"execute_luau",
			{
				studio_id: id,
				datamodel_type: side,
				timeout: seconds,
				code: `local ok, value = pcall(function()\n${code}\nend)
return "RESULT" .. game:GetService("HttpService"):JSONEncode({ ok = ok, value = if ok then value else tostring(value) })`,
			},
			seconds + 15,
		);
		const at = text.indexOf("RESULT{");
		if (at < 0) throw new Error(`Studio returned no result: ${text.slice(0, 500)}`);
		const result = JSON.parse(text.slice(at + 6));
		if (!result.ok) throw new Error(result.value);
		return result.value;
	}

	// Starts the game and returns the ids of the server and of each player's client.
	async start(players) {
		if (players === 1) {
			await this.mcp.call("start_stop_play", { studio_id: this.edit, is_start: true });
			await this.#until("the game to start", 60, () => this.#clientNumber(this.edit));
			return { server: this.edit, clients: [this.edit] };
		}
		this.#known = new Set((await this.#list()).map((studio) => studio.id));
		const session = { clients: [] };
		await this.luau(this.edit, "Edit", `task.spawn(function() game:GetService("StudioTestService"):ExecuteMultiplayerTestAsync(${players}, ${JSON.stringify(this.#token)}) end)`);
		await this.#waitForPlayers(session, players);
		return session;
	}

	async #waitForPlayers(session, players) {
		await this.#until(`${players} players to join`, 120, async () => {
			// Test windows have no file or name. The token tells ours from a test the user started.
			for (const { id, file, name } of await this.#list()) {
				if (this.#known.has(id) || file || name) continue;
				if (!session.server && (await this.#isOurServer(id))) session.server = id;
				else if (session.server) {
					const number = await this.#clientNumber(id, this.#token);
					if (number) session.clients[number - 1] = id;
				}
				if (session.server === id || session.clients.includes(id)) this.#known.add(id);
			}
			return session.server && session.clients.filter(Boolean).length === players;
		});
		this.raise();
	}

	async addPlayer(session) {
		await this.luau(session.server, "Server", `game:GetService("StudioTestService"):AddPlayers(1)`);
		await this.#waitForPlayers(session, session.clients.length + 1);
	}

	async removePlayer(id) {
		// The window closes while it answers, so a lost answer is normal here.
		await this.luau(id, "Client", `task.defer(function() game:GetService("StudioTestService"):LeaveTest() end)`, 10).catch(() => {});
		await this.#until("the player to leave", 30, async () => !(await this.#list()).some((studio) => studio.id === id));
	}

	async expectOrientation(wanted) {
		const { x, y } = await this.luau(this.edit, "Client", "local size = workspace.CurrentCamera.ViewportSize return { x = size.X, y = size.Y }");
		if (wanted === (x > y ? "landscape" : "portrait")) return;
		throw new Error(`The game stayed at ${x}x${y} instead of turning to ${wanted}. Set StarterGui.ScreenOrientation to "Sensor" in default.project.json, or test only the direction the game supports.`);
	}

	async #clientNumber(id, token) {
		const ours = token ? `workspace:GetAttribute("RoAnythingTest") == ${JSON.stringify(token)}` : "true";
		try {
			const user = await this.luau(id, "Client", `return if game:IsLoaded() and game.Players.LocalPlayer and ${ours} then game.Players.LocalPlayer.UserId else nil`, 10);
			if (user === undefined || user === null) return 0;
			return user < 0 ? -user : 1; // multiplayer tests number the players -1, -2, ...
		} catch {
			return 0;
		}
	}

	async #isOurServer(id) {
		const token = JSON.stringify(this.#token);
		try {
			return await this.luau(id, "Server", `if game:GetService("StudioTestService"):GetTestArgs() ~= ${token} then return false end
workspace:SetAttribute("RoAnythingTest", ${token})
return true`, 10);
		} catch {
			return false;
		}
	}

	async #until(what, seconds, test) {
		const end = Date.now() + seconds * 1000;
		while (!(await test())) {
			if (Date.now() > end) throw new Error(`Waited ${seconds}s for ${what}`);
			await sleep(500);
		}
	}

	async stop({ server, clients }) {
		if (clients.length === 1 && server === this.edit) {
			await this.mcp.call("start_stop_play", { studio_id: this.edit, is_start: false });
			return;
		}
		// The server goes away while it answers, so a lost answer is normal here.
		await this.luau(server, "Server", `task.defer(function() game:GetService("StudioTestService"):EndTest("done") end)`, 10).catch(() => {});
		await this.#until("the test windows to close", 60, async () => {
			const open = new Set((await this.#list()).map((studio) => studio.id));
			return ![server, ...clients].some((id) => open.has(id));
		});
	}

	// Monitors and TVs cannot turn. That is only a problem when the script asked for a direction.
	async setDevice(device, orientation, asked) {
		const service = `game:GetService("StudioDeviceSimulatorService")`;
		this.oldDevice ??= await this.luau(this.edit, "Edit", `return ${service}:GetDeviceAsync()`);
		writeFileSync(OLD_DEVICE, JSON.stringify(this.oldDevice));
		await this.luau(this.edit, "Edit", `${service}:SetDeviceAsync(${JSON.stringify(device)})`);
		await this.luau(this.edit, "Edit", `
			local ok, why = pcall(function() ${service}:SetOrientationAsync(Enum.ScreenOrientation.${orientation}) end)
			if not ok and (${asked} or not string.find(tostring(why), "only be set on mobile", 1, true)) then error(why, 0) end`);
	}

	// The chosen device is a Studio setting that outlives our window, so it is put back.
	async restoreDevice() {
		if (this.oldDevice === undefined) return;
		await this.luau(this.edit, "Edit", `game:GetService("StudioDeviceSimulatorService"):SetDeviceAsync(${JSON.stringify(this.oldDevice)})`);
		this.oldDevice = undefined;
		rmSync(OLD_DEVICE, { force: true });
	}

	// Covered windows stop drawing. Puts our windows on top, side by side.
	raise() {
		if (!WINDOWS || !this.#process?.pid) return;
		powershell(`$w = Add-Type -PassThru -Name Win -Namespace Raise -MemberDefinition '[DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr h, IntPtr after, int x, int y, int w, int t, uint f); [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int c);'
Add-Type -AssemblyName System.Windows.Forms
$area = [Windows.Forms.Screen]::PrimaryScreen.WorkingArea
$ids = @(Get-CimInstance Win32_Process -Filter "ParentProcessId=${this.#process.pid}" | ForEach-Object ProcessId)
$windows = @(Get-Process -Id $ids -ErrorAction SilentlyContinue | Where-Object MainWindowHandle | ForEach-Object MainWindowHandle)
if (-not $windows) { $windows = @((Get-Process -Id ${this.#process.pid}).MainWindowHandle) }
$columns = [Math]::Ceiling([Math]::Sqrt($windows.Count)); $rows = [Math]::Ceiling($windows.Count / [Math]::Max(1, $columns))
for ($i = 0; $i -lt $windows.Count; $i++) {
  $wide = [int]($area.Width / $columns); $tall = [int]($area.Height / $rows)
  [void]$w::ShowWindow($windows[$i], 9)
  [void]$w::SetWindowPos($windows[$i], [IntPtr](-1), $area.X + ($i % $columns) * $wide, $area.Y + [Math]::Floor($i / $columns) * $tall, $wide, $tall, 0x10)
}`);
	}

	// Synchronous, so it also works while the program is being interrupted.
	close(keep) {
		if (this.#closed) return;
		this.#closed = true;
		this.mcp.close();
		if (keep) return;
		// Only while it still runs: a finished process's number can belong to something else by now
		if (this.#process?.pid && this.#process.exitCode === null && this.#process.signalCode === null) {
			// Test servers and clients are child processes of our window
			if (WINDOWS) run("taskkill", ["/PID", String(this.#process.pid), "/T", "/F"]);
			else {
				run("/usr/bin/pkill", ["-P", String(this.#process.pid)]);
				this.#process.kill();
			}
		}
		for (const file of [this.#place, `${this.#place}.lock`]) {
			try {
				rmSync(file, { force: true, recursive: true, maxRetries: 20, retryDelay: 250 });
			} catch {
				console.log(`Could not delete ${file}`);
			}
		}
	}
}
