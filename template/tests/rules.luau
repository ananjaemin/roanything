local process = require("@lune/process")
local Rules = require("../src/shared/Rules")

local failed = 0
local function test(name, check)
	local ok, message = pcall(check)
	print(`{if ok then "ok  " else "FAIL"} {name}{if ok then "" else "\n     " .. tostring(message)}`)
	failed += if ok then 0 else 1
end
local function playing(seed)
	local state = Rules.new(seed or 1)
	Rules.start(state)
	return state
end

test("catching every firefly wins", function()
	local state = playing()
	for _ = 1, Rules.GOAL do
		Rules.tap(state, state.target)
	end
	assert(state.phase == "won" and state.caught == Rules.GOAL)
end)

test("doing nothing loses", function()
	local state = playing()
	for _ = 1, 1000 do
		Rules.step(state, 0.1)
	end
	assert(state.phase == "lost" and state.lives == 0)
end)

test("a wrong tap costs time and catches nothing", function()
	local state = playing()
	local before = state.timeLeft
	Rules.tap(state, state.target % Rules.CELLS + 1)
	assert(state.caught == 0 and state.timeLeft < before)
end)

test("the same seed gives the same round", function()
	local a, b = playing(7), playing(7)
	for _ = 1, 10 do
		assert(a.target == b.target)
		Rules.tap(a, a.target)
		Rules.tap(b, b.target)
	end
end)

test("broken input changes nothing", function()
	local state = playing()
	local before = table.clone(state)
	for _, value in { 0 / 0, math.huge, -1, 0, 1.5, 26, "3", true, {} } :: { any } do
		Rules.tap(state, value)
	end
	Rules.tap(state, nil)
	for key, value in before :: any do
		assert((state :: any)[key] == value, key)
	end
end)

process.exit(if failed > 0 then 1 else 0)
