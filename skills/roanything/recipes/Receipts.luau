-- Copy to src/server/Receipts.luau. Decides whether a purchase was granted, exactly once.
-- Without PurchaseGranted, Roblox sends a receipt again when the player joins or buys something else, and
-- at no other time. So `load` has to wait for a save that is still loading, instead of giving up.
export type Data = { receipts: { string } }
export type Receipt = { PlayerId: number, ProductId: number, PurchaseId: string }
export type Deps<D> = {
	load: (userId: number) -> D?, -- the player's save; waits for it, nil when the player left
	grants: { [number]: (data: D) -> () }, -- by product id; change the data only, never yield
	save: (userId: number) -> boolean, -- true once the data is stored
}

local KEEP = 100

local Receipts = {}

function Receipts.process<D>(receipt: Receipt, deps: Deps<D & Data>): boolean
	local data = deps.load(receipt.PlayerId)
	local grant = deps.grants[receipt.ProductId]
	if not data or not grant then
		return false
	end
	if not table.find(data.receipts, receipt.PurchaseId) then
		grant(data)
		table.insert(data.receipts, receipt.PurchaseId)
		if #data.receipts > KEEP then
			table.remove(data.receipts, 1)
		end
	end
	return deps.save(receipt.PlayerId)
end

return Receipts
