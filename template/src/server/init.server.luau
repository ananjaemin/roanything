local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local Workspace = game:GetService("Workspace")

local Rules = require(ReplicatedStorage.Shared.Rules)

local TICK = 0.1
local TAPS_PER_SECOND = 10

local function remote(name: string): RemoteEvent
	local event = Instance.new("RemoteEvent")
	event.Name = name
	event.Parent = ReplicatedStorage
	return event
end
local startEvent, tapEvent, stateEvent = remote("Start"), remote("Tap"), remote("State")

local state = Rules.new(os.time())
local sentVersion = 0
local taps: { [Player]: number } = {}

local function view()
	return { phase = state.phase, target = state.target, caught = state.caught, lives = state.lives }
end

startEvent.OnServerEvent:Connect(function(player)
	Rules.start(state)
	stateEvent:FireClient(player, view())
end)

tapEvent.OnServerEvent:Connect(function(player, cell: unknown)
	local left = taps[player] or TAPS_PER_SECOND
	if left < 1 then
		return
	end
	taps[player] = left - 1
	Rules.tap(state, cell)
end)

Players.PlayerRemoving:Connect(function(player)
	taps[player] = nil
end)

local waited = 0
RunService.Heartbeat:Connect(function(delta)
	waited += delta
	while waited >= TICK do
		waited -= TICK
		for player, left in taps do
			taps[player] = math.min(TAPS_PER_SECOND, left + TAPS_PER_SECOND * TICK)
		end
		-- Playtests slow the clock down, because a script driving Studio reacts slower than a person.
		local scale = if RunService:IsStudio() then Workspace:GetAttribute("TimeScale") else nil
		Rules.step(state, TICK * (if type(scale) == "number" then scale else 1))
	end
	if state.version ~= sentVersion then
		sentVersion = state.version
		stateEvent:FireAllClients(view())
	end
end)
