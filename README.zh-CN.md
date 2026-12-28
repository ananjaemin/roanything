<div align="center">

<img src="docs/banner.webp" width="100%" alt="RoAnything: say it, build it, prove it">

<p><a href="README.md">English</a> · <a href="README.ko.md">한국어</a> · <b>简体中文</b> · <a href="README.ja.md">日本語</a></p>

<p>免费开源的工具包，让你的编程智能体做出 Roblox 游戏，<b>并亲自验证它真的能玩</b>。</p>

<p>
<a href="https://www.npmjs.com/package/roanything"><img src="https://img.shields.io/npm/v/roanything" alt="npm"></a>
<a href="https://github.com/ananjaemin/roanything/actions/workflows/test.yml"><img src="https://github.com/ananjaemin/roanything/actions/workflows/test.yml/badge.svg" alt="test"></a>
<img src="https://img.shields.io/badge/Node.js-22%2B-339933?logo=nodedotjs&logoColor=white" alt="Node.js 22+">
<img src="https://img.shields.io/badge/npm_dependencies-0-ffd65c" alt="0 npm dependencies">
<a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT license"></a>
</p>

<p><a href="#用它做出的游戏">做出的游戏</a> · <a href="#快速开始">快速开始</a> · <a href="#工作原理">工作原理</a> · <a href="#检查什么">检查什么</a> · <a href="#试玩测试">试玩测试</a> · <a href="#局限">局限</a></p>

</div>

## 用它做出的游戏

<table>
<tr>
<td width="33%"><a href="https://www.roblox.com/games/74398016428108"><img src="docs/game-hall.jpg" width="100%" alt="End of the Hall"></a></td>
<td width="33%"><a href="https://www.roblox.com/games/125812176022609"><img src="docs/game-hatch.jpg" width="100%" alt="Don't Open the Hatch"></a></td>
<td width="33%"><a href="https://www.roblox.com/games/122731375758580"><img src="docs/game-photo.jpg" width="100%" alt="Ruin the Photo"></a></td>
</tr>
<tr>
<td align="center" valign="top"><b><a href="https://www.roblox.com/games/74398016428108">End of the Hall</a></b><br>一只小白狗在身后追你，快跑下四层楼。它其实并不小。</td>
<td align="center" valign="top"><b><a href="https://www.roblox.com/games/125812176022609">Don't Open the Hatch</a></b><br>乘潜水钟下海寻宝。外面有东西在敲门。</td>
<td align="center" valign="top"><b><a href="https://www.roblox.com/games/122731375758580">Ruin the Photo</a></b><br>趁摄影师还没抬头，把鱼放到国王头上。</td>
</tr>
</table>

三款游戏都已在 Roblox 上公开，图片均为真实的游戏画面。它们并不是一句话就完成的：每一款都经过几天的试玩和反复修改。

## 一句话做出的游戏

> **做一个双人游戏：一个人拿地图，另一个人走迷宫。**

我们给了智能体这一句话和一个新建的 RoAnything 项目，另外只补充了几点操作说明：如何在我们的电脑上运行命令、不要上传任何内容、文字要有英语和韩语。大约两个半小时后，它完成了 *Left at the Owl*，10 个机器人和 8 项 Roblox Studio 试玩测试全部通过。下面是测试时截取的画面，当时还没有人提出任何修改。存档和商店是后来才加上的。目前还没有两个真人一起玩过。

<table>
<tr>
<td colspan="2"><img src="docs/owl-title.jpg" width="100%" alt="Left at the Owl：能看到迷宫、高塔和月亮的标题画面"></td>
</tr>
<tr>
<td width="50%"><img src="docs/owl-walker.jpg" width="100%" alt="走迷宫玩家的画面"></td>
<td width="50%"><img src="docs/owl-map.jpg" width="100%" alt="持图玩家的画面"></td>
</tr>
<tr>
<td align="center" valign="top">一名玩家提着灯笼穿过迷宫，点燃三座火盆</td>
<td align="center" valign="top">另一名玩家看着地图和水井，点亮路灯来指路</td>
</tr>
</table>

## 快速开始

