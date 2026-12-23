// Text rules for mistakes that types and lint do not catch. They find common cases, not every hole.
const RULES = [
	{ side: "any", pattern: /\bloadstring\s*\(/, message: "loadstring runs text as code" },
	{ side: "any", pattern: /\b[gs]etfenv\s*\(/, message: "getfenv/setfenv are deprecated and turn off optimizations" },
	{ side: "any", pattern: /\brequire\s*\(\s*\d+\s*\)/, message: "require by asset id runs code that someone else can change" },
	{ side: "any", pattern: /_\|WARNING:-DO-NOT-SHARE-THIS|\bROBLOSECURITY\b/, message: "looks like a Roblox login cookie" },
	{ side: "client", pattern: /\b(DataStoreService|ServerStorage|ServerScriptService)\b/, message: "clients cannot use server-only services" },
	{
		side: "server",
		// function(player, value: number): the type is a promise the client does not have to keep
		pattern: /\bOnServer(?:Event\s*:\s*Connect\s*\(|Invoke\s*=)\s*function\s*\([^,)]*,[^)]*:\s*(?!unknown\b)\w/,
		message: "type client arguments as unknown, then validate them",
	},
];

function side(path) {
	if (/(^|\/)client(\/|$)|\.client\.luau?$/.test(path)) return "client";
	if (/(^|\/)server(\/|$)|\.server\.luau?$/.test(path)) return "server";
	return "shared";
}

// Blanks out comments but keeps line breaks, so line numbers stay right.
export function withoutComments(source) {
	return source.replace(
		/("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`)|--\[(=*)\[[\s\S]*?\]\2\]|--[^\n]*/g,
		(match, text) => text ?? match.replace(/[^\n]/g, " "),
	);
}

export function scan(path, source) {
	const code = withoutComments(source);
	const where = side(path.replaceAll("\\", "/"));
	const problems = [];
	for (const rule of RULES) {
		if (rule.side !== "any" && rule.side !== where) continue;
		for (const match of code.matchAll(new RegExp(rule.pattern, "g"))) {
			const line = code.slice(0, match.index).split("\n").length;
			problems.push({ line, text: `${path}:${line}: ${rule.message}` });
		}
	}
	return problems.sort((a, b) => a.line - b.line).map((problem) => problem.text);
}
