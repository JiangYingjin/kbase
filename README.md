# KBase — 把散落的 Markdown 变成一个可搜索的知识库

多源索引、全文检索、目录浏览与阅读视图一体的轻量知识库。后端只读 Markdown，索引可随时重建。

![搜索与阅读：左侧命中列表，右侧正文与目录](demo/screenshots/kbase-search.png)

## 它解决什么问题

- **文档散在多个目录**：笔记、项目文档、脚本说明各自为政，没有一个统一的入口；
- **全文搜索缺上下文**：`grep` 能找字符串，但不能按类型、来源过滤，也不会给出去重后的最新版本；
- **现有 wiki 太重**：要迁移、要数据库、要账号体系，而大多数个人与小团队只需要「搜得到、读得顺」。

KBase 在原文之上加一层索引：不搬文件、不改格式，搜索与阅读都在原目录上完成。

## 快速开始

需要 Node.js ≥ 20、pnpm ≥ 9 和一个本地 Meilisearch。

```bash
pnpm install

# 1. 启动检索服务（或使用已有的 Meilisearch）
docker run -d --name meilisearch -p 7700:7700 \
  -e MEILI_MASTER_KEY=dev-key -v meili:/meili_data getmeili/meilisearch:v1.9

# 2. 配置检索服务连接
cat > .env <<'EOF'
MEILI_HOST=http://127.0.0.1:7700
MEILI_MASTER_KEY=dev-key
EOF

# 3. 建索引并启动
pnpm index
pnpm dev        # http://127.0.0.1:8041
```

没有自己的文档也能先看效果——仓库自带合成 demo 数据：

```bash
scripts/demo.sh build     # 构建到 .next-demo，不覆盖生产 .next
scripts/demo.sh index     # 索引 demo/docs 到 kbase_demo
scripts/demo.sh start     # http://127.0.0.1:8051
```

Demo 使用独立端口、独立检索索引与独立缓存目录，不会碰到你自己的数据。

## 配置一个数据源

```json
{
  "sources": [
    {
      "name": "handbook",
      "label": "Handbook",
      "root": "./content",
      "include": ["*"],
      "includeRootMd": true,
      "defaultType": "doc",
      "mtimeSource": "stat"
    }
  ]
}
```

增加一个来源只需要加一段 JSON。`include` 控制收录目录，`exclude` 排除草稿或归档，`typePrefixRules` 把目录映射为类型标签（rule / skill / script）。

## 架构

```text
 文件系统                索引器                  检索服务
┌──────────┐   扫描   ┌─────────────┐  批量写入  ┌────────────┐
│ Markdown │ ───────► │ 哈希 + 增量 │ ─────────► │ 全文索引   │
└──────────┘          └──────┬──────┘            └─────┬──────┘
                             │ 渲染                     │ 查询
                             ▼                          ▼
                      ┌─────────────┐            ┌────────────┐
                      │ HTML 缓存   │ ◄── 读取 ── │ Web 站点   │
                      └─────────────┘            └────────────┘
```

- **索引器**：扫描、内容哈希、增量判定；不提供 HTTP；
- **渲染器**：Markdown → HTML、TOC、内部链接改写；结果按哈希缓存；
- **站点**：Next.js 页面与 API，WebSocket 推送索引更新；
- **检索服务**：Meilisearch，只存可重建的派生数据。

## 关键决策

- **索引可丢弃**：所有派生数据都能从源文件重建，排障时直接删索引重扫，不需要数据修复脚本。
- **渲染前置**：打开文档时不再现场渲染与高亮，热文档直接读缓存；代价是索引阶段更重。
- **来源与检索解耦**：多来源只是配置里的数组；站点不直接扫盘，避免多副本互相覆盖。
- **原文不动**：不需要迁移、不需要 frontmatter（有则用于标题与摘要），存量 Markdown 直接可用。

## 指标

以下为本机实测（单一 Meilisearch 实例，约 2,000 篇 Markdown）：

| 指标 | 数值 | 口径 |
|---|---|---|
| 搜索延迟 | P99 < 30 ms | 本地检索服务，不含网络 |
| 热文档打开 | < 30 ms | 渲染缓存命中 |
| 500 篇全量索引 | 约 3 s | 纯文本索引，不含嵌入 |

没有做大规模、多副本或公网延迟评测；这些数字用于判断量级，不作为 SLA。

## 边界与未做

- 不提供托管服务，也不带账号体系；需要鉴权时放在反向代理之后；
- 不做权限隔离：未被声明的目录不会被索引，但不要把敏感文件放进已声明的来源；
- 中文默认按单字切分，精确度一般；可以启用中文分词插件；
- 目前没有公开的 benchmark 与多租户测试。

## 文档

- `docs/architecture.md` — 组件边界与失败模型
- `docs/operations.md` — 部署、备份、监控与排障
- `docs/testing-playbook.md` — 检索与端到端验收
- `demo/README.md` — demo 数据源与隔离方式

## License

TBD（发布前补 LICENSE；代码与依赖需先做许可证审计）。
