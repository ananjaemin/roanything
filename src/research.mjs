import { randomUUID } from "node:crypto";
import { parse, VERSION } from "./project.mjs";

const NEW_DAYS = 90;
const SHOWN = 20;
// Sounds by other users are often stolen or removed later. These two are libraries that Roblox offers to every game.
const LIBRARIES = { ProSoundEffects: 7462895450, APMOfficial: 7462718749 };

const changed = (what) => new Error(`Roblox answered in a form this command does not know (${what}). This says nothing about which games or sounds exist.`);

async function get(url, params) {
	let response, text;
	try {
		response = await fetch(`${url}?${new URLSearchParams(params)}`, {
			headers: { "User-Agent": `roanything/${VERSION}` },
			signal: AbortSignal.timeout(20_000),
		});
		text = await response.text();
	} catch (error) {
		throw new Error(`Could not reach Roblox (${error.cause?.code ?? error.message}). Check the internet connection.`);
	}
	if (response.status === 429) throw new Error("Roblox is limiting requests. Wait a few minutes and try again.");
	if (!response.ok) throw new Error(`Roblox answered with error ${response.status}: ${url}`);
	try {
		return JSON.parse(text);
	} catch {
		throw changed(`no JSON from ${url}`);
	}
}

function list(value, what) {
	if (!Array.isArray(value)) throw changed(`no ${what}`);
	return value;
}

function number(value, what) {
	if (!Number.isFinite(value)) throw changed(`no ${what}`);
	return value;
}

// Names come from strangers: no control characters, line breaks or hidden characters in the terminal.
export function clean(text) {
	if (typeof text !== "string") throw changed("no name");
	const line = text.replace(/[\p{Cc}\p{Cf}\p{Co}\p{Cs}\p{Zl}\p{Zp}\s]+/gu, " ").trim();
	return [...line].slice(0, 80).join("");
}

const short = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });

// The search and the charts leave out visits and the created date, so those come from a second address.
async function withDetails(games) {
	const found = new Map();
	for (let i = 0; i < games.length; i += 50) {
		const ids = games.slice(i, i + 50).map((game) => number(game.universeId, "game id"));
		const { data } = await get("https://games.roblox.com/v1/games", { universeIds: ids.join(",") });
		for (const detail of list(data, "game details")) found.set(detail.id, detail);
	}
	if (games.length > 0 && !games.some((game) => found.has(game.universeId))) throw changed("no game details");
	return games
		.filter((game) => found.has(game.universeId))
		.map((game) => {
			const detail = found.get(game.universeId);
			const up = number(game.totalUpVotes, "votes");
			const created = new Date(detail.created);
			number(created.getTime(), "created date");
			return {
				playing: number(game.playerCount, "player count"),
				up,
				votes: up + number(game.totalDownVotes, "votes"),
				visits: number(detail.visits, "visits"),
				created,
				genre: clean(detail.genre_l1 || "-"),
				name: clean(game.name),
				link: `https://www.roblox.com/games/${number(game.rootPlaceId, "place id")}`,
			};
		})
		.sort((a, b) => b.playing - a.playing);
}

function printGames(games) {
	const width = Math.max(5, ...games.map((game) => game.genre.length));
	console.log(`playing   up   votes  visits  created     ${"genre".padEnd(width)}  name`);
	for (const { playing, up, votes, visits, created, genre, name, link } of games) {
		const share = votes > 0 ? `${Math.round((up / votes) * 100)}%` : "-";
		console.log(
			`${short.format(playing).padStart(7)} ${share.padStart(4)} ${short.format(votes).padStart(7)} ${short.format(visits).padStart(7)}  ${created.toISOString().slice(0, 10)}  ${genre.padEnd(width)}  ${name}  ${link}`,
		);
	}
}

async function similar(words) {
	const { searchResults } = await get("https://apis.roblox.com/search-api/omni-search", {
		searchQuery: words,
		pageToken: "",
		sessionId: randomUUID(),
		pageType: "all",
	});
	const games = list(searchResults, "search results")
		.filter((group) => group.contentGroupType === "Game")
		.flatMap((group) => list(group.contents, "games in the search results"))
		.filter((game) => !game.isSponsored);
	if (games.length === 0) throw new Error(`Roblox returned no games for "${words}". It does that for blocked words too, so this does not mean there are none. Try other words.`);
	const closest = await withDetails(games.slice(0, SHOWN));
	console.log(`\nSimilar to "${words}": the ${closest.length} closest matches`);
	printGames(closest);
}