需要 [Node.js](https://nodejs.org) 22 或更高版本。试玩测试还需要 [Roblox Studio](https://create.roblox.com)。

```sh
npm install -g roanything
roanything setup
roanything init my-game
```

用 Claude Code、Codex 或其他能运行命令的智能体打开 `my-game`，说出你想要的游戏即可。新项目自带一个可运行的小示例（抓萤火虫）和给智能体的说明。

> [!TIP]
> 如果 Windows PowerShell 不允许运行 `npm` 或 `roanything`，请改用命令提示符（cmd）。

## 工作原理

```mermaid
flowchart TB
    you(["你<br>一句话"]) --> agent["编程智能体<br>+ RoAnything 技能"]
    agent -->|编写| game["my-game<br>规则、服务器、客户端"]
    game --> cli
    subgraph cli [roanything]
        direction LR
        check["check<br>lint、类型、测试、构建"] --> sim["sim<br>机器人按规则游玩"] --> play["play<br>真实的 Roblox Studio"] --> report["report<br>一个 HTML 页面"]
    end
    cli -->|全部通过| done(["你来试玩"])
    cli -->|有任何失败| fix["智能体修复后<br>重新运行"]
    classDef human fill:#ffd65c,stroke:#e0b537,color:#10211d
    classDef work fill:#14332c,stroke:#3f8f7c,color:#ffffff
    class you,done human
    class agent,game,check,sim,play,report,fix work
    style cli fill:transparent,stroke:#3f8f7c,stroke-dasharray:5 5
```

游戏规则用纯 Luau 编写，不依赖任何 Roblox 服务。因此测试和机器人运行的，就是玩家实际玩到的那份代码。

<details>
<summary><b>项目目录结构</b></summary>

```text
my-game/
├─ src/shared/    游戏规则，Roblox、测试和机器人共用
├─ src/server/    管理游戏状态，检查玩家发来的一切数据
├─ src/client/    绘制状态并发送输入
├─ tests/         规则测试，由 check 运行
├─ sim/           机器人和你想要的胜率，由 sim 运行
├─ play/          试玩脚本，由 play 运行
└─ .roanything/   结果、截图和 report.html
```

</details>

## 检查什么

智能体常常在游戏都打不开的时候就说“完成了”。在这里，每一步都必须通过；只要有检查没运行、没通过，或者结果比代码旧，`report` 就会失败。

| 命令 | 回答的问题 | 方法 |
|---|---|---|
| **`check`** | 代码可靠吗？ | 格式、lint、类型、安全规则、规则测试和构建。`--fix` 会修正格式 |
| **`sim`** | 太简单或太难吗？ | 不需要 Studio，机器人几秒内玩几百局。胜率超出你设定的范围，或者离边界太近而无法判断，就会失败 |
| **`play`** | 玩家真的能玩吗？ | 在独立的 Roblox Studio 窗口中像玩家一样点击和触摸。游戏日志中出现任何错误都会失败 |
| **`report`** | 能看到证据吗？ | 把结果和截图汇总到一个 HTML 页面 |

<p align="center"><img src="docs/demo.svg" width="760" alt="roanything check, sim, play, report"></p>

工具本身也要接受测试：我们在示例游戏里故意埋入 37 个 bug，例如重复发放的购买、被聊天窗口挡住的按钮、有人离开时服务器崩溃。每次推送到 `main`，`check` 和 `sim` 都必须抓出属于它们的 23 个。`play` 的 14 个需要 Roblox Studio，由人工运行；最近一次是 2026 年 12 月 28 日，14 个全部被发现。[查看这些 bug](test/planted-bugs.mjs)

## 其他命令

| 命令 | 作用 |
|---|---|
| `setup` | 下载检查所需的工具，并查找 Roblox Studio |
| `init <文件夹>` | 创建项目，内含示例游戏和给智能体的说明 |
| `research "<关键词>"` | 列出类似的 Roblox 游戏 |
| `research --about <链接>` | 显示某个游戏的介绍 |
| `research --charts [词]` | 显示热门游戏和新近上升的游戏 |
| `research --sounds "<关键词>"` | 查找任何游戏都能使用的免费音效 |
| `model <名称>=<图片>` | 用 Roblox Studio 把图片做成 3D 模型 |

《Don't Open the Hatch》里的鮟鱇鱼就是用 `model` 做的：

<table>
<tr>
<td width="33%"><img src="docs/model-picture.jpg" width="100%" alt="图片"></td>
<td width="33%"><img src="docs/model-studio.jpg" width="100%" alt="3D 模型"></td>
<td width="33%"><img src="docs/model-game.jpg" width="100%" alt="游戏中的样子"></td>
</tr>
<tr>
<td align="center">图片</td>
<td align="center">3D 模型</td>
<td align="center">游戏中的样子</td>
</tr>
</table>

## 试玩测试

`play` 使用 Roblox Studio 内置的 MCP 服务器，只需开启一次：登录 Studio，打开 Assistant 设置，进入 **MCP Servers**，开启 **Studio as MCP server**。

> [!IMPORTANT]
> Studio 可能会同时开启提示词数据共享。如果不需要，请检查该设置。

试玩测试是一段简短的脚本，由智能体替你编写：

```js
export const players = 2;

export default async function ({ player, waitFor, expect }) {
	const caught = (number) =>
		player(number).client(`return game.Players.LocalPlayer.PlayerGui.Game:GetAttribute("Caught")`);

	await player(1).click("LocalPlayer.PlayerGui.Game.Play");
	await waitFor("player 1 starts at zero", async () => (await caught(1)) === 0);
	expect((await caught(2)) === 0, "player 2 has no points");
}
```

- **多名玩家:** 用 `players = 2`、`leave()` 和 `join()` 测试中途退出和中途加入
- **手机:** 用 `device = "iphone_13"` 在横屏或竖屏上触摸操作
- **界面布局:** `checkLayout()` 会找出太小、重叠、超出屏幕或被聊天窗口挡住的按钮
- **作弊者:** `attackRemotes()` 会向服务器大量发送错误的数据

全部功能见 [SKILL.md](skills/roanything/SKILL.md)。这些脚本以你的权限在你的电脑上运行，请只运行你信任的脚本。

## 局限

以下几点 RoAnything 无法告诉你：

- **好不好玩。** 需要真人来玩。
- **真实手机和满员服务器。** 触摸是模拟的，同时游玩最多测试过三人。
- **安全性。** 能发现常见错误，但不是全部。
- **购买流程。** 脚本无法点击 Roblox 自己的购买窗口。

它不会发布游戏或花费 Robux。只有 `model` 会往你的账号里添加内容：它做出的 3D 模型，仅你自己可见。

> [!NOTE]
> **早期版本。** 所有功能都在 Windows 11 上测试过。在 Apple 芯片的 macOS 上，`check` 和 `sim` 有自动测试，但 `play` 还没有试过。

## 开发

<details>
<summary><b>本仓库的结构</b></summary>

```text
roanything/
├─ bin/           启动命令
├─ src/           每个命令一个文件，外加与 Studio 的连接
├─ src/luau/      在游戏、测试和机器人中运行的 Luau
├─ skills/        给智能体的说明，附存档和购买的示例
├─ template/      init 复制的项目：抓萤火虫
└─ test/          工具自身的测试，以及故意埋入的 bug
```

</details>

```sh
npm test                                # 测试工具本身
npm run bugs                            # 埋入 bug，看能否发现
node test/planted-bugs.mjs play         # 在 Roblox Studio 中做同样的测试
```

没有任何 npm 依赖。`setup` 会从各项目自己的 GitHub 发布页下载 [Rojo](https://github.com/rojo-rbx/rojo)、[Lune](https://github.com/lune-org/lune)、[luau-lsp](https://github.com/JohnnyMorganz/luau-lsp)、[selene](https://github.com/Kampfkarren/selene) 和 [StyLua](https://github.com/JohnnyMorganz/StyLua) 到 `~/.roanything`，并验证校验和。它们各自沿用自己的许可证。

## 许可证

[MIT](LICENSE)。你用它做出的游戏归你所有，包括基于示例代码的部分。

灵感来自 [Game-Anything](https://github.com/HKUDS/Game-Anything)，没有使用其代码。这是一个独立项目，与 Roblox Corporation 没有关联，也未获其认可。
