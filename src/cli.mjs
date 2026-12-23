import { init } from "./init.mjs";
import { setup } from "./tools.mjs";
import { check } from "./check.mjs";
import { sim } from "./sim.mjs";
import { play } from "./play.mjs";
import { report } from "./report.mjs";

const HELP = `roblox-anything <command>

  init <folder>        Create a game project with an example game and agent instructions
  setup                Download the pinned Luau tools and look for Roblox Studio
  check [--fix]        Format, lint, types, safety rules, rule tests, build
  sim                  Let bots play hundreds of rounds without Studio and check the difficulty
      --games N        Rounds per bot
      --fresh          Use rounds that were not used while tuning
      --bot B --seed N Show one round step by step
  play [name] [--keep] Run play/*.mjs in real Roblox Studio with clicks, screenshots and error logs
  report               Put the latest results on one HTML page. Fails unless everything passed and is current

Run check, sim, play and report inside a project folder.`;

const commands = { init, setup, check, sim, play, report };

export async function main(args) {
	const [name, ...rest] = args;
	if (!name || name === "help" || name === "--help" || name === "-h") {
		console.log(HELP);
		return 0;
	}
	const command = Object.hasOwn(commands, name) ? commands[name] : null;
	if (!command) {
		console.error(`Unknown command: ${name}\n\n${HELP}`);
		return 2;
	}
	try {
		return (await command(rest)) ? 0 : 1;
	} catch (error) {
		console.error(`\n${error.message}`);
		return 1;
	}
}
