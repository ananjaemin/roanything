-- Copy to src/server/Receipts.luau. Decides whether a purchase was granted, exactly once.
-- Roblox sends a receipt again until it gets PurchaseGranted, also after a crash or a failed save.
export type Data = { receipts: { string } }
export type Receipt = { PlayerId: number, ProductId: number, PurchaseId: string }
export type Deps<D> = {
	load: (userId: number) -> D?, -- the player's loaded save, or nil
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
