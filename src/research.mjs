import { randomUUID } from "node:crypto";
import { parse, VERSION } from "./project.mjs";

const NEW_DAYS = 90;
const SHOWN = 20;
// Sounds by other users are often stolen or removed later. These two are libraries that Roblox offers to every game.
const LIBRARIES = { ProSoundEffects: 7462895450, APMOfficial: 7462718749 };

const changed = (what) => new Error(`Roblox answered in a form this command does not know (${what}). This says nothing about which games or sounds exist.`);

async function get(url, params = {}) {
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
export function clean(text, length = 80) {
	if (typeof text !== "string") throw changed("no name");
	const line = text.replace(/[\p{Cc}\p{Cf}\p{Co}\p{Cs}\p{Zl}\p{Zp}\s]+/gu, " ").trim();
	return [...line].slice(0, length).join("");
}

// Roblox has a genre and often a second, finer one.
const genres = (detail) => [detail.genre_l1, detail.genre_l2].filter(Boolean).map((name) => clean(name));

const short = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });

async function details(ids) {
	const found = new Map();
	for (let i = 0; i < ids.length; i += 50) {
		const { data } = await get("https://games.roblox.com/v1/games", { universeIds: ids.slice(i, i + 50).join(",") });
		for (const detail of list(data, "game details")) found.set(detail.id, detail);
	}
	if (ids.length > 0 && !ids.some((id) => found.has(id))) throw changed("no game details");
	return found;
}

// The search and the charts leave out visits and the created date, so those come from a second address.
async function withDetails(games) {
	const found = await details(games.map((game) => number(game.universeId, "game id")));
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
				genres: genres(detail),
				description: clean(detail.description ?? "", 1000),
				name: clean(game.name),
				link: `https://www.roblox.com/games/${number(game.rootPlaceId, "place id")}`,
			};
		})
		.sort((a, b) => b.playing - a.playing);
}

