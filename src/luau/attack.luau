-- Runs in the client. Sends what a cheater could send to every remote. SKIP is filled in by the caller.
local LONG = string.rep("x", 5000)
local bad = {
	0 / 0, math.huge, -math.huge, -1, 0, 1.5, 2 ^ 53, "", LONG, true, {}, { { {} } },
	{ type = 0 / 0, id = -1, amount = math.huge }, Vector3.new(0 / 0, 0, 0), workspace, game:GetService("Players").LocalPlayer,
}
local remotes, names, failures = {}, {}, {}
for _, remote in game:GetDescendants() do
	if not remote:IsA("RemoteFunction") and not remote:IsA("BaseRemoteEvent") then
		continue
	end
	local inGame = remote:IsDescendantOf(game:GetService("ReplicatedStorage")) or remote:IsDescendantOf(workspace)
	-- Roblox adds this folder itself
	if inGame and not SKIP[remote.Name] and not remote:FindFirstAncestor("DefaultChatSystemChatEvents") then
		table.insert(remotes, remote)
		table.insert(names, remote.Name)
	end
end

local function send(...)
	local arguments = table.pack(...)
	for _, remote in remotes do
		if remote:IsA("RemoteFunction") then
			task.spawn(function()
				local ok, message = pcall(remote.InvokeServer, remote, table.unpack(arguments, 1, arguments.n))
				if not ok then
					table.insert(failures, `{remote.Name}: {message}`)
				end
			end)
		elseif arguments[1] ~= LONG or not remote:IsA("UnreliableRemoteEvent") then
			remote:FireServer(...)
		end
	end
end
-- Slowly first: a rate limit would otherwise drop most values before the game sees them.
send()
for _, value in bad do
	task.wait(0.15)
	send(value)
	task.wait(0.15)
	send(value, value, value)
end
for _ = 1, 100 do
	send(1)
end
task.wait(1)
return { names = names, failures = failures }
