# Roblox Anything

[English](README.md)

만들고 싶은 로블록스 게임을 코딩 에이전트에게 말하면, 이 도구가 게임을 만들고 **실제로 작동하는지 증명**하게 해 줍니다. 코드를 검사하고, 봇으로 난이도를 재고, Roblox Studio에서 클릭과 터치, 휴대폰 화면, 여러 명 접속까지 직접 플레이해 봅니다.

무료이고 내 컴퓨터에서만 돌아갑니다. Claude Code, Codex처럼 명령을 실행할 수 있는 에이전트에서 쓸 수 있습니다. 별도 서버나 가입은 없습니다.

> 초기 버전입니다. Windows 11에서는 모든 기능을 시험했습니다. Apple 칩 macOS에서는 `check`와 `sim`만 자동으로 시험하고, `play`는 아직 시험하지 않았습니다.

## 시작하기

[Node.js](https://nodejs.org) 22 이상이 필요합니다. 플레이 시험까지 하려면 [Roblox Studio](https://create.roblox.com)도 설치하세요.

```sh
git clone https://github.com/ananjaemin/roblox-anything.git
cd roblox-anything
npm link
cd ..

roblox-anything setup
roblox-anything init my-game
cd my-game
```

Windows PowerShell에서 `npm`이나 `roblox-anything` 실행이 막히면 명령 프롬프트(cmd)를 쓰세요.

코딩 에이전트에서 `my-game` 폴더를 열고 원하는 게임을 말하세요. 예: *"한 명은 지도를 보고 한 명은 미로를 걷는 2인 게임 만들어줘"*

새 프로젝트에는 작은 예제 게임(반딧불이 잡기)과 에이전트용 안내가 들어 있습니다.

## 명령어

| 명령 | 하는 일 |
|---|---|
| `init <폴더>` | 예제 게임과 에이전트 안내가 든 프로젝트를 만듭니다 |
| `setup` | 버전이 고정된 Luau 도구를 내려받고 Roblox Studio를 찾습니다 |
| `check` | 서식, 린트, 타입, 안전 규칙, 규칙 테스트, 빌드를 검사합니다. `--fix`는 서식을 고칩니다 |
| `sim` | Studio 없이 봇이 몇 초 만에 수백 판을 합니다. 승률이 정해 둔 범위를 벗어나면 실패합니다 |
| `play` | 별도 Studio 창에서 게임을 열고 플레이 시험을 실행합니다. 게임 로그에 오류가 있으면 실패합니다 |
| `report` | 결과와 화면을 HTML 한 장으로 모읍니다. 실행하지 않았거나, 실패했거나, 코드보다 오래된 결과가 있으면 실패합니다 |

## 플레이 시험 준비

`play`는 Roblox Studio에 내장된 MCP 서버를 씁니다. 처음 한 번만 켜 주세요. Studio에 로그인하고 Assistant 설정의 **MCP Servers**에서 **Studio as MCP server**를 켭니다. 이때 프롬프트 데이터 공유가 함께 켜질 수 있으니, 원하지 않으면 그 설정도 확인하세요.

시험 내용은 `play/` 폴더의 짧은 스크립트로 씁니다. 예제 프로젝트에 1인용, 2인용, 휴대폰용이 하나씩 있습니다.

- `click`, `tap`, `key`는 플레이어처럼 조작하고, `client`와 `server`는 게임 상태를 읽습니다.
- `export const players = 2`로 여러 명이, `export const device = "iphone_13"`으로 휴대폰 화면에서 시험합니다.
- `checkLayout()`은 너무 작거나, 겹치거나, 화면 밖이거나, 채팅창에 가린 버튼을 찾습니다.
- 여러 명일 때 `leave()`와 `join()`으로 중간에 나가거나 늦게 들어오는 상황을 시험합니다.
- `attackRemotes()`는 해커처럼 잘못된 값을 서버에 보냅니다.

모든 기능은 [SKILL.md](skills/roblox-anything/SKILL.md)에 있습니다. 이 스크립트는 내 컴퓨터에서 내 권한으로 실행되므로 믿을 수 있는 것만 실행하세요.

## 이 도구가 알려 주지 못하는 것

- 게임이 재미있는지. 사람이 직접 해 봐야 합니다.
- 실제 휴대폰에서의 터치 느낌과 여러 명이 동시에 할 때의 상태.
- 코드가 완전히 안전한지. 안전 규칙과 `attackRemotes`는 흔한 실수만 잡습니다.
- 결제가 되는지. 로블록스 결제창은 스크립트로 누를 수 없습니다.

게임을 게시하거나, Robux를 쓰거나, 계정을 건드리지 않습니다.

## 개발

```sh
npm test                                # 도구 자체 테스트
npm run bugs                            # 예제 게임에 버그를 심어 잡아내는지 확인
node test/planted-bugs.mjs play         # 같은 시험을 Roblox Studio에서
```

## 라이선스

[MIT](LICENSE)입니다. 이 도구로 만든 게임은 예제 코드를 바탕으로 했더라도 만든 사람의 것입니다.

`setup`이 내려받는 Rojo, Lune, luau-lsp, selene, StyLua는 각자의 라이선스를 따릅니다.

[Game-Anything](https://github.com/HKUDS/Game-Anything)에서 아이디어를 얻었으며 코드는 가져오지 않았습니다. Roblox Corporation과 관련이 없는 독립 프로젝트입니다.
