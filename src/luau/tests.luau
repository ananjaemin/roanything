-- Copied into .roblox-anything/ by "roblox-anything check".
-- Each tests/*.luau returns a table: { ["what must be true"] = function() ... end }
local process = require("@lune/process")

local passed, failed = 0, 0
for _, file in process.args do
	local loaded, tests = pcall(require, "../tests/" .. file)
	if not loaded or type(tests) ~= "table" or next(tests) == nil then
		failed += 1
		print(`FAIL {file}: {if loaded then "must return a table of named test functions" else tostring(tests)}`)
		continue
	end
	local names = {}
	for name in tests do
		table.insert(names, name)
	end
	table.sort(names)
	for _, name in names do
		local ok, message = pcall(tests[name])
		if ok then
			passed += 1
			print(`ok   {name}`)
		else
			failed += 1
			print(`FAIL {name}\n     {message}`)
		end
	end
end
print(`{passed} passed, {failed} failed`)
process.exit(if failed == 0 and passed > 0 then 0 else 1)
