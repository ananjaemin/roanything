-- Copy to tests/receipts.luau
local Receipts = require("../src/server/Receipts")

local function shop()
	local data = { coins = 0, receipts = {} }
	local shop = { data = data, online = true, saves = true }
	shop.deps = {
		load = function()
			return if shop.online then data else nil
		end,
		grants = {
			[1] = function(save)
				save.coins += 100
			end,
		},
		save = function()
			return shop.saves
		end,
	}
	function shop.buy(id, product)
		return Receipts.process({ PlayerId = 7, ProductId = product or 1, PurchaseId = id }, shop.deps)
	end
	return shop
end

return {
	["the same purchase is granted once"] = function()
		local s = shop()
		assert(s.buy("a") and s.buy("a") and s.data.coins == 100)
	end,
	["two purchases are both granted"] = function()
		local s = shop()
		assert(s.buy("a") and s.buy("b") and s.data.coins == 200)
	end,
	["a failed save is tried again without granting twice"] = function()
		local s = shop()
		s.saves = false
		assert(not s.buy("a"))
		s.saves = true
		assert(s.buy("a") and s.data.coins == 100)
	end,
	["a player who left gets it later"] = function()
		local s = shop()
		s.online = false
		assert(not s.buy("a") and s.data.coins == 0)
		s.online = true
		assert(s.buy("a") and s.data.coins == 100)
	end,
	["unknown products are not marked as granted"] = function()
		assert(not shop().buy("a", 999))
	end,
	["an old purchase is not granted twice after many others"] = function()
		local s = shop()
		s.saves = false
		assert(not s.buy("first"))
		s.saves = true
		for i = 1, 1000 do
			assert(s.buy(`other {i}`))
		end
		assert(s.buy("first") and s.data.coins == 1001 * 100)
	end,
	["a full list grants nothing instead of forgetting"] = function()
		local s = shop()
		s.data.receipts = table.create(Receipts.MOST - 1, "old")
		assert(s.buy("last") and s.data.coins == 100)
		assert(not s.buy("new") and s.data.coins == 100)
		assert(s.buy("last") and s.data.coins == 100)
	end,
}
