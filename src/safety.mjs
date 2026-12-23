// Text rules for mistakes that types and lint do not catch. They find common cases, not every hole.
// A comment "safety: allow" on the same line, with a reason, silences a rule.

// Any argument type after the player that is not "unknown". A type here is a promise the client does not have to keep.
const TYPED = String.raw`\(\s*[\w]+(?:\s*:\s*[\w.]+)?\s*,[^)]*?:\s*(?!unknown\b)[\w{("']`;

const RULES = [
	{ side: "any", pattern: /\bloadstring\s*\(/, message: "loadstring runs text as code" },
	{ side: "any", pattern: /\b[gs]etfenv\s*\(/, message: "getfenv/setfenv are deprecated and turn off optimizations" },
	{ side: "any", pattern: /\brequire\s*\(\s*\d+\s*\)/, message: "require by asset id runs code that someone else can change" },
	{ side: "any", pattern: /_\|WARNING:-DO-NOT-SHARE-THIS|\bROBLOSECURITY\b/, message: "looks like a Roblox login cookie" },
	{ side: "client", pattern: /\b(DataStoreService|ServerStorage|ServerScriptService)\b/, message: "clients cannot use server-only services" },
	{ side: "server", pattern: /:\s*InvokeClient\s*\(/, message: "a client can make InvokeClient wait forever; use a RemoteEvent" },
	{
		side: "server",
		pattern: new RegExp(String.raw`\bOnServer(?:Event\s*:\s*(?:Connect|Once)\s*\(|Invoke\s*=)\s*function\s*${TYPED}`),
		message: "type client arguments as unknown, then validate them",
	},
];

function side(path) {
	if (/(^|\/)client(\/|$)|\.client\.luau?$/i.test(path)) return "client";
	if (/(^|\/)server(\/|$)|\.server\.luau?$/i.test(path)) return "server";
	return "shared";
}

// Blanks out comments but keeps line breaks, so line numbers stay right.
export function withoutComments(source) {
	return source.replace(
		/("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`)|--\[(=*)\[[\s\S]*?\]\2\]|--[^\n]*/g,
		(match, text) => text ?? match.replace(/[^\n]/g, " "),
	);
}

// files: [{ path, source }]. Returns "path:line: message" for each problem.
export function scan(files) {
	const problems = [];
	const code = files.map(({ path, source }) => ({ path, source, code: withoutComments(source), side: side(path) }));
	const add = (file, index, message) => {
		const line = file.code.slice(0, index).split("\n").length;
		if (/--.*safety: allow\s+\S/.test(file.source.split("\n")[line - 1])) return;
		problems.push({ path: file.path, line, message });
	};
	const find = (file, pattern) => [...file.code.matchAll(new RegExp(pattern, "g"))];

	for (const file of code) {
		for (const rule of RULES) {
			if (rule.side !== "any" && rule.side !== file.side) continue;
			for (const match of find(file, rule.pattern)) add(file, match.index, rule.message);
		}
		if (file.side === "server") {
			// remote.OnServerEvent:Connect(onTap) with "function onTap(player, x: number)" elsewhere in the file
			for (const [, name] of find(file, /\bOnServer(?:Event\s*:\s*(?:Connect|Once)\s*\(|Invoke\s*=)\s*([A-Za-z_]\w*)\s*(?:\)|\n|$)/)) {
				for (const match of find(file, new RegExp(String.raw`\bfunction\s+${name}\s*${TYPED}`))) {
					add(file, match.index, "type client arguments as unknown, then validate them");
				}
			}
		}
		if (file.side !== "client" && /\bDataStoreService\b/.test(file.code) && !/\bx?pcall\s*\(/.test(file.code)) {
			const call = find(file, /:\s*(?:Get|Set|Update|Remove|Increment)Async\s*\(/)[0];
			if (call) add(file, call.index, "data store calls fail sometimes; wrap them in pcall and handle the failure");
		}
	}

	const everywhere = (pattern) => code.some((file) => pattern.test(file.code));
	const receipts = code.flatMap((file) => find(file, /\.\s*ProcessReceipt\s*=(?!=)/).map((match) => ({ file, match })));
	for (const { file, match } of receipts.slice(1)) add(file, match.index, "ProcessReceipt is set more than once; only the last one runs");
	for (const { file, match } of receipts) {
		// A comment counts too, for a handler that passes the receipt on to another module
		if (!/\bPurchaseId\b/.test(file.source)) add(file, match.index, "Roblox can send the same receipt again; remember PurchaseId so it is granted once");
	}
	for (const file of code) {
		const save = find(file, /:\s*(?:Set|Update)Async\s*\(/)[0];
		if (save && /\bDataStoreService\b/.test(file.code) && !everywhere(/\bBindToClose\b/)) {
			add(file, save.index, "nothing saves when the server closes; use game:BindToClose");
		}
	}
	return problems
		.sort((a, b) => (a.path === b.path ? a.line - b.line : a.path < b.path ? -1 : 1))
		.map(({ path, line, message }) => `${path}:${line}: ${message}`);
}
