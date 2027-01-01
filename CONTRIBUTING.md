# 贡献指南

首版维护范围为 Windows x64。请用 Node.js 24 和 Python 3.11+，保留 npm 锁文件。新代码按职责放入 src/shared、src/core、src/main 或 src/ui。

1. 从干净检出运行 `npm ci`。修改后运行 `npm run format` 和 `npm run check`，覆盖格式、严格类型、单元测试和构建。
2. 对桌面行为运行 `npm run smoke`。测试使用临时配置，不发送真实模型请求，不访问外部主机。具备 WSL2 Ubuntu 时可先设置 `$env:ROS_TEST_WSL='1'`，比较 Windows 和 Ubuntu 的结果。
3. 修改构建或原生集成后运行 `npm run package:win` 和 `node tests/desktop.mjs --packaged`，并确认包中没有私人文件。
4. 新增 IPC 操作先定义可验证的请求，再实现主进程处理并补充失败测试。不得接收来自页面的任意命令。变更模型转发、执行范围或费用行为时，在评审中显式说明。
5. 对外行为变化同步 README、CHANGELOG、docs 和 memory 中对应的事实。PR 请写明动机、复现步骤、测试结果和限制。截图只能使用公开示例。

禁止提交会话、真实项目数据、密钥、用户目录或实际主机清单。模型辅助开发的临时任务、运行和用户记录可放在 `.agent_memory/` 下，不参与 Git 跟踪。