async function charts(genre) {
	const sessionId = randomUUID();
	const chart = async (sortId) => {
		const { games } = await get("https://apis.roblox.com/explore-api/v1/get-sort-content", { sessionId, sortId, device: "all", country: "all" });
		if (list(games, `games in ${sortId}`).length === 0) throw changed(`${sortId} is empty`);
		return games.filter((game) => !game.isSponsored);
	};
	let popular = await chart("top-playing-now");
	let rising = [...(await chart("up-and-coming")), ...(await chart("top-trending"))];
	rising = [...new Map(rising.map((game) => [game.universeId, game])).values()];
	if (genre) {
		const genres = [...new Set([...popular, ...rising].map((game) => clean(game.genreL1 || "-")))].sort();
		const wanted = genres.filter((name) => name.toLowerCase().includes(genre.toLowerCase()));
		if (wanted.length === 0) throw new Error(`No genre "${genre}" in the charts. There are: ${genres.join(", ")}`);
		const fits = (game) => wanted.includes(clean(game.genreL1 || "-"));
		popular = popular.filter(fits);
		rising = rising.filter(fits);
	}

	const since = Date.now() - NEW_DAYS * 24 * 60 * 60 * 1000;
	const lists = {
		"Popular now": await withDetails(popular.slice(0, SHOWN)),
		[`New and rising, created in the last ${NEW_DAYS} days`]: (await withDetails(rising)).filter((game) => game.created >= since).slice(0, SHOWN),
	};
	for (const [title, games] of Object.entries(lists)) {
		console.log(`\n${title}${genre ? `: ${genre}` : ""}`);
		if (games.length > 0) printGames(games);
		else console.log("None in Roblox's charts of about 100 games each. Smaller games may exist.");
	}
}

async function sounds(words) {
	const address = "https://apis.roblox.com/toolbox-service/v1";
	const ids = [];
	// Asking for one creator at a time lets Roblox do the filtering, so a match is not lost behind uploads by others.
	for (const creatorTargetId of Object.values(LIBRARIES)) {
		const { data } = await get(`${address}/marketplace/3`, { limit: SHOWN, keyword: words, creatorType: "User", creatorTargetId });
		ids.push(...list(data, "sounds").map((sound) => number(sound.id, "sound id")));
	}
	if (ids.length === 0) throw new Error(`No sounds for "${words}" in the libraries ${Object.keys(LIBRARIES).join(" and ")}. Try other words.`);
	const { data } = await get(`${address}/items/details`, { assetIds: ids.join(",") });
	const found = list(data, "sound details").filter((sound) => Object.values(LIBRARIES).includes(sound.creator?.id));
	if (found.length === 0) throw changed("no sound details from the libraries");
	console.log(`\nSounds for "${words}"\n${"id".padEnd(15)}  seconds  name`);
	for (const { asset, creator } of found) {
		console.log(`${String(number(asset?.id, "sound id")).padEnd(15)}  ${String(number(asset.duration, "sound length")).padStart(7)}  ${clean(asset.name)}  (${clean(creator.name)})`);
	}
}

export async function research(args) {
	const { options, words } = parse(args, { charts: "flag", sounds: "flag" }, 10);
	if (options.charts && options.sounds) throw new Error("Use --charts or --sounds, not both");
	if (options.charts ? words.length > 1 : words.length === 0) {
		throw new Error('Usage: roanything research "<words>" ["<words>" ...] | --charts [genre] | --sounds "<words>"');
	}
	if (options.charts) await charts(words[0]);
	else for (const each of words) await (options.sounds ? sounds : similar)(each);
	console.log(options.sounds ? "\nThe search matches loosely, so read the names. Let a person listen before the game is finished." : "\nThese numbers show what exists, not what will succeed. The search and the charts leave games out.");
	return true;
}
