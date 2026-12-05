# 测试与验收

公开版只保留可本地复现的检查项。所有命令都在项目根目录执行。

## 1. 环境检查

```bash
node --version        # ≥ 20
pnpm --version        # ≥ 9
curl -s "${MEILI_HOST:-http://127.0.0.1:7700}/health"
```

`/health` 返回 `{"status":"available"}` 即检索服务可用。

## 2. 建立 demo 索引

```bash
scripts/demo.sh index
curl -s http://127.0.0.1:8051/api/meta
```

预期：`numberOfDocuments` = 6，`isIndexing` = false。

## 3. 搜索契约

```bash
# 关键词命中
curl -s 'http://127.0.0.1:8051/api/search?q=备份&limit=5'

# 类型过滤（demo 数据全部是 doc）
curl -s 'http://127.0.0.1:8051/api/search?q=索引&type=doc&limit=5'

# 空查询 = 最近更新，按 mtime 倒序
curl -s 'http://127.0.0.1:8051/api/search?sort=mtime:desc&limit=5'
```

验收点：

- `hits[].path` 形如 `demo:operations.md`；
- 每条命中带 `title`、`type`、`mtime`；
- `total` 与实际命中数一致，`timeMs` 为数字。

## 4. 文档与目录接口

```bash
curl -s 'http://127.0.0.1:8051/api/doc?path=demo:architecture.md'
curl -s 'http://127.0.0.1:8051/api/tree?source=demo&dir='
```

验收点：

- 文档接口返回 `html`、`toc`、`links`，且 `html` 不含首个 `<h1>`（标题由页面另行渲染）；
- 目录接口返回 `dirs` 与 `files`；
- 请求不存在的路径返回 404，未收录目录返回 400。

## 5. 页面验收

```bash
scripts/demo.sh build
scripts/demo.sh start --bg
```

- 首页：「最近更新」加载完成，显示 6 篇文档；
- 文档页：左栏搜索/文件、右侧正文与 TOC，TOC 可跳转；
- 移动端（窄屏）：浏览/阅读两态切换，返回键可用；
- 搜索：输入关键词出现高亮摘要，点击命中后右侧打开对应文档。

## 6. 性能预算（本机量级）

| 指标 | 预算 | 说明 |
|---|---|---|
| 搜索 P50 | < 30 ms | 本地检索服务，不含网络 |
| 文档页热缓存 | < 30 ms | 渲染缓存命中 |
| 冷渲染 | < 200 ms | 未命中缓存，首次打开 |
| 500 篇全量索引 | 约 3 s | 纯文本索引，不含嵌入 |

这些数字用于发现数量级退化，不作为 SLA。

## 7. 变更后的最小回归

1. `pnpm build` 通过；
2. 上述搜索、文档、目录三类接口各一条 200；
3. 修改任意文档后 `pnpm index`，确认「最近更新」时间变化、正文更新。
