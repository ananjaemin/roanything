# Saving and purchases

Read this only when the game needs them. Both can lose players' progress or money, so keep them small and test the failures.

## Saving

- Use [ProfileStore](https://github.com/MadStudioRoblox/ProfileStore) (Apache-2.0) instead of writing your own. It handles two servers holding the same player and saving on shutdown. Keep its license when you copy it in.
- Studio places that were never published cannot reach real data stores. ProfileStore has a mock for this. A mock proves your own logic, not Roblox's limits or outages.
- Give new players a full default table and fill in missing fields for old saves. Never overwrite a save because loading failed: tell the player and let them rejoin.
- Do not let the client send save data.

## Purchases

1. Copy `recipes/Receipts.luau` to `src/server/Receipts.luau` and `recipes/receipts.test.luau` to `tests/receipts.luau`. The save data needs a `receipts = {}` list.
2. Set `ProcessReceipt` in exactly one place:

```luau
MarketplaceService.ProcessReceipt = function(receipt)
	-- Receipts.process remembers PurchaseId, so a repeated receipt is granted once
	return if Receipts.process(receipt, deps)
		then Enum.ProductPurchaseDecision.PurchaseGranted
		else Enum.ProductPurchaseDecision.NotProcessedYet
end
```

3. `deps.save` must return true only after the data is really stored. Returning true early loses the purchase when the server crashes.

`play` cannot click Roblox's own purchase window. Say so in your summary and ask the user to try a test purchase in Studio.
