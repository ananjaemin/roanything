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

3. `deps.load` must wait while the player's save is still loading, and return nil only when the player left. Roblox sends unfinished receipts the moment a player joins and does not try again by itself, so giving up early means they paid for nothing.
4. `deps.save` must return true only after the data is really stored. Returning true early loses the purchase when the server crashes.
5. Never shorten the `receipts` list, also not after a refund. Roblox keeps an unfinished purchase without a time limit and does not refund it by itself, so its receipt can come again after hundreds of others. A thousand purchases take about 40 KB of the 4 MB that one save can hold.
6. After `MOST` purchases (50,000) by one player, new ones are paid but not granted, with a warning in the log. Before you raise it, check the size of the whole save with `HttpService:JSONEncode`. Once it is raised, the player gets them by joining again.

When a player gets a refund from Roblox, the game keeps what it granted. Only the [Transaction Refunded webhook](https://create.roblox.com/docs/cloud/webhooks/webhook-notifications#refunds) tells you, and it needs a server of your own.

Things that run out, such as a boost for the whole server, belong in the buyer's save until they are used up. Kept only in the server's memory, they are gone when it restarts.

Ask again when `UserOwnsGamePassAsync` fails, and never take something away because a pass looks missing.

`play` cannot click Roblox's own purchase window. Say so in your summary and ask the user to try a test purchase in Studio.
