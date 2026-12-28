import { readFileSync } from "node:fs";
import { init } from "./init.mjs";
import { setup } from "./tools.mjs";
import { check } from "./check.mjs";
import { sim } from "./sim.mjs";
import { play } from "./play.mjs";
import { report } from "./report.mjs";
import { research } from "./research.mjs";
import { model } from "./model.mjs";

const { version } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));

const HELP = `roanything <command>

  init <folder>        Create a game project with an example game and agent instructions
  setup                Download the pinned Luau tools and look for Roblox Studio
  research "<words>"   Find similar Roblox games. Takes several searches at once
      --about <link>   Show what a game says about itself. Takes several links at once
      --charts [word]  Show what is popular, and what is new and rising
      --sounds "<w>"   Find free sound effects that any game may use
  model <Name>=<picture> ...  Make 3D models from pictures with Roblox Studio (uploads them to your account)
  check [--fix]        Format, lint, types, safety rules, rule tests, build
  sim                  Let bots play hundreds of rounds without Studio and check the difficulty
      --games N        Most rounds per bot. A bot stops early when its verdict is clear
      --fresh          Use rounds that were not used while tuning
      --bot B --seed N Show one round step by step
      --try NAME=2,3,4 Compare values of a number in src/shared without changing the file
  play [name] [--keep] Run play/*.mjs in real Roblox Studio with clicks, screenshots and error logs
  report               Put the latest results on one HTML page. Fails unless everything passed and is current

Run model, check, sim, play and report inside a project folder.`;

const commands = { init, setup, research, model, check, sim, play, report };

export async function main(args) {
	const [name, ...rest] = args;
	if (!name || name === "help" || name === "--help" || name === "-h") {
		console.log(HELP);
		return 0;
	}
	if (name === "--version" || name === "-v") {
		console.log(`roanything ${version}`);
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
