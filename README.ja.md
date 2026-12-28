<div align="center">

<img src="docs/banner.webp" width="100%" alt="RoAnything: say it, build it, prove it">

<p><a href="README.md">English</a> · <a href="README.ko.md">한국어</a> · <a href="README.zh-CN.md">简体中文</a> · <b>日本語</b></p>

<p>コーディングエージェントが Roblox ゲームを作り、<b>ちゃんと動くことまで自分で確かめる</b>ための、無料のオープンソースツールです。</p>

<p>
<a href="https://www.npmjs.com/package/roanything"><img src="https://img.shields.io/npm/v/roanything" alt="npm"></a>
<a href="https://github.com/ananjaemin/roanything/actions/workflows/test.yml"><img src="https://github.com/ananjaemin/roanything/actions/workflows/test.yml/badge.svg" alt="test"></a>
<img src="https://img.shields.io/badge/Node.js-22%2B-339933?logo=nodedotjs&logoColor=white" alt="Node.js 22+">
<img src="https://img.shields.io/badge/npm_dependencies-0-ffd65c" alt="0 npm dependencies">
<a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT license"></a>
</p>

<p><a href="#このツールで作ったゲーム">作ったゲーム</a> · <a href="#はじめかた">はじめかた</a> · <a href="#しくみ">しくみ</a> · <a href="#何を確かめるか">何を確かめるか</a> · <a href="#プレイテスト">プレイテスト</a> · <a href="#できないこと">できないこと</a></p>

</div>

## このツールで作ったゲーム

<table>
<tr>
<td width="33%"><a href="https://www.roblox.com/games/74398016428108"><img src="docs/game-hall.jpg" width="100%" alt="End of the Hall"></a></td>
<td width="33%"><a href="https://www.roblox.com/games/125812176022609"><img src="docs/game-hatch.jpg" width="100%" alt="Don't Open the Hatch"></a></td>
<td width="33%"><a href="https://www.roblox.com/games/122731375758580"><img src="docs/game-photo.jpg" width="100%" alt="Ruin the Photo"></a></td>
</tr>
<tr>
<td align="center" valign="top"><b><a href="https://www.roblox.com/games/74398016428108">End of the Hall</a></b><br>小さな白い犬から逃げて、4つの階を駆け下りよう。本当は小さくありません。</td>
<td align="center" valign="top"><b><a href="https://www.roblox.com/games/125812176022609">Don't Open the Hatch</a></b><br>潜水鐘で宝を探そう。外で何かがノックしています。</td>
<td align="center" valign="top"><b><a href="https://www.roblox.com/games/122731375758580">Ruin the Photo</a></b><br>写真家が顔を上げる前に、王様の頭に魚をのせよう。</td>
</tr>
</table>

3つとも Roblox で公開中のゲームで、画像は実際のゲーム画面です。一文だけで完成したわけではなく、数日かけて遊びながら直してもらいました。

## 一文から生まれたゲーム

> **1人が地図を持ち、もう1人が迷路を歩く2人用ゲームを作って。**

エージェントに渡したのは、この一文と新しい RoAnything プロジェクトです。ほかに伝えたのは、こちらのパソコンでのコマンドの実行方法、何もアップロードしないこと、文字を英語と韓国語で入れることだけです。約2時間半後に *Left at the Owl* が完成し、ボット10体と Roblox Studio でのプレイテスト8本にすべて合格しました。下はテスト中に撮られた、まだ誰も手を加えていない状態の画面です。セーブとショップは後から追加しました。人間2人で遊んだことはまだありません。

<table>
<tr>
<td colspan="2"><img src="docs/owl-title.jpg" width="100%" alt="Left at the Owl：迷路と塔と月が見えるタイトル画面"></td>
</tr>
<tr>
<td width="50%"><img src="docs/owl-walker.jpg" width="100%" alt="迷路を歩くプレイヤーの画面"></td>
<td width="50%"><img src="docs/owl-map.jpg" width="100%" alt="地図を持つプレイヤーの画面"></td>
</tr>
<tr>
<td align="center" valign="top">1人はランタンを持って迷路を歩き、3つのかがり火をともします</td>
<td align="center" valign="top">もう1人は地図と井戸を見ながら、街灯をつけて道を教えます</td>
</tr>
</table>

## はじめかた

