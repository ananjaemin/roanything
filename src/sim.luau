-- Copied into .roblox-anything/ by "roblox-anything sim". Plays sim/game.luau with its bots.
local fs = require("@lune/fs")
local process = require("@lune/process")
local serde = require("@lune/serde")
local game = require("../sim/game")

local games = tonumber(process.args[1]) or game.games or 200
local maxSteps = game.maxSteps or 100000
local results = {}

for _, bot in game.bots do
	local wins, stalled, seconds = 0, 0, 0
	for seed = 1, games do
		-- Same seed for every bot, so they face the same rounds and a rerun gives the same numbers.
		math.randomseed(seed)
		local state = game.new(seed)
		local steps = 0
		while game.status(state) == "playing" and steps < maxSteps do
			steps += 1
			if steps % bot.every == 0 then
				local action = bot.think(state)
				if action ~= nil then
					game.act(state, action)
				end
			end
			if game.status(state) == "playing" then
				game.step(state)
			end
		end
		local status = game.status(state)
		if status == "won" then
			wins += 1
		elseif status == "playing" then
			stalled += 1
		end
		seconds += steps * game.secondsPerStep
	end
	table.insert(results, {
		name = bot.name,
		winRate = wins / games,
		seconds = seconds / games,
		stalled = stalled,
		low = bot.win[1],
		high = bot.win[2],
	})
end

fs.writeFile(".roblox-anything/sim-output.json", serde.encode("json", { games = games, bots = results }))
