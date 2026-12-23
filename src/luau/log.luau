-- Runs inside the game. Remembers errors and warnings from now on, plus the ones already in the log.
local LogService = game:GetService("LogService")
if _G.roAnythingLog then
	return true
end
local log = { errors = {}, warnings = {}, seen = {} }
_G.roAnythingLog = log
local function add(message, kind)
	-- Roblox marks messages from its own interface scripts; those are not about this game.
	if log.seen[message] or string.sub(message, 1, 8) == "[Roblox]" then
		return
	end
	-- attackRemotes also fires remotes that only the server sends on, where nobody is meant to listen.
	if log.attacked and string.find(message, "forget to implement OnServerEvent", 1, true) then
		return
	end
	-- A remote that never appears only warns, but the script waiting for it is stuck.
	local stuck = kind == Enum.MessageType.MessageWarning and string.find(message, "Infinite yield possible", 1, true)
	local list = if kind == Enum.MessageType.MessageError or stuck
		then log.errors
		elseif kind == Enum.MessageType.MessageWarning then log.warnings
		else nil
	if list and #list < 50 then
		log.seen[message] = true
		table.insert(list, message)
	end
end
LogService.MessageOut:Connect(add)
local history = LogService:GetLogHistory()
for _, entry in history do
	add(entry.message, entry.messageType)
end
if #history >= 512 then
	add("The log was full before the test could read it, so early errors may be missing. Print less.", Enum.MessageType.MessageError)
end
return true
