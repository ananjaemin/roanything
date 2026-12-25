-- Runs in the client after reach.luau. Touches the middle of the button for MS milliseconds.
local input = game:GetService("UserInputService"):CreateVirtualInput()
input.ScreenInsets = Enum.ScreenInsets.CoreUISafeInsets
local middle = current.AbsolutePosition + current.AbsoluteSize / 2
input:SendTouch(1, Enum.UserInputState.Begin, middle)
task.wait(MS / 1000)
input:SendTouch(1, Enum.UserInputState.End, middle)
return true
