<div align="center">

<img src="docs/banner.webp" width="100%" alt="RoAnything: say it, build it, prove it">

<p><a href="README.md">English</a> · <b>한국어</b> · <a href="README.zh-CN.md">简体中文</a> · <a href="README.ja.md">日本語</a></p>

<p>코딩 에이전트가 로블록스 게임을 만들고, <b>제대로 돌아가는지 직접 확인까지</b> 하게 해 주는 무료 오픈소스 도구입니다.</p>

<p>
<a href="https://www.npmjs.com/package/roanything"><img src="https://img.shields.io/npm/v/roanything" alt="npm"></a>
<a href="https://github.com/ananjaemin/roanything/actions/workflows/test.yml"><img src="https://github.com/ananjaemin/roanything/actions/workflows/test.yml/badge.svg" alt="test"></a>
<img src="https://img.shields.io/badge/Node.js-22%2B-339933?logo=nodedotjs&logoColor=white" alt="Node.js 22+">
<img src="https://img.shields.io/badge/npm_dependencies-0-ffd65c" alt="0 npm dependencies">
<a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT license"></a>
</p>

<p><a href="#이-도구로-만든-게임">만든 게임</a> · <a href="#시작하기">시작하기</a> · <a href="#작동-구조">작동 구조</a> · <a href="#무엇을-검사하나">무엇을 검사하나</a> · <a href="#플레이-시험">플레이 시험</a> · <a href="#한계">한계</a></p>

</div>

## 이 도구로 만든 게임

<table>
<tr>
<td width="33%"><a href="https://www.roblox.com/games/74398016428108"><img src="docs/game-hall.jpg" width="100%" alt="복도 끝까지"></a></td>
<td width="33%"><a href="https://www.roblox.com/games/125812176022609"><img src="docs/game-hatch.jpg" width="100%" alt="해치를 열지 마"></a></td>
<td width="33%"><a href="https://www.roblox.com/games/122731375758580"><img src="docs/game-photo.jpg" width="100%" alt="사진 망치기"></a></td>
</tr>
<tr>
<td align="center" valign="top"><b><a href="https://www.roblox.com/games/74398016428108">복도 끝까지</a></b><br>작고 하얀 강아지를 피해 네 층을 뛰어 내려가세요. 사실 작지 않습니다.</td>
<td align="center" valign="top"><b><a href="https://www.roblox.com/games/125812176022609">해치를 열지 마</a></b><br>잠수종을 타고 보물을 건지세요. 밖에서 무언가 두드립니다.</td>
<td align="center" valign="top"><b><a href="https://www.roblox.com/games/122731375758580">사진 망치기</a></b><br>사진사가 고개를 들기 전에 왕의 머리에 생선을 얹으세요.</td>
</tr>
</table>

셋 다 Roblox에 공개된 게임이고, 위 그림은 실제 게임 화면입니다. 한 문장으로 끝난 것은 아니고, 며칠 동안 직접 해 보며 고쳐 달라고 해서 완성했습니다.

## 한 문장으로 만든 게임

> **한 명은 지도를 들고 한 명은 미로를 걷는 2인 게임 만들어줘.**

에이전트에게 이 한 문장과 새 RoAnything 프로젝트를 줬습니다. 덧붙인 것은 우리 컴퓨터에서 명령을 실행하는 방법, 아무것도 올리지 말 것, 글자는 영어와 한국어로 넣을 것뿐입니다. 약 두 시간 반 뒤 ‘부엉이에서 왼쪽’이 완성됐고, 봇 10개와 Roblox Studio 플레이 시험 8개를 모두 통과했습니다. 아래는 시험 중에 찍힌, 아무도 손대지 않은 상태의 화면입니다. 저장과 상점은 그 뒤에 따로 넣었습니다. 사람 둘이 함께 해 본 적은 아직 없습니다.

<table>
<tr>
<td colspan="2"><img src="docs/owl-title.jpg" width="100%" alt="부엉이에서 왼쪽: 미로와 탑, 달이 보이는 시작 화면"></td>
</tr>
<tr>
<td width="50%"><img src="docs/owl-walker.jpg" width="100%" alt="미로 담당 화면"></td>
<td width="50%"><img src="docs/owl-map.jpg" width="100%" alt="지도 담당 화면"></td>
</tr>
<tr>
<td align="center" valign="top">한 명은 등불을 들고 미로를 걸으며 화로 세 개에 불을 붙입니다</td>
<td align="center" valign="top">한 명은 지도와 우물을 보고 등을 켜서 길을 알려 줍니다</td>
</tr>
</table>

## 시작하기