[Node.js](https://nodejs.org) 22 以降が必要です。プレイテストには [Roblox Studio](https://create.roblox.com) も必要です。

```sh
npm install -g roanything
roanything setup
roanything init my-game
```

Claude Code や Codex など、コマンドを実行できるエージェントで `my-game` を開き、作りたいゲームを伝えてください。新しいプロジェクトには、小さなサンプルゲーム（ホタルをつかまえる）とエージェント向けの説明が入っています。

> [!TIP]
> Windows PowerShell で `npm` や `roanything` を実行できない場合は、コマンドプロンプト（cmd）を使ってください。

## しくみ

```mermaid
flowchart TB
    you(["あなた<br>一文"]) --> agent["コーディングエージェント<br>+ RoAnything スキル"]
    agent -->|作成| game["my-game<br>ルール、サーバー、クライアント"]
    game --> cli
    subgraph cli [roanything]
        direction LR
        check["check<br>lint、型、テスト、ビルド"] --> sim["sim<br>ボットがルール通りにプレイ"] --> play["play<br>本物の Roblox Studio"] --> report["report<br>HTML 1ページ"]
    end
    cli -->|すべて合格| done(["自分で遊んでみる"])
    cli -->|どれか失敗| fix["エージェントが直して<br>もう一度実行"]
    classDef human fill:#ffd65c,stroke:#e0b537,color:#10211d
    classDef work fill:#14332c,stroke:#3f8f7c,color:#ffffff
    class you,done human
    class agent,game,check,sim,play,report,fix work
    style cli fill:transparent,stroke:#3f8f7c,stroke-dasharray:5 5
```

ゲームのルールは、Roblox のサービスを使わない純粋な Luau で書きます。そのため、プレイヤーが遊ぶのと同じコードをテストとボットがそのまま実行できます。

<details>
<summary><b>プロジェクトのフォルダー構成</b></summary>

```text
my-game/
├─ src/shared/    ゲームのルール。Roblox、テスト、ボットで共有
├─ src/server/    ゲームの状態を管理し、プレイヤーから届く値を検査
├─ src/client/    状態を描画し、入力を送信
├─ tests/         ルールのテスト。check が実行
├─ sim/           ボットと目標の勝率。sim が実行
├─ play/          プレイテストのスクリプト。play が実行
└─ .roanything/   結果、スクリーンショット、report.html
```

</details>

## 何を確かめるか

エージェントは、起動すらしないゲームでも「できました」と言うことがよくあります。ここではすべての段階に合格する必要があります。実行していないもの、失敗したもの、コードより古い結果が一つでもあれば `report` は失敗します。

| コマンド | 確かめること | 方法 |
|---|---|---|
| **`check`** | コードに問題はないか？ | フォーマット、lint、型、安全ルール、ルールのテスト、ビルド。`--fix` でフォーマットを直します |
| **`sim`** | 簡単すぎたり難しすぎたりしないか？ | Studio なしで、ボットが数秒で数百回プレイします。勝率が決めた範囲を外れるか、境界に近すぎて判定できないと失敗します |
| **`play`** | プレイヤーが本当に遊べるか？ | 専用の Roblox Studio ウィンドウで、プレイヤーと同じようにクリックやタップをします。ゲームのログにエラーがあれば失敗します |
| **`report`** | 証拠を見られるか？ | 結果とスクリーンショットを1つの HTML ページにまとめます |

<p align="center"><img src="docs/demo.svg" width="760" alt="roanything check, sim, play, report"></p>

ツール自体もテストしています。サンプルゲームにわざと37個のバグを仕込みます。二重に付与される購入、チャット欄に隠れたボタン、誰かが抜けると止まるサーバーなどです。`main` にプッシュするたびに、`check` と `sim` は担当の23個をすべて見つけなければなりません。`play` の14個は Roblox Studio が必要なため手動で実行し、直近の2026年12月28日にはすべて見つけました。[バグの一覧](test/planted-bugs.mjs)

## その他のコマンド

| コマンド | できること |
|---|---|
| `setup` | 検査に必要なツールをダウンロードし、Roblox Studio を探します |
| `init <フォルダー>` | サンプルゲームとエージェント向けの説明が入ったプロジェクトを作ります |
| `research "<キーワード>"` | 似た Roblox ゲームを探します |
| `research --about <リンク>` | そのゲームの紹介文を表示します |
| `research --charts [単語]` | 人気のゲームと、新しく伸びているゲームを表示します |
| `research --sounds "<キーワード>"` | どのゲームでも使える無料の効果音を探します |
| `model <名前>=<画像>` | Roblox Studio で画像から3Dモデルを作ります |

「Don't Open the Hatch」に出てくるアンコウも `model` で作りました。

<table>
<tr>
<td width="33%"><img src="docs/model-picture.jpg" width="100%" alt="元の画像"></td>
<td width="33%"><img src="docs/model-studio.jpg" width="100%" alt="3Dモデル"></td>
<td width="33%"><img src="docs/model-game.jpg" width="100%" alt="ゲームの中"></td>
</tr>
<tr>
<td align="center">元の画像</td>
<td align="center">3Dモデル</td>
<td align="center">ゲームの中</td>
</tr>
</table>

## プレイテスト

`play` は Roblox Studio に内蔵された MCP サーバーを使います。最初に一度だけ有効にしてください。Studio にログインし、Assistant の設定から **MCP Servers** を開いて、**Studio as MCP server** をオンにします。

> [!IMPORTANT]
> 同時にプロンプトのデータ共有がオンになることがあります。不要な場合はその設定も確認してください。

プレイテストは短いスクリプトで、エージェントが代わりに書きます。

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

- **複数人:** `players = 2`、`leave()`、`join()` で途中退出や途中参加をテストします
- **スマホ:** `device = "iphone_13"` で縦画面でも横画面でもタッチ操作でプレイします
- **画面の配置:** `checkLayout()` が、小さすぎる、重なっている、画面外にある、チャット欄に隠れているボタンを見つけます
- **チート:** `attackRemotes()` が不正な値をサーバーに大量に送ります

すべての機能は [SKILL.md](skills/roanything/SKILL.md) にあります。スクリプトはあなたのパソコンであなたの権限で動くので、信頼できるものだけを実行してください。

## できないこと

RoAnything では分からないことです。

- **面白さ。** 人に遊んでもらってください。
- **実機のスマホと満員のサーバー。** タッチは模擬操作で、同時プレイは3人までテストしました。
- **セキュリティ。** よくあるミスは見つけますが、すべてではありません。
- **購入。** Roblox の購入画面はスクリプトでは押せません。

ゲームの公開や Robux の使用は行いません。アカウントに何かを追加するのは `model` だけで、作った3Dモデルが自分だけに見える形でアップロードされます。

> [!NOTE]
> **初期バージョンです。** Windows 11 ではすべての機能をテストしています。Apple シリコンの macOS では `check` と `sim` を自動でテストしていますが、`play` はまだ試していません。

## 開発

<details>
<summary><b>このリポジトリの構成</b></summary>

```text
roanything/
├─ bin/           コマンドの入り口
├─ src/           コマンドごとに1ファイルと、Studio との接続
├─ src/luau/      ゲーム、テスト、ボットの中で動く Luau
├─ skills/        エージェント向けの説明と、セーブと購入の見本
├─ template/      init がコピーするプロジェクト。ホタルをつかまえる
└─ test/          ツール自体のテストと、わざと仕込むバグ
```

</details>

```sh
npm test                                # ツール自体のテスト
npm run bugs                            # バグを仕込んで見つけられるか確認
node test/planted-bugs.mjs play         # 同じテストを Roblox Studio で
```

npm の依存パッケージはありません。`setup` は [Rojo](https://github.com/rojo-rbx/rojo)、[Lune](https://github.com/lune-org/lune)、[luau-lsp](https://github.com/JohnnyMorganz/luau-lsp)、[selene](https://github.com/Kampfkarren/selene)、[StyLua](https://github.com/JohnnyMorganz/StyLua) を各プロジェクトの GitHub リリースから `~/.roanything` にダウンロードし、チェックサムを検証します。ライセンスはそれぞれのものに従います。

## ライセンス

[MIT](LICENSE) です。このツールで作ったゲームは、サンプルコードを元にした部分も含めて、作った人のものです。

[Game-Anything](https://github.com/HKUDS/Game-Anything) から着想を得ましたが、コードは使っていません。Roblox Corporation とは無関係で、承認も受けていない独立したプロジェクトです。
