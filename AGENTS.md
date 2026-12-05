# Playlist Shopper frontend

開発の進め方だけを書く。製品の挙動、制限、文言の正本は [README.md](README.md) と `docs/` である。同じ説明をここへ複製しない。

## Product invariants

- 通常導線で送るのは Spotify のプレイリストメタデータだけである。XML とライブラリ情報はブラウザ内に留め、外部へ送らない。
- 「XMLになし」は、その書き出しの中に一致がなかったことだけを意味する。未所有とは断定しない。
- 所有判定と Mix・バージョン判定は、既存の照合ルールに従う。店舗の検索リンクは、同一音源や購入可能であることの証明ではない。
- 欠損値を推測で補完しない。尺を文字列から数値へ変換したり、無い値を他の曲から埋めたりしない。
- 既存の保存データ（解析結果、Buy Later、人間の確認、言語設定）を壊す移行をしない。
- 画面は日本語と英語に対応する。詳細は `docs/LANGUAGE_SUPPORT.md`。
- Beatport を主、Bandcamp を補助とする。詳細は `docs/DESIGN.md` と `docs/PURCHASE_WORKFLOW.md`。
- 無料で運用する。

制限の数値、照合ルールの版、レガシー API との差は README の Known Limitations と `docs/REKORDBOX_XML_LIMITS.md` を見る。

## Engineering principles

- 実績のある既存技術を優先する。
- 独自実装は、必要性を説明できる場合に限る。
- 変更は最小にする。
- 品質保証の中心は、既存のテストと CI である。
- 性能改善は計測に基づく。未計測の変更を性能改善の完了としない。
- 不要な依存関係や抽象化を追加しない。
- 無関係なリファクタリングをしない。

## Autonomous development

個別タスクで承認された範囲では、次を行う。

- 調査、設計、実装
- テストと自己監査
- 最大3回の自己修正
- 作業ブランチへの commit と push
- Draft PR の作成と更新
- CI の失敗への対応

具体的な問題が解消した時点で終了する。問題がなければ追加監査を繰り返さない。

## Approval boundaries

次は明示的な承認が必要である。

- `main` への merge
- 本番 deploy
- 重大な仕様変更
- 保存データの破壊的変更
- セキュリティ・プライバシー契約の変更
- 有料サービスの導入

## Review policy

依頼の形は [docs/REVIEW_REQUEST.md](docs/REVIEW_REQUEST.md)。`docs/LOCAL_REVIEW_WORKFLOW.md` は画面上の確認記憶であり、コードレビューの手順ではない。

- LIGHT: 表示、文言、ドキュメント。Cursor の自己監査。
- STANDARD: 通常機能、局所的なバグ修正。関連テスト、CI、自己監査。残存リスクに応じて独立レビュー。
- CRITICAL: 照合アルゴリズム、XML 解析契約、データ永続化、重大なセキュリティ・API 契約の変更。独立レビュー必須。

Codex が利用できない場合も、CRITICAL のリリース条件は緩めない。

## Validation

ローカルの完了コマンドは README にある。

```bash
pnpm test
pnpm exec tsc --noEmit --incremental false
pnpm lint
pnpm build
git diff --check
```

CI（`.github/workflows/ci.yml`）は `pnpm install --frozen-lockfile` のあと、`pnpm lint`、`pnpm test`、`pnpm build`、および `pre-commit run --all-files` を実行する。セキュリティ検査は pre-commit の detect-secrets と、コミットされる環境ファイルの禁止である。これ以外の監査 CLI は設定されていない。

画面を変えたときは、既に入っているブラウザで localhost と合成データだけを使う。個人の XML やライブラリは使わない。容量と通信の確認は `docs/LOCAL_REVIEW_WORKFLOW.md` と `docs/REKORDBOX_XML_LIMITS.md` に従う。

## Completion

完了報告には次を含める。

- タスクの完了条件
- テストと CI の結果
- 未検証事項
- 残存リスク
- 承認が必要な操作

問題がなければ、追加監査は繰り返さない。
