// Runs in real Roblox Studio: roblox-anything play one-player
const GAME = "LocalPlayer.PlayerGui.Game";

export default async function ({ client, server, click, waitFor, expect, shot, checkLayout, attackRemotes }) {
	const read = (name) => client(`return game.Players.${GAME}:GetAttribute("${name}")`);

	await waitFor("start screen", () => client(`return game.Players.LocalPlayer.PlayerGui:FindFirstChild("Game") ~= nil`));
	await server(`workspace:SetAttribute("TimeScale", 0.02)`);
	await shot("start");

	await click(`${GAME}.Play`);
	await waitFor("round started", async () => (await read("Phase")) === "playing");
	await checkLayout();
	for (let caught = 1; caught <= 3; caught++) {
		await click(`${GAME}.Field.Cell${await read("Target")}`);
		await waitFor(`${caught} caught`, async () => (await read("Caught")) === caught);
	}
	await shot("playing");

	// Let the clock run out, then play again
	await server(`workspace:SetAttribute("TimeScale", 5)`);
	await waitFor("round lost", async () => (await read("Phase")) === "lost");
	await shot("lost");
	await server(`workspace:SetAttribute("TimeScale", 0.02)`);
	await click(`${GAME}.Play`);
	await waitFor("second round started", async () => (await read("Phase")) === "playing");
	expect((await read("Caught")) === 0, "the score starts over");

	await attackRemotes();
	expect((await read("Phase")) === "playing", "the round survives broken input");
}
