-- Runs in the client. Finds buttons and texts a player could not use on this screen.
local Players = game:GetService("Players")
local StarterGui = game:GetService("StarterGui")
local TextChatService = game:GetService("TextChatService")

local SMALLEST = 40 -- pixels; phone guidelines ask for 44 to 48
local size = workspace.CurrentCamera.ViewportSize
-- The whole screen in the coordinates that AbsolutePosition uses, also on phones with a notch
local screen = game:GetService("GuiService"):GetInsetArea(Enum.ScreenInsets.None)
local problems, buttons, texts = {}, {}, {}

-- Older games get Roblox's chat as a ScreenGui next to the game's own ones.
local playerScripts = Players.LocalPlayer:FindFirstChild("PlayerScripts")
local oldChat = if playerScripts and playerScripts:FindFirstChild("ChatScript")
	then Players.LocalPlayer.PlayerGui:FindFirstChild("Chat")
	else nil

local function shown(item)
	local current = item
	while current and not current:IsA("LayerCollector") do
		if current:IsA("GuiObject") and not current.Visible then
			return false
		end
		current = current.Parent
	end
	return current ~= nil and current:IsA("ScreenGui") and current.Enabled
end
local function box(item)
	return { name = item.Name, item = item, min = item.AbsolutePosition, max = item.AbsolutePosition + item.AbsoluteSize }
end
local function overlap(a, b)
	local width = math.min(a.max.X, b.max.X) - math.max(a.min.X, b.min.X)
	local height = math.min(a.max.Y, b.max.Y) - math.max(a.min.Y, b.min.Y)
	return width > 4 and height > 4
end

-- Where the letters are, which is often much less than the whole label
local function letters(item)
	local size = Vector2.new(math.min(item.TextBounds.X, item.AbsoluteSize.X), math.min(item.TextBounds.Y, item.AbsoluteSize.Y))
	local spare = item.AbsoluteSize - size
	local x = if item.TextXAlignment == Enum.TextXAlignment.Left then 0 elseif item.TextXAlignment == Enum.TextXAlignment.Right then 1 else 0.5
	local y = if item.TextYAlignment == Enum.TextYAlignment.Top then 0 elseif item.TextYAlignment == Enum.TextYAlignment.Bottom then 1 else 0.5
	local min = item.AbsolutePosition + Vector2.new(spare.X * x, spare.Y * y)
	return { name = item.Name, item = item, min = min, max = min + size }
end
-- What is scrolled out of a list cannot be seen
local function clip(area)
	local around = area.item:FindFirstAncestorWhichIsA("ScrollingFrame")
	if around then
		area.min = area.min:Max(around.AbsolutePosition)
		area.max = area.max:Min(around.AbsolutePosition + around.AbsoluteSize)
	end
	return area
end
-- Something solid in front, such as an open window, makes what is behind it unimportant for now
local function hidden(item)
	local middle = item.AbsolutePosition + item.AbsoluteSize / 2
	for _, front in Players.LocalPlayer.PlayerGui:GetGuiObjectsAtPosition(middle.X, middle.Y) do
		if front == item or front:IsDescendantOf(item) then
			return false
		end
		-- A button on top of another button is a mistake, not a window
		local onButton = front:IsA("GuiButton") or front:FindFirstAncestorWhichIsA("GuiButton")
		if not onButton and front.BackgroundTransparency < 0.5 and not item:IsDescendantOf(front) then
			return true
		end
	end
	return false
end
local function related(a, b)
	return a:IsDescendantOf(b) or b:IsDescendantOf(a)
end

for _, item in Players.LocalPlayer.PlayerGui:GetDescendants() do
	if not item:IsA("GuiObject") or not shown(item) or (oldChat and item:IsDescendantOf(oldChat)) then
		continue
	end
	local isText = item:IsA("TextLabel") or item:IsA("TextButton")
	if isText and item.Text ~= "" and not item.TextFits then
		table.insert(problems, `{item.Name}: text does not fit`)
	end
	if hidden(item) then
		continue
	end
	if isText and item.Text ~= "" and item.TextTransparency < 0.9 then
		table.insert(texts, clip(letters(item)))
	end
	if not item:IsA("GuiButton") or not item.Active or item:FindFirstAncestorWhichIsA("ScrollingFrame") then
		continue
	end
	if item.Modal and item.BackgroundTransparency >= 1 and not (isText and item.Text ~= "") then
		continue -- nobody taps it: it frees the mouse in first person
	end
	local area = box(item)
	table.insert(buttons, area)
	if math.min(item.AbsoluteSize.X, item.AbsoluteSize.Y) < SMALLEST then
		table.insert(
			problems,
			string.format("%s: too small to tap (%dx%d)", item.Name, item.AbsoluteSize.X, item.AbsoluteSize.Y)
		)
	end
	if area.min.X < screen.Min.X - 1 or area.min.Y < screen.Min.Y - 1 or area.max.X > screen.Max.X + 1 or area.max.Y > screen.Max.Y + 1 then
		table.insert(problems, `{item.Name}: partly off the screen`)
	end
end
for i, a in buttons do
	for j = i + 1, #buttons do
		local b = buttons[j]
		if overlap(a, b) and not related(a.item, b.item) then
			table.insert(problems, `{a.name} and {b.name} overlap`)
		end
	end
end
for i, text in texts do
	for _, button in buttons do
		if text.item ~= button.item and overlap(text, button) and not related(text.item, button.item) then
			table.insert(problems, `{text.name}: its text overlaps the button {button.name}`)
		end
	end
	for j = i + 1, #texts do
		local other = texts[j]
		if not text.item:IsA("GuiButton") and not other.item:IsA("GuiButton") and overlap(text, other) then
			table.insert(problems, `{text.name} and {other.name}: their texts overlap`)
		end
	end
end
local chat = if oldChat then oldChat:FindFirstChildOfClass("Frame") else TextChatService:FindFirstChildOfClass("ChatWindowConfiguration")
local chatShown = chat and (if oldChat then shown(chat) else chat.Enabled)
if chatShown and not oldChat then
	-- A folded window keeps its last size
	local ready, open = pcall(StarterGui.GetCore, StarterGui, "ChatActive")
	chatShown = not (ready and open == false)
end
if chatShown and StarterGui:GetCoreGuiEnabled(Enum.CoreGuiType.Chat) and chat.AbsoluteSize.X > 0 then
	local window = box(chat)
	for _, button in buttons do
		if overlap(button, window) then
			table.insert(problems, `{button.name}: under the chat window, which takes the clicks`)
		end
	end
end
return { problems = problems, buttons = #buttons, texts = #texts, width = size.X, height = size.Y }
