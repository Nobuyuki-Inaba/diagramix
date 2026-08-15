# Diagramix

エディタで選択した **Mermaid** / **PlantUML** のダイアグラムを **PNG** または **SVG** に書き出します。処理はすべてローカルで完結し、外部への通信は一切行いません。

[English](https://github.com/Nobuyuki-Inaba/diagramix/blob/main/README.md) | **日本語**

![Diagramix icon](images/icon.png)

---

## 特長

- Mermaid / PlantUML のダイアグラムをサイドパネルで **プレビュー**（ファイルは保存されません）
- **クリップボード** から直接プレビュー（ファイルに貼り付ける必要はありません）
- 大きな図も **拡大・パン** で閲覧でき、現在位置がわかる **ミニマップ** 付き
- プレビュー内で Mermaid の **カラーテーマ** を切り替え、結果を即座に確認
- ツールバーから **PNG / SVG として保存**
- プレビューを開かずに直接保存するエクスポートコマンドもコマンドパレットから利用可能
- PNG は 2× 解像度でレンダリングされ、Retina / HiDPI 環境でも鮮明
- SVG は劣化のないベクター出力で、ドキュメントやプレゼン資料に最適
- すべてローカル動作 — インターネット接続は不要

---

## 動作要件

| ダイアグラム種別 | 要件 |
|---|---|
| Mermaid | なし（拡張機能に同梱） |
| PlantUML | Java（JRE 8 以降）+ `plantuml.jar` |

`plantuml.jar` は [plantuml.com/download](https://plantuml.com/download) から入手できます。

---

## 使い方

### プレビュー（推奨）

1. エディタでダイアグラムのソーステキストを選択します。
2. 右クリック → **Mermaid/PlantUML: Preview Diagram**（コマンドパレットからも実行できます）。
3. サイドパネルが開き、レンダリング結果が表示されます。
4. Mermaid の場合は、ツールバーの **Theme** ドロップダウンでテーマをその場で切り替えられます。
5. ツールバーの **Save as PNG** / **Save as SVG** でファイルに書き出します。

### クリップボードからプレビュー

チャットのログ、コードレビュー、Web ページなど、どこからコピーした図でも構いません。コピーした状態でコマンドパレット（`Ctrl+Shift+P`）から **Mermaid/PlantUML: Preview Diagram from Clipboard** を実行してください。

エディタでの選択は不要です。Markdown のコードフェンス（```` ```mermaid ````）で囲まれている場合は自動的に取り除かれます。

### 直接エクスポート（プレビューなし）

コマンドパレット（`Ctrl+Shift+P`）から次を実行します。

- **Mermaid/PlantUML: Export Selection to PNG**
- **Mermaid/PlantUML: Export Selection to SVG**

プレビューパネルは開かず、すぐに保存ダイアログが表示されます。

> これらのエクスポートコマンドは、`diagramix.showExportInContextMenu` 設定で右クリックメニューに追加することもできます。

---

## プレビューパネル

ツールバーの各コントロール:

| コントロール | 説明 |
|---|---|
| **Save as PNG** | 現在のダイアグラムを 2× の PNG として保存 |
| **Save as SVG** | 現在のダイアグラムをベクター SVG として保存 |
| **− / +** | 縮小 / 拡大 |
| **Fit** | パネルに収まるサイズに合わせる |
| **1:1** | 原寸（100%）に戻す |
| **Minimap** | ミニマップの表示 / 非表示 |
| **Theme（Mermaid のみ）** | Mermaid のカラーテーマを切り替えて即座に再描画 |
| **Open settings ↗** | 拡張機能の設定を開く |

### ダイアグラムの操作

| 操作 | 方法 |
|---|---|
| パン（移動） | ダイアグラムをドラッグ、またはホイールでスクロール（`Shift` で横方向） |
| 拡大・縮小 | `Ctrl` + ホイール（ポインタ位置を基準に拡大）、またはツールバーのボタン |
| 拡大 | ダブルクリック |
| キーボード | `+` / `-` で拡大縮小、`0` で全体表示、`1` で原寸 |
| 移動（ジャンプ） | ミニマップ内をクリックまたはドラッグ |

ミニマップは、ダイアグラムがパネルより大きいときに右下へ表示され、全体が収まると自動的に隠れます。

> **PlantUML に関する注意:** カラーテーマは PlantUML には適用されません。PlantUML の見た目はダイアグラムのソース内で `skinparam` ディレクティブを使って指定してください。

---

## PlantUML のセットアップ

拡張機能は次の順で `plantuml.jar` を探します。

1. VS Code 設定 `diagramix.plantumlJarPath`（最優先）
2. 環境変数 `PLANTUML_JAR`
3. 一般的なインストール先（`/usr/share/plantuml`、`/usr/local/lib`、`C:\ProgramData\chocolatey\lib\plantuml` など）

Java または jar ファイルが見つからない場合は、対処方法を含むエラーメッセージが表示されます。

### jar のパスを手動で指定する

**設定**（`Ctrl+,`）を開き、`diagramix` で検索します。

```json
"diagramix.plantumlJarPath": "C:\\tools\\plantuml.jar"
```

---

## 対応する Mermaid のダイアグラム

[Mermaid](https://mermaid.js.org/) が対応するすべての種類が利用できます。例:

- フローチャート（`graph TD`、`flowchart LR` など）
- シーケンス図
- クラス図
- ステート図
- ER 図
- ガントチャート
- 円グラフ

---

## 拡張機能の設定

| 設定 | 既定値 | 説明 |
|---|---|---|
| `diagramix.plantumlJarPath` | `""` | `plantuml.jar` の絶対パス。空の場合は自動検出します。 |
| `diagramix.mermaidTheme` | `"default"` | Mermaid の既定カラーテーマ。選択肢: `default`、`base`、`dark`、`forest`、`neutral`、`neo`、`neo-dark`。 |
| `diagramix.showExportInContextMenu` | `false` | PNG / SVG エクスポートコマンドを右クリックメニューに表示します。プレビューは常に表示されます。 |

---

## ソースからのビルド

```bash
npm install
npm run build   # 本番ビルド → dist/
```

VS Code で **F5** を押すと、動作確認用の Extension Development Host が起動します。

---

## ライセンス

MIT
