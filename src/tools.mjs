import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, renameSync, rmSync, statSync, writeFileSync, chmodSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { parse, run } from "./project.mjs";

const HOME = join(homedir(), ".roblox-anything", "tools");
const EXE = process.platform === "win32" ? ".exe" : "";

// Versions and checksums are pinned. To upgrade, change the version, the URL and the checksum together.
const TOOLS = {
	rojo: {
		version: "7.8.1",
		url: "https://github.com/rojo-rbx/rojo/releases/download/v7.8.1/",
		"win32-x64": ["rojo-7.8.1-windows-x86_64.zip", "24e97b03021afe7a24f32823098bb32b050f79b861d2eeb7247c1e491f146ee4"],
		"darwin-arm64": ["rojo-7.8.1-macos-aarch64.zip", "e593e4745960116d0d869ffd2362d7bda5c2d6ff89ad890867da0f409eac922b"],
	},
	lune: {
		version: "0.11.2",
		url: "https://github.com/lune-org/lune/releases/download/v0.11.2/",
		"win32-x64": ["lune-0.11.2-windows-x86_64.zip", "6d57c0becb358e5865abc60a5b8c442f4a48e3882439c6e7c39f24216b623790"],
		"darwin-arm64": ["lune-0.11.2-macos-aarch64.zip", "36f4fddf552d1f18d33dfde431085a57a849f4f76b400dcaeca4d81a95557593"],
	},
	"luau-lsp": {
		version: "1.71.0",
		url: "https://github.com/JohnnyMorganz/luau-lsp/releases/download/1.71.0/",
		"win32-x64": ["luau-lsp-win64.zip", "161e790671463b39b2f5060df1846c2e7cb1caa62bb579d0e49c695045cf1693"],
		"darwin-arm64": ["luau-lsp-macos.zip", "612629aebc90b80d5925409d42958bacbca4921879ed01474308af1324dea726"],
	},
	selene: {
		version: "0.33.0",
		url: "https://github.com/Kampfkarren/selene/releases/download/0.33.0/",
		"win32-x64": ["selene-0.33.0-windows.zip", "6f8f04a0958bc2a68ba7c2498db38395f31621c871d9a39a34d3d864e6b12795"],
		"darwin-arm64": ["selene-0.33.0-macos.zip", "f320eede54718c3c64239c435aedbecf26bd76fc9841cd5fd5b77622057ac37d"],
	},
	stylua: {
		version: "2.7.0",
		url: "https://github.com/JohnnyMorganz/StyLua/releases/download/v2.7.0/",
		"win32-x64": ["stylua-windows-x86_64.zip", "137708771affeb81cafae6f16fdc34c8c180a9948f7fb1782379bc46edc43c50"],
		"darwin-arm64": ["stylua-macos-aarch64.zip", "34490cc709eecb943296cd4604580a723d875d456a61cf7403875bfd49e486dc"],
	},
};
const TYPES = {
	url: "https://raw.githubusercontent.com/JohnnyMorganz/luau-lsp/1.71.0/scripts/globalTypes.d.luau",
	hash: "e722cb7e0c4f50402f29c1d60d45fa9be107a5166627b0d3fa503c307df4069f",
	path: join(HOME, "luau-lsp-1.71.0", "globalTypes.d.luau"),
};

async function download(url, hash) {
	const response = await fetch(url);
	if (!response.ok) throw new Error(`Download failed (${response.status}): ${url}`);
	const data = Buffer.from(await response.arrayBuffer());
	if (createHash("sha256").update(data).digest("hex") !== hash) throw new Error(`Checksum mismatch: ${url}`);
	return data;
}

function unzip(zip, folder) {
	// Windows and macOS both ship bsdtar, which reads zip files. A tar from Git Bash on PATH does not.
	const tar = process.platform === "win32" ? join(process.env.SystemRoot ?? "C:\\Windows", "System32", "tar.exe") : "/usr/bin/tar";
	const done = run(tar, ["-xf", zip, "-C", folder]);
	if (!done.ok) throw new Error(`Could not unpack ${zip}\n${done.output}`);
}

// Returns the path of each tool and downloads what is missing.
export async function ensureTools() {
	const platform = `${process.platform}-${process.arch}`;
	const paths = { types: TYPES.path };
	for (const [name, tool] of Object.entries(TOOLS)) {
		const folder = join(HOME, `${name}-${tool.version}`);
		paths[name] = join(folder, name + EXE);
		if (existsSync(paths[name])) continue;
		if (!tool[platform]) throw new Error(`${platform} is not supported yet. Supported: Windows x64, macOS arm64.`);
		const [file, hash] = tool[platform];
		console.log(`Downloading ${name} ${tool.version}`);
		const data = await download(tool.url + file, hash);
		// Unpack next to the final place and rename, so an interrupted run leaves nothing half-installed.
		const temp = `${folder}.${process.pid}`;
		mkdirSync(temp, { recursive: true });
		try {
			writeFileSync(join(temp, "tool.zip"), data);
			unzip(join(temp, "tool.zip"), temp);
			rmSync(join(temp, "tool.zip"));
			if (!EXE) chmodSync(join(temp, name), 0o755);
			rmSync(folder, { recursive: true, force: true });
			renameSync(temp, folder);
		} finally {
			rmSync(temp, { recursive: true, force: true });
		}
	}
	if (!existsSync(TYPES.path)) {
		writeFileSync(`${TYPES.path}.part`, await download(TYPES.url, TYPES.hash));
		renameSync(`${TYPES.path}.part`, TYPES.path);
	}
	return paths;
}

export function findStudio() {
	if (process.platform === "darwin") {
		const folder = "/Applications/RobloxStudio.app/Contents/MacOS";
		const studio = join(folder, "RobloxStudio");
		return existsSync(studio) ? { studio, mcp: join(folder, "StudioMCP") } : null;
	}
	const versions = join(process.env.LOCALAPPDATA ?? "", "Roblox", "Versions");
	if (!existsSync(versions)) return null;
	const found = readdirSync(versions)
		.map((version) => join(versions, version, "RobloxStudioBeta.exe"))
		.filter((file) => existsSync(file))
		.sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)[0];
	return found ? { studio: found, mcp: join(found, "..", "StudioMCP.exe") } : null;
}

export async function setup(args) {
	parse(args, {});
	await ensureTools();
	console.log(`Luau tools ready in ${HOME}`);
	const studio = findStudio();
	if (!studio) console.log("Roblox Studio not found. check and sim work without it; play needs it: https://create.roblox.com");
	else if (!existsSync(studio.mcp)) console.log("Roblox Studio is too old for play. Open it once so it updates itself.");
	else console.log(`Roblox Studio found: ${studio.studio}`);
	return true;
}
