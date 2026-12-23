-- Tells "roblox-anything sim" how to play this game and how often each bot should win.
local Rules = require("../src/shared/Rules")

local SECONDS = 0.1

-- Taps the firefly, but hits a random cell some of the time, like a person does.
local function chaser(mistakes: number)
	return function(state)
		return if math.random() < mistakes then math.random(1, Rules.CELLS) else state.target
	end
end

return {
	games = 500,
	secondsPerStep = SECONDS,
	new = function(seed)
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
	-- every: steps between actions. win: lowest and highest acceptable win rate.
	bots = {
		{ name = "does nothing", every = 1, win = { 0, 0 }, think = function() return nil end },
		{ name = "taps anywhere", every = 3, win = { 0, 0.02 }, think = function() return math.random(1, Rules.CELLS) end },
		{ name = "beginner", every = 10, win = { 0.2, 0.6 }, think = chaser(0.2) },
		{ name = "practiced", every = 7, win = { 0.7, 0.98 }, think = chaser(0.1) },
	},
}
