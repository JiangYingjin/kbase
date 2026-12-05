---
title: API 参考
description: 搜索、文档内容、目录树与索引状态四类 HTTP 接口的请求参数与返回结构。
---

# API 参考

站点对外提供四个只读接口。所有接口返回 JSON，路径参数一律使用 URL 编码。

## 通用约定

| 项 | 约定 |
|---|---|
| 基地址 | `http://<host>:<port>` |
| 方法 | 仅 `GET`（索引触发接口除外） |
| 编码 | UTF-8 |
| 错误格式 | `{"error": "<原因>"}`，配合 4xx/5xx 状态码 |

## 搜索

```http
GET /api/search?q=备份&type=doc&limit=20&page=1
```

| 参数 | 类型 | 默认 | 说明 |
|---|---|---|---|
| `q` | string | 空 | 查询词；为空时返回最近更新 |
| `type` | string | 全部 | `doc` / `rule` / `skill` / `script` |
| `source` | string | 全部 | 来源名，多来源时用于过滤 |
| `limit` | number | 20 | 每页条数，最大 50 |
| `page` | number | 1 | 页码 |
| `sort` | string | 相关度 | `mtime:desc` 表示按更新时间倒序 |

返回示例：

```json
{
  "hits": [
    {
      "path": "handbook:operations.md",
      "title": "运维手册",
      "type": "doc",
      "mtime": 1764892800000
    }
  ],
  "total": 3,
  "timeMs": 12
}
```

## 文档内容

```http
GET /api/doc?path=handbook:operations.md
```

返回渲染后的 HTML、目录与内部链接：

```json
{
  "path": "handbook:operations.md",
  "title": "运维手册",
  "description": "备份、监控与常见故障处理。",
  "html": "<h2 id=\"...\">...</h2>",
  "toc": [{ "level": 2, "text": "备份", "id": "备份" }],
  "links": ["handbook:faq.md"]
}
```

## 目录树

```http
GET /api/tree?source=handbook&dir=guides
```

```json
{
  "source": "handbook",
  "dir": "guides",
  "dirs": ["advanced"],
  "files": ["deploy.md"]
}
```

`dir` 为空时返回来源根目录。请求不存在或未收录的目录会返回 `400`。

## 索引状态

```http
GET /api/meta
```

```json
{ "numberOfDocuments": 6, "isIndexing": false }
```

`?sources=1` 返回来源清单，`?portal=1` 返回索引节点列表（用于门户页）。

## 错误码

| 状态码 | 含义 | 处理建议 |
|---|---|---|
| 400 | 参数缺失或目录未收录 | 检查 `source` / `dir` 是否在配置中 |
| 404 | 文档不存在或已被排除 | 确认路径与扩展名 |
| 500 | 检索服务不可用 | 检查检索服务进程与连接配置 |
