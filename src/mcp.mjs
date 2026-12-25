import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { VERSION } from "./project.mjs";

// Minimal MCP client for the server that ships with Roblox Studio (JSON-RPC, one message per line).
export class StudioMcp {
	#child;
	#next = 1;
	#waiting = new Map();
	#closed = null;

	constructor(command) {
		this.#child = spawn(command, [], { stdio: ["pipe", "pipe", "ignore"], windowsHide: true });
		const fail = (error) => {
			this.#closed ??= error;
			for (const { reject } of this.#waiting.values()) reject(error);
			this.#waiting.clear();
		};
		this.#child.on("error", fail);
		this.#child.on("exit", () => fail(new Error("Studio's MCP server closed")));
		this.#child.stdin.on("error", fail);
		createInterface({ input: this.#child.stdout }).on("line", (line) => {
			let message;
			try {
				message = JSON.parse(line);
			} catch {
				return;
			}
			const waiting = this.#waiting.get(message.id);
			if (!waiting || message.method) return;
			this.#waiting.delete(message.id);
			if (message.error) waiting.reject(new Error(message.error.message));
			else waiting.resolve(message.result);
		});
	}

	#send(message) {
		this.#child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", ...message })}\n`);
	}

	#request(method, params, seconds = 150) {
		if (this.#closed) return Promise.reject(this.#closed);
		const id = this.#next++;
		return new Promise((resolve, reject) => {
			const timer = setTimeout(() => {
				this.#waiting.delete(id);
				reject(new Error(`Studio did not answer ${params.name ?? method} within ${seconds}s`));
			}, seconds * 1000);
			const settle = (done) => (value) => {
				clearTimeout(timer);
				done(value);
			};
			this.#waiting.set(id, { resolve: settle(resolve), reject: settle(reject) });
			this.#send({ id, method, params });
		});
	}

	async start() {
		await this.#request("initialize", {
			protocolVersion: "2025-06-18",
			capabilities: {},
			clientInfo: { name: "roanything", version: VERSION },
		}, 30);
		this.#send({ method: "notifications/initialized" });
	}

	async call(name, args = {}, seconds) {
		const till = Date.now() + 45_000;
		let result, text;
		for (;;) {
			result = await this.#request("tools/call", { name, arguments: args }, seconds);
			text = result.content.filter((part) => part.type === "text").map((part) => part.text).join("\n");
			// All Studios on a computer share one connection. When the program that holds it ends, such as another
			// playtest, the rest are gone for some seconds. Nothing was run then, so asking again is safe.
			if (!result.isError || !text.includes("No Roblox Studio instances are connected") || Date.now() > till) break;
			if (!this.lost) console.log("     Studio is out of reach, waiting for it to come back");
			this.lost = true;
			await new Promise((resolve) => setTimeout(resolve, 1000));
		}
		this.lost = false;
		if (result.isError) throw new Error(`${name}: ${text}`);
		return { text, image: result.content.find((part) => part.type === "image") };
	}

	close() {
		this.#child.kill();
	}
}
