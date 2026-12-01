# CrawlLens の検証

このリポジトリで画面と診断エンジンを管理します。変更は専用ブランチのPRで照合します。通常起動とサブディレクトリ配備は同じExpressの診断処理を使います。

```sh
bun install --frozen-lockfile
npm test
npm run lint
node scripts/build-cgi.mjs /preview/crawllens/
node scripts/check-cgi.cjs /preview/crawllens/
```

NodeとBunの版は [.github/workflows/checks.yml](.github/workflows/checks.yml) に従います。CGI検査は診断API・ボット解説・アセット・正規URLを照合します。

KatakataLabでの検証場所は `https://katakatalab.com/preview/crawllens/` です。配備を担当する人・AIは、KatakataLabの非公開運用リポジトリの `docs/PREVIEW.md` で、現在の配備版、17件の照合手順、復旧方法を確認してください。アクセスには運営者から付与された権限を使います。検証完了と一般公開の判断はそれぞれ記録します。
