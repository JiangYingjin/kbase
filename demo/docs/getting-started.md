---
title: 快速开始
description: 从零启动 Lumen：准备环境、写第一份配置、建立索引并验证搜索。
---

# 快速开始

这篇文档用一条最短路径把 Lumen 跑起来。全部命令都在项目根目录执行。

## 1. 准备环境

| 组件 | 版本 | 用途 |
|---|---|---|
| Node.js | ≥ 20 | 运行站点与索引器 |
| pnpm | ≥ 9 | 依赖管理 |
| Meilisearch | ≥ 1.6 | 全文检索 |

```bash
node --version   # v20.x 或更高
pnpm --version   # 9.x 或更高
```

## 2. 写第一份配置

在 `config/sources.json` 中声明文档来源。一个最小配置只要一个来源：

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

字段含义：

- `root`：文档根目录，相对路径以项目根为基准；
- `include`：要收录的顶层目录，`*` 表示全部；
- `includeRootMd`：是否收录根目录下的 Markdown 文件；
- `mtimeSource`：最近更新时间取文件时间（`stat`）还是 Git 提交时间（`git`）。

## 3. 建立索引

```bash
pnpm index
```

首次运行会渲染全部文档，输出类似：

```text
[index] scan: 6 files
[index] render: 6 fresh, 0 cached
[index] upsert: 6 documents in 412ms
```

之后再次运行只处理有变化的文件——渲染结果按内容哈希缓存，未变化的文档直接复用。

## 4. 启动站点

```bash
pnpm dev
```

访问 `http://127.0.0.1:8041`，在搜索框输入任意关键词，例如「备份」，应该能命中 [运维手册](operations.md)。

## 5. 验证清单

- [ ] 首页「最近更新」能看到 6 篇文档
- [ ] 搜索 `索引` 返回至少 3 条结果
- [ ] 打开文档页，右侧目录可以跳转到对应小节
- [ ] 修改任意文档后，刷新页面能看到新内容

## 下一步

- 想了解内部实现，读 [架构说明](architecture.md)；
- 要接入自己的服务，读 [API 参考](api-reference.md)；
- 部署到服务器前，先看 [运维手册](operations.md)。
