-- Runs in the client. Describes the moment a playtest failed: positions, attributes and the texts on the screen.
local Players = game:GetService("Players")
local lines = {}
local function attributes(item)
	local found = {}
	for name, value in item:GetAttributes() do
		if name ~= "RoAnythingTest" then
			table.insert(found, `{name}={value}`)
		end
	end
	table.sort(found)
	if #found > 0 then
		table.insert(lines, `{item.Name}: {string.sub(table.concat(found, ", "), 1, 600)}`)
	end
end

attributes(workspace)
attributes(game:GetService("ReplicatedStorage"))
for _, player in Players:GetPlayers() do
	attributes(player)
	local character = player.Character
	if character then
		local at = character:GetPivot().Position
		table.insert(lines, string.format("%s is at %.1f, %.1f, %.1f", player.Name, at.X, at.Y, at.Z))
	end
end

local screen = workspace.CurrentCamera.ViewportSize
local texts = {}
for _, item in Players.LocalPlayer.PlayerGui:GetDescendants() do
	if not (item:IsA("TextLabel") or item:IsA("TextButton")) or item.Text == "" or item.TextTransparency > 0.9 then
		continue
	end
	local at, above = item.AbsolutePosition, item
	while above and not above:IsA("LayerCollector") and (not above:IsA("GuiObject") or above.Visible) do
		above = above.Parent
	end
	if above and above:IsA("ScreenGui") and above.Enabled and at.X < screen.X and at.Y < screen.Y and #texts < 40 then
		table.insert(texts, `{item.Name} "{string.sub(item.ContentText, 1, 120)}"`)
	end
end
if #texts > 0 then
	table.insert(lines, `On the screen: {table.concat(texts, ", ")}`)
end
return lines
