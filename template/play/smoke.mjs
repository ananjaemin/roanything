// Runs in real Roblox Studio: roblox-anything play smoke
const GUI = "game.Players.LocalPlayer.PlayerGui.Game";

export default async function ({ client, server, click, waitFor, expect, shot }) {
	const read = (name) => client(`return tostring(${GUI}:GetAttribute("${name}"))`);

	await waitFor("start screen", async () => (await client(`return tostring(game.Players.LocalPlayer.PlayerGui:FindFirstChild("Game") ~= nil)`)) === "true");
	await server(`workspace:SetAttribute("TimeScale", 0.02)`);
	await shot("start");

	await click("LocalPlayer.PlayerGui.Game.Play");
	await waitFor("round started", async () => (await read("Phase")) === "playing");

	for (let caught = 1; caught <= 3; caught++) {
		await click(`LocalPlayer.PlayerGui.Game.Field.Cell${await read("Target")}`);
		await waitFor(`${caught} caught`, async () => (await read("Caught")) === String(caught));
	}
	await shot("playing");

	// Let the clock run out
	await server(`workspace:SetAttribute("TimeScale", 5)`);
	await waitFor("round lost", async () => (await read("Phase")) === "lost");
	await shot("lost");

	await click("LocalPlayer.PlayerGui.Game.Play");
	await waitFor("second round started", async () => (await read("Phase")) === "playing");
	expect((await read("Caught")) === "0", "the score starts over");
}
