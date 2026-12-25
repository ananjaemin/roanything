import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { extname, join, resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { openProject, OUT, parse, run } from "./project.mjs";
import { Studio } from "./studio.mjs";
import { ensureTools } from "./tools.mjs";

// Inside src/shared, so the project file does not have to change
const FILE = "src/shared/Models.rbxm";
const VIEWS = { front: [0, 0.05, -1], back: [0, 0.05, 1], side: [1, 0.05, 0], top: [0.01, 1, 0], corner: [0.6, 0.35, -0.7] };
const USAGE = `Usage: roanything model <Name>=<picture.png>[:x,y,z] [...]
  x,y,z is the largest size in studs. Example: roanything model Head=art/head.png:4,4,4`;

export function readJob(word, root) {
	const [, name, path, size] = word.match(/^([A-Za-z]\w*)=(.+?)(?::(\d+(?:\.\d+)?(?:,\d+(?:\.\d+)?){2}))?$/) ?? [];
	if (!name) throw new Error(`${word} is not Name=picture.png or Name=picture.png:x,y,z\n${USAGE}`);
	const picture = resolve(root, path);
	if (!/^\.(png|jpe?g)$/i.test(extname(picture)) || !existsSync(picture)) throw new Error(`No png or jpg picture at ${path}`);
	const [x, y, z] = (size ?? "").split(",").map(Number);
	if (size && Math.min(x, y, z) <= 0) throw new Error(`${name}: every size must be above 0`);
	return { name, picture, size: size && { x, y, z } };
}

async function generate(studio, { name, picture, size }) {
	const call = (tool, args, seconds) => studio.mcp.call(tool, { studio_id: studio.edit, ...args }, seconds);
	const stored = (await call("store_image", { filePath: picture })).text;
	const hintImage = stored.match(/IMAGEID_[\w-]+/)?.[0];
	if (!hintImage) throw new Error(`Studio did not take ${picture}: ${stored}`);
	const started = await call("generate_mesh", { hintImage, maxTriangles: 20000, segmentation: "none", async: true, ...(size && { size }) });
	const { jobId } = JSON.parse(started.text);
	const end = Date.now() + 10 * 60_000;
	for (;;) {
		const { status, jobResult } = JSON.parse((await call("wait_job_finished", { jobId, timeout: 45 }, 90)).text);
		if (status === "Completed" && !jobResult?.isError) break;
		if (status !== "Running") throw new Error(`Roblox made no model for ${name}: ${jobResult?.content?.[0]?.text ?? status}`);
		if (Date.now() > end) throw new Error(`Roblox is still working on ${name} after 10 minutes`);
	}
	// Whatever is new in the workspace is ours, because only one model is made at a time
	return studio.luau(
		studio.edit,
		"Edit",
		`local folder = game:GetService("ReplicatedStorage").Models
local made
for _ = 1, 40 do
	for _, model in workspace:GetChildren() do
		made = made or (model:IsA("Model") and model:FindFirstChildWhichIsA("MeshPart", true))
	end
	if made then break end
	task.wait(0.5)
end
if not made then error("the new model did not appear in the workspace", 0) end
local old = folder:FindFirstChild(${JSON.stringify(name)})
if old then old:Destroy() end
local model = made:FindFirstAncestorWhichIsA("Model")
while model.Parent ~= workspace do model = model.Parent end
-- Made again with a box as its collision shape: the exact shape would be saved in the file and make it ten times as big
local part = game:GetService("AssetService"):CreateMeshPartAsync(Content.fromUri(made.MeshId), { CollisionFidelity = Enum.CollisionFidelity.Box, RenderFidelity = Enum.RenderFidelity.Precise })
part.Name, part.TextureID, part.Size = ${JSON.stringify(name)}, made.TextureID, made.Size
part.CFrame, part.Anchored, part.Color = CFrame.new(0, 500, 0), true, Color3.new(1, 1, 1)
made = part
made.Parent = folder
model:Destroy()
return { x = made.Size.X, y = made.Size.Y, z = made.Size.Z, mesh = made.MeshId }`,
	);
}

async function photograph(studio, name, size, folder) {
	const show = (parent) => studio.luau(studio.edit, "Edit", `local models = game:GetService("ReplicatedStorage").Models
local part = models:FindFirstChild(${JSON.stringify(name)}) or workspace:FindFirstChild(${JSON.stringify(name)})
part.Parent = ${parent} return true`);
	await show("workspace");
	const far = Math.max(size.x, size.y, size.z) * 1.3;
	const capture = (view) => {
		const [x, y, z] = VIEWS[view];
		return studio.capture(studio.edit, "Edit", `${name}_${view}`, { camera_position: [x * far, 500 + y * far, z * far], look_at_position: [0, 500, 0] });
	};
	// Studio loads a new model and its texture only once the camera sees it. Before that it is missing, then plain grey.
	studio.raise();
	await capture("front");
	await sleep(10_000);
	for (const view of Object.keys(VIEWS)) {
		const image = await capture(view);
		writeFileSync(join(folder, `${name}-${view}.${image.end}`), Buffer.from(image.data, "base64"));
	}
	await show("models");
}

async function save(studio, root) {
	// Studio cuts every answer off at 100,000 characters, so the file comes back in pieces
	const count = await studio.luau(
		studio.edit,
		"Edit",
		`local file = game:GetService("SerializationService"):SerializeInstancesAsync({ game:GetService("ReplicatedStorage").Models })
local text = buffer.tostring(game:GetService("EncodingService"):Base64Encode(file))
local pieces = Instance.new("Folder")
pieces.Name = "ModelPieces"
for start = 1, #text, 80000 do
	local piece = Instance.new("StringValue")
	piece.Name, piece.Value, piece.Parent = "Piece" .. #pieces:GetChildren(), text:sub(start, start + 79999), pieces
end
pieces.Parent = workspace
return #pieces:GetChildren()`,
	);
	let data = "";
	for (let index = 0; index < count; index++) data += await studio.luau(studio.edit, "Edit", `return workspace.ModelPieces.Piece${index}.Value`);
	await studio.luau(studio.edit, "Edit", "workspace.ModelPieces:Destroy() return true");
	writeFileSync(join(root, FILE), Buffer.from(data, "base64"));
}

// Turns pictures into textured MeshParts with the generator inside Roblox Studio.
export async function model(args) {
	const { words } = parse(args, {}, 20);
	const { root } = openProject();
	if (words.length === 0) throw new Error(USAGE);
	const jobs = words.map((word) => readJob(word, root));
	const tools = await ensureTools();

	const stamp = `${process.pid}-${Date.now()}`;
	const place = join(root, OUT, `models-${stamp}.rbxl`);
	const project = join(root, OUT, `models-${stamp}.project.json`);
	const Models = existsSync(join(root, FILE)) ? { $path: `../${FILE}` } : { $className: "Folder" };
	mkdirSync(join(root, "src", "shared"), { recursive: true });
	writeFileSync(project, JSON.stringify({ name: "models", tree: { $className: "DataModel", ReplicatedStorage: { Models } } }));
	const built = run(tools.rojo, ["build", project, "-o", place], root);
	rmSync(project, { force: true });
	if (!built.ok) throw new Error(built.output);
	const shots = join(root, OUT, "models");
	mkdirSync(shots, { recursive: true });

	const studio = new Studio(place);
	const stop = () => {
		studio.close();
		process.exit(1);
	};
	process.once("SIGINT", stop);
	process.once("SIGTERM", stop);
	try {
		console.log("Opening Studio. Every model is uploaded to the Roblox account that is logged in there.");
		await studio.open();
		await studio.luau(
			studio.edit,
			"Edit",
			`local lighting, grey = game:GetService("Lighting"), Color3.fromRGB(150, 150, 150)
lighting.Ambient, lighting.OutdoorAmbient = grey, grey return true`,
		);
		for (const job of jobs) {
			const size = await generate(studio, job);
			await save(studio, root); // at once, so a later failure loses nothing
			console.log(`ok   ${job.name}: ${[size.x, size.y, size.z].map((value) => value.toFixed(2)).join(" x ")} studs, ${size.mesh}`);
			await photograph(studio, job.name, size, shots);
		}
	} finally {
		studio.close();
		process.off("SIGINT", stop);
		process.off("SIGTERM", stop);
	}
	console.log(`Saved in ${FILE}. Look at each one from all sides in ${OUT}/models.`);
	return true;
}
