local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local Workspace = game:GetService("Workspace")

local Rules = require(ReplicatedStorage.Shared.Rules)

local TICK = 0.1
local TAPS_PER_SECOND = 10

-- Everyone plays their own round, so nobody can spoil it for others.
type Seat = { state: Rules.State, sentVersion: number, taps: number }
local seats: { [Player]: Seat } = {}

local function remote(name: string): RemoteEvent
	local event = Instance.new("RemoteEvent")
	event.Name = name
	event.Parent = ReplicatedStorage
	return event
end
local startEvent, tapEvent, stateEvent = remote("Start"), remote("Tap"), remote("State")

local function join(player: Player)
	seats[player] = {
		state = Rules.new(os.time() + player.UserId),
		sentVersion = 0,
		taps = TAPS_PER_SECOND,
	}
end
Players.PlayerAdded:Connect(join)
for _, player in Players:GetPlayers() do
	join(player)
end
Players.PlayerRemoving:Connect(function(player)
	seats[player] = nil
end)

startEvent.OnServerEvent:Connect(function(player)
	local seat = seats[player]
	if seat then
		Rules.start(seat.state)
	end
end)

tapEvent.OnServerEvent:Connect(function(player, cell: unknown)
	local seat = seats[player]
	if not seat or seat.taps < 1 then
		return
	end
	seat.taps -= 1
	Rules.tap(seat.state, cell)
end)

local waited = 0
RunService.Heartbeat:Connect(function(delta)
	waited += delta
	while waited >= TICK do
		waited -= TICK
		-- Playtests slow the clock down, because a script driving Studio reacts slower than a person.
		local scale = if RunService:IsStudio() then Workspace:GetAttribute("TimeScale") else nil
		for _, seat in seats do
			seat.taps = math.min(TAPS_PER_SECOND, seat.taps + TAPS_PER_SECOND * TICK)
			Rules.step(seat.state, TICK * (if type(scale) == "number" then scale else 1))
		end
	end
	for player, seat in seats do
		local state = seat.state
		if state.version ~= seat.sentVersion then
			seat.sentVersion = state.version
			stateEvent:FireClient(player, {
				phase = state.phase,
				target = state.target,
				caught = state.caught,
				lives = state.lives,
			})
		end
	end
end)
