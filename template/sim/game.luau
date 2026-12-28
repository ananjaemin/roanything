-- Tells "roanything sim" how to play this game and how often each bot should win.
local Rules = require("../src/shared/Rules")

local SECONDS = 0.1

-- Taps the firefly, but hits a random cell some of the time, like a person does.
local function chaser(mistakes: number)
	return function(state)
		return if math.random() < mistakes then math.random(1, Rules.CELLS) else state.target
	end
end

return {
	games = 500, -- at most, for each bot
	secondsPerStep = SECONDS,
	new = function(seed) -- also gets the bot, so that bots can differ in team size
		local state = Rules.new(seed)
		Rules.start(state)
		return state
	end,
	status = function(state)
		return state.phase -- must be "playing", "won" or "lost"
	end,
	step = function(state)
		Rules.step(state, SECONDS)
	end,
	act = Rules.tap,
	-- Optional. What "sim --bot beginner --seed 7" prints after each action.
	describe = function(state)
		return `caught {state.caught}, lives {state.lives}, {string.format("%.1f", state.timeLeft)}s left`
	end,
	-- Optional. Counted over all games of a bot, to see where rounds are lost.
	ending = function(state)
		return if state.phase == "won" then "won" else `lost with {state.caught // 5 * 5} or more caught`
	end,
	-- Optional. Each of these gets a bot that does nothing else and should almost never win.
	spam = { ["taps the middle"] = 13 },
	-- every: steps between actions. win: lowest and highest acceptable win rate, from 0 to 1.
	bots = {
		{ name = "does nothing", every = 1, win = { 0, 0 }, think = function() return nil end },
		{ name = "taps anywhere", every = 3, win = { 0, 0.02 }, think = function() return math.random(1, Rules.CELLS) end },
		{ name = "beginner", every = 10, win = { 0.2, 0.6 }, think = chaser(0.2) },
		{ name = "practiced", every = 7, win = { 0.7, 0.98 }, think = chaser(0.1) },
	},
}
