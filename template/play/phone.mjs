// The same game on a phone screen, played by touch
export const device = "iphone_13";
export const orientation = "landscape";

const GAME = "LocalPlayer.PlayerGui.Game";

export default async function ({ client, server, tap, waitFor, shot, checkLayout }) {
	const read = (name) => client(`return game.Players.${GAME}:GetAttribute("${name}")`);

	await waitFor("start screen", () => client(`return game.Players.LocalPlayer.PlayerGui:FindFirstChild("Game") ~= nil`));
	await server(`workspace:SetAttribute("TimeScale", 0.02)`);
	await checkLayout();
	await tap(`${GAME}.Play`);
	await waitFor("round started", async () => (await read("Phase")) === "playing");
	await checkLayout();
	await tap(`${GAME}.Field.Cell${await read("Target")}`);
	await waitFor("one caught", async () => (await read("Caught")) === 1);
	await shot("playing");
}
