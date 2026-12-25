-- Runs in the client. Finds the item that PATH names and makes sure a player could press it now.
local current = game:GetService("Players")
for index, name in string.split(PATH, ".") do
	local parent = current
	current = if index == 1 and name == "LocalPlayer" then parent.LocalPlayer else parent:FindFirstChild(name)
	if not current then
		local names = {}
		for _, child in parent:GetChildren() do
			if not table.find(names, child.Name) and #names < 30 then
				table.insert(names, child.Name)
			end
		end
		error(`{PATH}: nothing named {name} in {parent.Name}. It has: {table.concat(names, ", ")}`, 0)
	end
end
if current:IsA("GuiObject") then
	local above = current
	while above and not above:IsA("LayerCollector") do
		if above:IsA("GuiObject") and not above.Visible then
			error(`{PATH}: {if above == current then "it" else above.Name} is not visible, so a player cannot press it`, 0)
		end
		above = above.Parent
	end
	if above and not above.Enabled then
		error(`{PATH}: {above.Name} is not enabled, so a player cannot press it`, 0)
	end
end