[Node.js](https://nodejs.org) 22 이상이 필요합니다. 플레이 시험까지 하려면 [Roblox Studio](https://create.roblox.com)도 설치하세요.

```sh
npm install -g roanything
roanything setup
roanything init my-game
```

Claude Code, Codex처럼 명령을 실행할 수 있는 에이전트에서 `my-game` 폴더를 열고 원하는 게임을 말하면 됩니다. 새 프로젝트에는 작은 예제 게임(반딧불이 잡기)과 에이전트용 안내가 들어 있습니다.

> [!TIP]
> Windows PowerShell에서 `npm`이나 `roanything` 실행이 막히면 명령 프롬프트(cmd)를 쓰세요.

## 작동 구조

```mermaid
flowchart TB
    you(["나<br>한 문장"]) --> agent["코딩 에이전트<br>+ RoAnything 스킬"]
    agent -->|작성| game["my-game<br>규칙, 서버, 클라이언트"]
    game --> cli
    subgraph cli [roanything]
        direction LR
        check["check<br>린트, 타입, 테스트, 빌드"] --> sim["sim<br>봇이 규칙대로 플레이"] --> play["play<br>실제 Roblox Studio"] --> report["report<br>HTML 한 장"]
    end
    cli -->|모두 통과| done(["직접 플레이해 보기"])
    cli -->|하나라도 실패| fix["에이전트가 고치고<br>다시 실행"]
    classDef human fill:#ffd65c,stroke:#e0b537,color:#10211d
    classDef work fill:#14332c,stroke:#3f8f7c,color:#ffffff
    class you,done human
    class agent,game,check,sim,play,report,fix work
    style cli fill:transparent,stroke:#3f8f7c,stroke-dasharray:5 5
```

게임 규칙은 Roblox 서비스를 쓰지 않는 순수 Luau로 짭니다. 그래서 플레이어가 하는 게임과 똑같은 코드를 테스트와 봇이 그대로 실행합니다.

<details>
<summary><b>프로젝트 폴더 구조</b></summary>

```text
my-game/
├─ src/shared/    게임 규칙. Roblox, 테스트, 봇이 함께 씁니다
├─ src/server/    게임 상태를 관리하고 플레이어가 보낸 값을 검사합니다
├─ src/client/    상태를 그리고 입력을 보냅니다
├─ tests/         규칙 테스트. check가 실행합니다
├─ sim/           봇과 원하는 승률. sim이 실행합니다
├─ play/          플레이 시험 스크립트. play가 실행합니다
└─ .roanything/   결과, 화면, report.html
```

</details>

## 무엇을 검사하나

에이전트는 켜지지도 않는 게임을 두고 "완성했습니다"라고 할 때가 많습니다. 여기서는 단계마다 통과해야 하고, 실행하지 않았거나 실패했거나 코드보다 오래된 결과가 있으면 `report`가 실패합니다.

| 명령 | 확인하는 것 | 방법 |
|---|---|---|
| **`check`** | 코드에 문제가 없나? | 서식, 린트, 타입, 안전 규칙, 규칙 테스트, 빌드. `--fix`는 서식을 고칩니다 |
| **`sim`** | 너무 쉽거나 어렵지 않나? | Studio 없이 봇이 몇 초 만에 수백 판을 합니다. 승률이 정해 둔 범위를 벗어나거나, 경계에 너무 가까워 판정할 수 없으면 실패합니다 |
| **`play`** | 플레이어가 실제로 할 수 있나? | 별도 Roblox Studio 창에서 플레이어처럼 클릭하고 터치합니다. 게임 로그에 오류가 있으면 실패합니다 |
| **`report`** | 증거를 볼 수 있나? | 결과와 화면을 HTML 한 장으로 모읍니다 |

<p align="center"><img src="docs/demo.svg" width="760" alt="roanything check, sim, play, report"></p>

도구 자체도 시험합니다. 예제 게임에 버그 37개를 일부러 심는데, 두 번 지급되는 결제, 채팅창에 가린 버튼, 누가 나가면 멈추는 서버 같은 것들입니다. `check`와 `sim`은 `main`에 푸시할 때마다 자기 몫 23개를 모두 잡아야 합니다. `play` 몫 14개는 Roblox Studio가 필요해 직접 돌리며, 마지막으로 돌린 2026년 12월 28일에 모두 잡았습니다. [버그 목록](test/planted-bugs.mjs)

## 다른 명령

| 명령 | 하는 일 |
|---|---|
| `setup` | 검사에 필요한 도구를 내려받고 Roblox Studio를 찾습니다 |
| `init <폴더>` | 예제 게임과 에이전트용 안내가 든 프로젝트를 만듭니다 |
| `research "<검색어>"` | 비슷한 Roblox 게임을 찾습니다 |
| `research --about <링크>` | 그 게임의 소개 글을 보여 줍니다 |
| `research --charts [단어]` | 인기 게임과 새로 뜨는 게임을 보여 줍니다 |
| `research --sounds "<검색어>"` | 어느 게임에나 쓸 수 있는 무료 효과음을 찾습니다 |
| `model <이름>=<그림>` | Roblox Studio로 그림을 3D 모델로 만듭니다 |

'해치를 열지 마'에 나오는 아귀도 `model`로 만들었습니다.

<table>
<tr>
<td width="33%"><img src="docs/model-picture.jpg" width="100%" alt="그림"></td>
<td width="33%"><img src="docs/model-studio.jpg" width="100%" alt="3D 모델"></td>
<td width="33%"><img src="docs/model-game.jpg" width="100%" alt="게임 속 모습"></td>
</tr>
<tr>
<td align="center">그림</td>
<td align="center">3D 모델</td>
<td align="center">게임 속 모습</td>
</tr>
</table>

## 플레이 시험

`play`는 Roblox Studio에 내장된 MCP 서버를 씁니다. 처음 한 번만 켜 주세요. Studio에 로그인하고 Assistant 설정의 **MCP Servers**에서 **Studio as MCP server**를 켭니다.

> [!IMPORTANT]
> 이때 프롬프트 데이터 공유가 함께 켜질 수 있으니, 원하지 않으면 그 설정도 확인하세요.

시험은 짧은 스크립트이고, 에이전트가 대신 써 줍니다.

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

- **여러 명:** `players = 2`, `leave()`, `join()`으로 중간에 나가거나 늦게 들어오는 상황을 시험합니다
- **휴대폰:** `device = "iphone_13"`으로 가로와 세로 화면에서 터치로 플레이합니다
- **화면 배치:** `checkLayout()`이 너무 작거나, 겹치거나, 화면 밖이거나, 채팅창에 가린 버튼을 찾습니다
- **해커:** `attackRemotes()`가 잘못된 값을 서버에 마구 보냅니다

모든 기능은 [SKILL.md](skills/roanything/SKILL.md)에 있습니다. 이 스크립트는 내 컴퓨터에서 내 권한으로 실행되므로 믿을 수 있는 것만 실행하세요.

## 한계

RoAnything이 알려 주지 못하는 것입니다.

- **재미.** 사람이 직접 해 봐야 합니다.
- **실제 휴대폰과 꽉 찬 서버.** 터치는 흉내 낸 것이고, 동시 플레이는 3명까지 시험해 봤습니다.
- **보안.** 흔한 실수는 잡지만 전부 잡지는 못합니다.
- **결제.** 로블록스 결제창은 스크립트로 누를 수 없습니다.

게임을 게시하거나 Robux를 쓰지 않습니다. 계정에 무언가를 올리는 명령은 `model`뿐이고, 만든 3D 모델이 나만 볼 수 있게 올라갑니다.

> [!NOTE]
> **초기 버전입니다.** Windows 11에서는 모든 기능을 시험했습니다. Apple 칩 macOS에서는 `check`와 `sim`만 자동으로 시험하고, `play`는 아직 시험하지 않았습니다.

## 개발

<details>
<summary><b>이 레포의 구조</b></summary>

```text
roanything/
├─ bin/           명령을 시작합니다
├─ src/           명령마다 파일 하나와 Studio 연결
├─ src/luau/      게임, 테스트, 봇 안에서 도는 Luau
├─ skills/        에이전트용 안내와 저장·결제 예제
├─ template/      init이 복사하는 프로젝트. 반딧불이 잡기
└─ test/          도구 테스트와 일부러 심는 버그
```

</details>

```sh
npm test                                # 도구 자체 테스트
npm run bugs                            # 버그를 심어 잡아내는지 확인
node test/planted-bugs.mjs play         # 같은 시험을 Roblox Studio에서
```

npm 의존성은 없습니다. `setup`이 [Rojo](https://github.com/rojo-rbx/rojo), [Lune](https://github.com/lune-org/lune), [luau-lsp](https://github.com/JohnnyMorganz/luau-lsp), [selene](https://github.com/Kampfkarren/selene), [StyLua](https://github.com/JohnnyMorganz/StyLua)를 각 프로젝트의 GitHub 릴리스에서 `~/.roanything`으로 내려받고 체크섬을 확인합니다. 라이선스는 각자의 것을 따릅니다.

## 라이선스

[MIT](LICENSE)입니다. 이 도구로 만든 게임은 예제 코드를 바탕으로 했더라도 만든 사람의 것입니다.

[Game-Anything](https://github.com/HKUDS/Game-Anything)에서 아이디어를 얻었으며 코드는 가져오지 않았습니다. Roblox Corporation과 관련이 없고 승인도 받지 않은 독립 프로젝트입니다.
