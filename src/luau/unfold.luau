-- Runs in the client. Studio remembers a folded chat window for the next playtest, but new players start with it open.
-- Opens it again and returns whether it was folded.
local StarterGui = game:GetService("StarterGui")
for _ = 1, 20 do
	local ready, open = pcall(StarterGui.GetCore, StarterGui, "ChatActive")
	if ready then
		return open == false and pcall(StarterGui.SetCore, StarterGui, "ChatActive", true)
	end
	task.wait(0.1)
end
return false