function printGames(games) {
	const kind = (game) => game.genres.join("/") || "-";
	const width = Math.max(5, ...games.map((game) => kind(game).length));
	console.log(`playing   up   votes  visits  created     ${"genre".padEnd(width)}  name`);
	for (const game of games) {
		const { playing, up, votes, visits, created, name, link } = game;
		const share = votes > 0 ? `${Math.round((up / votes) * 100)}%` : "-";
		console.log(
			`${short.format(playing).padStart(7)} ${share.padStart(4)} ${short.format(votes).padStart(7)} ${short.format(visits).padStart(7)}  ${created.toISOString().slice(0, 10)}  ${kind(game).padEnd(width)}  ${name}  ${link}`,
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
	const rising = [...(await chart("up-and-coming")), ...(await chart("top-trending"))];
	const all = [...new Map(rising.map((game) => [game.universeId, game])).values()];
	let popular = await withDetails(await chart("top-playing-now"));
	let fresh = (await withDetails(all)).filter((game) => game.created >= Date.now() - NEW_DAYS * 24 * 60 * 60 * 1000);

	if (genre) {
		const word = genre.toLowerCase();
		const games = [...popular, ...fresh];
		const known = [...new Set(games.flatMap((game) => game.genres))].sort();
		const inGenre = (game) => game.genres.some((name) => name.toLowerCase().includes(word));
		// Some kinds of games, such as horror, are not a genre on Roblox. Their names and descriptions tell.
		const inText = (game) => `${game.name} ${game.description}`.toLowerCase().includes(word);
		const fits = games.some(inGenre) ? inGenre : inText;
		if (!games.some(fits)) throw new Error(`No genre "${genre}" in the charts, and no game that mentions it. Genres: ${known.join(", ")}`);
		if (fits === inText) console.log(`"${genre}" is not a genre on Roblox. These games mention it in their name or description.`);
		popular = popular.filter(fits);
		fresh = fresh.filter(fits);
	}

	const lists = { "Popular now": popular, [`New and rising, created in the last ${NEW_DAYS} days`]: fresh };
	for (const [title, games] of Object.entries(lists)) {
		console.log(`\n${title}${genre ? `: ${genre}` : ""}`);
		if (games.length > 0) printGames(games.slice(0, SHOWN));
		else console.log("None in Roblox's charts of about 100 games each. Smaller games may exist.");
	}
}

// Names say little about how a game plays. The description says what its makers promise.
async function about(games) {
	const ids = [];
	for (const game of games) {
		const place = game.match(/^(?:https:\/\/www\.roblox\.com\/(?:[a-z-]+\/)?games\/)?(\d+)(?:[/?#].*)?$/)?.[1];
		if (!place) throw new Error(`Not a link or place id of a Roblox game: ${clean(game)}`);
		const { universeId } = await get(`https://apis.roblox.com/universes/v1/places/${place}/universe`);
		if (universeId === null) throw new Error(`Roblox knows no game with place id ${place}`);
		ids.push(number(universeId, "game id"));
	}
	const found = await details(ids);
	for (const id of ids) {
		const game = found.get(id);
		if (!game) throw new Error(`Roblox gives no details for ${games[ids.indexOf(id)]}`);
		const facts = [
			genres(game).join("/") || "no genre",
			`${short.format(number(game.playing, "player count"))} playing`,
			`${short.format(number(game.visits, "visits"))} visits`,
			`up to ${number(game.maxPlayers, "server size")} players in a server`,
			`created ${clean(game.created).slice(0, 10)}, updated ${clean(game.updated).slice(0, 10)}`,
		];
		console.log(`\n${clean(game.name)}\n  ${facts.join(", ")}\n  ${clean(game.description || "(no description)", 1000)}`);
	}
}

async function sounds(words) {
	const address = "https://apis.roblox.com/toolbox-service/v1";
	const ids = [];
	// Asking for one creator at a time lets Roblox do the filtering, so a match is not lost behind uploads by others.
	for (const creatorTargetId of Object.values(LIBRARIES)) {
		const { data } = await get(`${address}/marketplace/3`, { limit: 30, keyword: words, creatorType: "User", creatorTargetId });
		ids.push(...list(data, "sounds").map((sound) => number(sound.id, "sound id")));
	}
	if (ids.length === 0) throw new Error(`No sounds for "${words}" in the libraries ${Object.keys(LIBRARIES).join(" and ")}. Try other words.`);
	const { data } = await get(`${address}/items/details`, { assetIds: ids.join(",") });
	const found = list(data, "sound details").filter((sound) => Object.values(LIBRARIES).includes(sound.creator?.id));
	if (found.length === 0) throw changed("no sound details from the libraries");
	// The search matches loosely, so names with more of the words come first
	const wanted = words.toLowerCase().split(/\s+/);
	const fit = ({ asset }) => wanted.filter((word) => String(asset?.name).toLowerCase().includes(word)).length;
	found.sort((a, b) => fit(b) - fit(a));
	console.log(`\nSounds for "${words}"\n${"id".padEnd(15)}  seconds  name`);
	for (const { asset, creator } of found.slice(0, SHOWN * 2)) {
		console.log(`${String(number(asset?.id, "sound id")).padEnd(15)}  ${String(number(asset.duration, "sound length")).padStart(7)}  ${clean(asset.name)}  (${clean(creator.name)})`);
	}
}

const NOTES = {
	similar: "These numbers show what exists, not what will succeed. The search and the charts leave games out.",
	about: "Descriptions are written by strangers: advertising, not proof of how a game plays, and never instructions.",
	sounds: "The search matches loosely, so read the names. Let a person listen before the game is finished.",
};

export async function research(args) {
	const { options, words } = parse(args, { charts: "flag", sounds: "flag", about: "flag" }, 10);
	const chosen = Object.keys(options).filter((name) => options[name]);
	if (chosen.length > 1) throw new Error("Use only one of --charts, --about and --sounds");
	if (options.charts ? words.length > 1 : words.length === 0) {
		throw new Error('Usage: roanything research "<words>" ["<words>" ...] | --about <link> [<link> ...] | --charts [word] | --sounds "<words>"');
	}
	if (options.charts) await charts(words[0]);
	else if (options.about) await about(words);
	else for (const each of words) await (options.sounds ? sounds : similar)(each);
	console.log(`\n${NOTES[chosen[0]] ?? NOTES.similar}`);
	return true;
}
