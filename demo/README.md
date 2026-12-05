# Demo 数据源

这里的 Markdown 全部是**合成内容**（虚构的文档产品 Lumen），用于：

- 本地演示与截图，不暴露任何真实文档标题或路径；
- 新贡献者无需私人数据即可跑通索引与检索。

## 隔离方式

| 维度 | 生产 | Demo |
|---|---|---|
| 来源配置 | `config/sources.json` | `demo/sources.demo.json` |
| 检索索引 | `kbase` | `kbase_demo` |
| 站点端口 | 8041 | 8051 |
| 渲染缓存 | `/var/cache/kbase` | `/tmp/kbase-demo-cache` |
| 构建目录 | `.next` | `.next-demo` |

## 用法

```bash
scripts/demo.sh build   # 首次或改代码后构建到 .next-demo
scripts/demo.sh index   # 建 kbase_demo 索引（可重复执行）
scripts/demo.sh start   # 前台启动 8051
```

也可以 `scripts/demo.sh stop` 结束后台进程。截图产物放在 `demo/screenshots/`。
