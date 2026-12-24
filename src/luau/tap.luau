-- Runs in the client. Touches the middle of a button. PATH and MS are filled in by the caller.
local current = game:GetService("Players")
for index, name in string.split(PATH, ".") do
	current = if index == 1 and name == "LocalPlayer" then current.LocalPlayer else current:FindFirstChild(name)
	if not current then
		error(`{PATH}: nothing named {name}`, 0)
	end
end
local input = game:GetService("UserInputService"):CreateVirtualInput()
input.ScreenInsets = Enum.ScreenInsets.CoreUISafeInsets
local middle = current.AbsolutePosition + current.AbsoluteSize / 2
input:SendTouch(1, Enum.UserInputState.Begin, middle)
task.wait(MS / 1000)
input:SendTouch(1, Enum.UserInputState.End, middle)
return true
