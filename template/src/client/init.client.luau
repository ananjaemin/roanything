local GuiService = game:GetService("GuiService")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local StarterGui = game:GetService("StarterGui")
local UserInputService = game:GetService("UserInputService")

local Rules = require(ReplicatedStorage.Shared.Rules)
local startEvent = ReplicatedStorage:WaitForChild("Start") :: RemoteEvent
local tapEvent = ReplicatedStorage:WaitForChild("Tap") :: RemoteEvent
local stateEvent = ReplicatedStorage:WaitForChild("State") :: RemoteEvent

local DARK, LIT = Color3.fromRGB(28, 46, 42), Color3.fromRGB(255, 214, 92)
local TITLES = {
	ready = "Catch the firefly",
	playing = "",
	won = "All caught!",
	lost = "They flew away",
}

-- The chat window sits over the top left and takes the clicks meant for the cells below it.
StarterGui:SetCoreGuiEnabled(Enum.CoreGuiType.Chat, false)

local gui = Instance.new("ScreenGui")
gui.Name = "Game"
gui.ResetOnSpawn = false

local background = Instance.new("Frame")
background.Name = "Background"
background.Position = UDim2.fromOffset(0, -100) -- also covers the strip behind the top bar
background.Size = UDim2.new(1, 0, 1, 100)
background.BackgroundColor3 = Color3.fromRGB(12, 20, 24)
background.Parent = gui

local status = Instance.new("TextLabel")
status.Name = "Status"
status.AnchorPoint = Vector2.new(0.5, 0)
status.Position = UDim2.fromScale(0.5, 0.01)
status.Size = UDim2.fromScale(0.9, 0.09)
status.BackgroundTransparency = 1
status.TextColor3 = Color3.new(1, 1, 1)
status.TextScaled = true
status.Font = Enum.Font.GothamBold
status.Parent = gui

local field = Instance.new("Frame")
field.Name = "Field"
field.AnchorPoint = Vector2.new(0.5, 1)
field.Position = UDim2.fromScale(0.5, 0.98)
field.Size = UDim2.fromScale(0.94, 0.86)
field.BackgroundTransparency = 1
field.Parent = gui
local square = Instance.new("UIAspectRatioConstraint")
square.Parent = field
local grid = Instance.new("UIGridLayout")
grid.CellSize = UDim2.fromScale(0.18, 0.18)
grid.CellPadding = UDim2.fromScale(0.025, 0.025)
grid.SortOrder = Enum.SortOrder.LayoutOrder
grid.Parent = field

local cells: { TextButton } = {}
for index = 1, Rules.CELLS do
	local cell = Instance.new("TextButton")
	cell.Name = "Cell" .. index
	cell.LayoutOrder = index
	cell.Text = ""
	cell.BackgroundColor3 = DARK
	local corner = Instance.new("UICorner")
	corner.CornerRadius = UDim.new(0.2, 0)
	corner.Parent = cell
	cell.Activated:Connect(function()
		tapEvent:FireServer(index)
	end)
	cell.Parent = field
	cells[index] = cell
end

local play = Instance.new("TextButton")
play.Name = "Play"
play.AnchorPoint = Vector2.new(0.5, 0.5)
play.Position = UDim2.fromScale(0.5, 0.55)
play.Size = UDim2.fromOffset(220, 72)
play.BackgroundColor3 = LIT
play.TextColor3 = Color3.fromRGB(12, 20, 24)
play.TextSize = 28
play.Font = Enum.Font.GothamBold
play.Text = "Play"
play.Activated:Connect(function()
	startEvent:FireServer()
end)
play.Parent = gui

local function draw(state)
	local playing = state.phase == "playing"
	play.Visible = not playing
	field.Visible = playing
	if UserInputService.GamepadEnabled then
		GuiService.SelectedObject = if playing then cells[13] else play
	end
	status.Text = if playing then `{state.caught} / {Rules.GOAL}     Lives {state.lives}` else TITLES[state.phase]
	for index, cell in cells do
		cell.BackgroundColor3 = if playing and index == state.target then LIT else DARK
	end
	-- Playtests read these instead of guessing from pixels
	gui:SetAttribute("Phase", state.phase)
	gui:SetAttribute("Target", state.target)
	gui:SetAttribute("Caught", state.caught)
end

draw({ phase = "ready", target = 0, caught = 0, lives = Rules.LIVES })
stateEvent.OnClientEvent:Connect(draw)
gui.Parent = Players.LocalPlayer:WaitForChild("PlayerGui")
