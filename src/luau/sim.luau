-- Copied into .roanything/ by "roanything sim". Plays sim/game.luau with its bots.
local fs = require("@lune/fs")
local process = require("@lune/process")
local serde = require("@lune/serde")
local game = require("../sim/game")

local games = tonumber(process.args[1]) or game.games or 500
local firstSeed = tonumber(process.args[2]) or 1
local showBot, showSeed = process.args[3], tonumber(process.args[4])
local maxSteps = game.maxSteps or 100000

local function need(condition, message)
	if not condition then
		error("sim/game.luau: " .. message, 0)
	end
end
local function isRate(value)
	return type(value) == "number" and value >= 0 and value <= 1
end

for _, name in { "new", "status", "step", "act" } do
	need(type(game[name]) == "function", `{name} must be a function`)
end
need(type(game.secondsPerStep) == "number" and game.secondsPerStep > 0, "secondsPerStep must be a number above 0")
need(type(game.bots) == "table" and #game.bots >= 2, "bots needs at least two bots")

need(showBot or (games >= 100 and games % 1 == 0), "games must be a whole number of at least 100, or the win rates mean nothing")

need(game.ending == nil or type(game.ending) == "function", "ending must be a function")

local bots, fastest, names = {}, math.huge, {}
for _, bot in game.bots do
	need(type(bot.name) == "string" and not names[bot.name], "every bot needs its own name")
	names[bot.name] = true
	need(type(bot.think) == "function", `{bot.name}: think must be a function`)
	need(type(bot.every) == "number" and bot.every >= 1 and bot.every % 1 == 0, `{bot.name}: every must be a whole number above 0`)
	need(
		type(bot.win) == "table" and isRate(bot.win[1]) and isRate(bot.win[2]) and bot.win[1] <= bot.win[2],
		`{bot.name}: win must be \{ lowest, highest } between 0 and 1`
	)
	fastest = math.min(fastest, bot.every)
	table.insert(bots, bot)
end
-- One bot per listed action that does nothing else, to catch games you win by mashing one button.
for name, action in game.spam or {} do
	need(type(name) == "string", 'spam must look like { ["name of action"] = action }')
	table.insert(bots, {
		name = "only " .. name,
		every = fastest,
		win = { 0, game.spamMaxWin or 0.1 },
		think = function()
			return action
		end,
	})
end

local function statusOf(state)
	local status = game.status(state)
	need(
		status == "playing" or status == "won" or status == "lost",
		`status returned {tostring(status)}, but must return "playing", "won" or "lost"`
	)
	return status
end

local function playRound(bot, seed, show)
	-- Same seed for every bot, so they face the same rounds and a rerun gives the same numbers.
	math.randomseed(seed)
	local state = game.new(seed, bot)
	local steps, status = 0, statusOf(state)
	need(status == "playing", "new must return a round that has started")
	while status == "playing" and steps < maxSteps do
		steps += 1
		if steps % bot.every == 0 then
			local action = bot.think(state)
			if action ~= nil then
				game.act(state, action)
				if show then
					show(steps, action, state)
				end
			end
		end
		status = statusOf(state)
		if status == "playing" then
			game.step(state)
			status = statusOf(state)
		end
	end
	return status, steps, state
end

-- { move = 1, press = false } reads better than JSON when there is one line per action
local function short(value)
	if type(value) ~= "table" then
		return tostring(value)
	end
	local parts = {}
	for key, each in value do
		table.insert(parts, `{key}={short(each)}`)
	end
	table.sort(parts)
	return table.concat(parts, " ")
end

if showBot then
	for _, bot in bots do
		if bot.name == showBot then
			local function describe(state)
				return if game.describe then game.describe(state) else serde.encode("json", state)
			end
			local status, steps = playRound(bot, showSeed, function(step, action, state)
				print(string.format("%6.1fs  %-24s %s", step * game.secondsPerStep, short(action), describe(state)))
			end)
			print(string.format("%s after %.1fs", if status == "playing" then "never ended" else status, steps * game.secondsPerStep))
			return
		end
	end
	need(false, `no bot named {showBot}`)
end

-- looks["150"][wins + 1] is where the true win rate probably is after 150 games with this many wins
local looks = serde.decode("json", fs.readFile(".roanything/sim-looks.json"))
local results = {}
for _, bot in bots do
	local wins, stalled, steps, played = 0, 0, 0, games
	local example, endings = {}, {}
	for seed = firstSeed, firstSeed + games - 1 do
		local status, taken, state = playRound(bot, seed)
		if game.ending then
			local ending = game.ending(state)
			need(type(ending) == "string", "ending must return a text")
			endings[ending] = (endings[ending] or 0) + 1
		end
		steps += taken
		example[status] = example[status] or seed
		if status == "won" then
			wins += 1
		elseif status == "playing" then
			stalled += 1
			if stalled >= 3 then
				-- Endless rounds are slow and already a failure
				played = seed - firstSeed + 1
				break
			end
		end
		-- Stop when that is wholly inside or outside the wanted range: more games would not change the verdict
		local look = looks[tostring(seed - firstSeed + 1)]
		if look then
			local least, most = tonumber(look[wins + 1][1]), tonumber(look[wins + 1][2])
			if (least >= bot.win[1] and most <= bot.win[2]) or most < bot.win[1] or least > bot.win[2] then
				played = seed - firstSeed + 1
				break
			end
		end
	end
	table.insert(results, {
		name = bot.name,
		wins = wins,
		stalled = stalled,
		seconds = steps / played * game.secondsPerStep,
		low = bot.win[1],
		high = bot.win[2],
		wonSeed = example.won,
		lostSeed = example.lost,
		stalledSeed = example.playing,
		games = played,
		endings = if game.ending then endings else nil,
	})
end
fs.writeFile(".roanything/sim-output.json", serde.encode("json", { firstSeed = firstSeed, bots = results }))
