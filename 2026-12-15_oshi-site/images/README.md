# images

- トップの写真は `data/site.json` の `hero` で決める（写真はここに保存しない）
  - `image`：X の画像の URL、`post`：元の投稿、`credit`：出所、`note`：ひとこと
- 写真のページは、公式 X の投稿の URL を `data/gallery.json` に書く
  例：`{ "group": "見出し", "url": "https://x.com/…/status/…", "caption": "ひとこと" }`
- 自分で撮った写真を置くときは、位置情報（撮った場所の記録）を消してからここに入れる
