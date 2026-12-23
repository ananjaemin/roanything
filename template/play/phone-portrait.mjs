// Only the layout: the phone script already plays the game by touch
export const device = "iphone_13";
export const orientation = "portrait";

const GAME = "LocalPlayer.PlayerGui.Game";

export default async function ({ client, server, tap, waitFor, shot, checkLayout }) {
	await waitFor("start screen", () => client(`return game.Players.LocalPlayer.PlayerGui:FindFirstChild("Game") ~= nil`));
	await server(`workspace:SetAttribute("TimeScale", 0.02)`);
	await checkLayout();
	await tap(`${GAME}.Play`);
	await waitFor("round started", () => client(`return game.Players.${GAME}:GetAttribute("Phase") == "playing"`));
	await checkLayout();
	await shot("playing");
}
