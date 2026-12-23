-- Catch the firefly before it flies off. Plain Luau only: tests, bots and the server all run this file.
export type State = {
	phase: "ready" | "playing" | "won" | "lost",
	target: number,
	timeLeft: number,
	caught: number,
	lives: number,
	seed: number,
	version: number, -- goes up when there is something new to draw
}

local Rules = {
	CELLS = 25,
	GOAL = 15,
	LIVES = 3,
	FIRST_WINDOW = 2.4, -- seconds to catch the first firefly
	LAST_WINDOW = 1.1, -- seconds to catch the last one
	MISS_COST = 0.6, -- a wrong tap costs time, so tapping everywhere does not work
}

local function moveFirefly(state: State)
	local before = state.target
	repeat
		state.seed = state.seed * 48271 % 2147483647
		state.target = state.seed % Rules.CELLS + 1
	until state.target ~= before
	local progress = state.caught / (Rules.GOAL - 1)
	state.timeLeft = Rules.FIRST_WINDOW + (Rules.LAST_WINDOW - Rules.FIRST_WINDOW) * progress
	state.version += 1
end

function Rules.new(seed: number): State
	return {
		phase = "ready",
		target = 0,
		timeLeft = 0,
		caught = 0,
		lives = Rules.LIVES,
		seed = math.floor(seed) % 2147483646 + 1,
		version = 1,
	}
end

function Rules.start(state: State)
	if state.phase == "playing" then
		return
	end
	state.phase = "playing"
	state.caught = 0
	state.lives = Rules.LIVES
	moveFirefly(state)
end

-- cell comes from a player, so it can be anything
function Rules.tap(state: State, cell: unknown)
	if state.phase ~= "playing" or type(cell) ~= "number" then
		return
	end
	if cell ~= cell or cell % 1 ~= 0 or cell < 1 or cell > Rules.CELLS then
		return
	end
	if cell ~= state.target then
		state.timeLeft -= Rules.MISS_COST
		return
	end
	state.caught += 1
	if state.caught >= Rules.GOAL then
		state.phase = "won"
		state.version += 1
	else
		moveFirefly(state)
	end
end

function Rules.step(state: State, seconds: number)
	if state.phase ~= "playing" then
		return
	end
	state.timeLeft -= seconds
	if state.timeLeft > 0 then
		return
	end
	state.lives -= 1
	if state.lives <= 0 then
		state.phase = "lost"
		state.version += 1
	else
		moveFirefly(state)
	end
end

return Rules
