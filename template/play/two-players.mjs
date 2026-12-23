// Two clients on one server, then one leaves and another joins
export const players = 2;

const GAME = "LocalPlayer.PlayerGui.Game";

export default async function ({ player, join, server, waitFor, expect }) {
	const read = (number, name) => player(number).client(`return game.Players.${GAME}:GetAttribute("${name}")`);

	await server(`workspace:SetAttribute("TimeScale", 0.02)`);
	for (const number of [1, 2]) {
		await player(number).click(`${GAME}.Play`);
		await waitFor(`player ${number} is playing`, async () => (await read(number, "Phase")) === "playing");
	}
	await player(1).click(`${GAME}.Field.Cell${await read(1, "Target")}`);
	await waitFor("player 1 caught one", async () => (await read(1, "Caught")) === 1);
	expect((await read(2, "Caught")) === 0, "player 2 still has none");
	await player(1).shot("one caught");
	await player(2).shot("none caught");

	await player(2).leave();
	expect((await read(1, "Phase")) === "playing", "player 1 plays on alone");
	await join();
	await waitFor("the new player sees the start screen", async () => (await read(3, "Phase")) === "ready");
}
