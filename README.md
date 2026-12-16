<p align="center"><img src="assets/icon.png" alt="" width="84"></p>

# 绮梦助手 · Qimeng Assistant

给 Hearthroom 角色卡作者的 Windows 工具。用同一段剧本比较多个模型的表现，找出故事里的套话、记忆冲突和替玩家做决定的原句。也可以只粘贴一段文字，离线看看哪里读起来不自然。

社区独立项目。桌面界面和命令行共享评测逻辑，在线操作由用户电脑上的 Hearthroom CLI 执行。

## 先试一段，免登录、免积分

如仓库有发布免安装包，请在 **Releases** 下载文件名含 `win64` 的应用压缩包，解压整个文件夹，双击 **绮梦助手.exe**。请保留旁边的资源文件。GitHub 自动生成的 Source code 压缩包是源码，运行方法见下方。

1. 在左侧打开 **剧情评测**，点击 **填入示例**。
2. 按 **Ctrl + Enter** 生成报告，点击 **伪人感**，展开第 2 轮。
3. 对照玩家的拒绝和角色替玩家点头的原句。觉得需要修改就选 **加入改稿**，有意为之的表达可以 **忽略**。
4. 点击 **复制改稿清单**，把选中的线索交给编辑或写作助手。

本地规则提供复核线索，不能判定内容是否由 AI 创作。格式协议因卡而异，自定义状态栏、人物说谎或刻意重复可能造成误报。

## 能做什么

| 场景 | 用法 |
| --- | --- |
| 试跑新卡 | 添加含 `card.json` 的目录。先做本地快测，再按需选择模型、剧本、开场和预算 |
| 对比改稿效果 | 在测试报告勾选两份记录，查看命中占比和原句变化 |
| 复查手机与电脑布局 | 使用 CLI 预览壳回放对话，检查溢出、破图和按钮响应 |
| 管理图床 | 跨页多选、Shift 连选、调整顺序，批量复制直链、Markdown、HTML 或 JSON |
| 同步和备份 | 对比本地与线上内容，按字段选择同步，保留修改前快照 |

更多导入格式、快捷键、开销说明和命令示例见 [使用说明](使用说明.md)。仓库内的 [剧本](示例剧本.json) 和 [聊天样例](test/sample-chat.txt) 都是虚构测试材料。

## 从源码运行

使用 Windows x64 和 [Node.js](https://nodejs.org/) 22.12 或更高版本，建议使用 Node.js 24 x64。解压源码，在含有 `package.json` 的目录打开 PowerShell。

```powershell
npm.cmd ci
npm.cmd start
```

首次启动或打包需要下载锁定版本的 Electron。如下载失败，请检查网络和 [Electron 安装说明](https://www.electronjs.org/docs/latest/tutorial/installation)。若已有相同版本的官方 Windows x64 运行时，打包和窗口测试可通过 `ELECTRON_DIST` 指向其中含 `electron.exe` 的目录。

仅用命令行评测本地样例时，可跳过开发依赖。

```powershell
npm.cmd ci --omit=dev
.\qm.cmd review .\test\sample-chat.txt --compact
.\qm.cmd test plan --script .\示例剧本.json --model A,B --budget 40 --reserve 10
```

以上两条助手命令只做本地评测和预算试算。若之后要启动桌面版，请重新执行完整的 `npm.cmd ci`。

### 可选组件

- **Hearthroom CLI** 需另行从平台官方渠道获取。工作区设置中可检查版本与授权。本地卡体检、快测、双端巡检需要 CLI，线上测卡、同步、读取会话和图床操作还需自己的账号权限。开发验证使用 CLI 0.13.19。
- **Ollama** 仅用于可选的剧情深评。请确认选择的是可信的本机离线模型。

### 开发和打包

| 命令 | 用途 |
| --- | --- |
| `npm.cmd test` | 运行 Node.js 测试，使用虚构数据和临时目录 |
| `npm.cmd run smoke` | 测试桌面操作、模拟上传和模拟付费，需 CLI 做本地卡检查 |
| `npm.cmd run package` | 构建 `dist/绮梦助手-win32-x64` |
| `npm.cmd run verify` | 在临时目录构建并验证命令行和双端回放，需 CLI 和可用的预览壳 |
| `npm.cmd run release` | 在 Windows 上依次测试、构建、验证并用 Windows PowerShell 生成 UTF-8 发行 ZIP 并逐文件校验 |

## 数据、授权与费用

- 开源版首次启动时扫描列表为空。配置、缓存和未关联角色卡的报告默认位于 `%LOCALAPPDATA%\QimengAssistant-OSS`。测试可用环境变量 `QM_DATA_DIR` 指定独立目录。
- 手动添加已有卡后可读到该卡目录中的历史报告。关联卡的评测和备份分别写入卡目录下的 `测试报告` 与 `原版备份`。即使更换助手目录，本机 Hearthroom CLI 仍可能保持登录。
- 真实测卡会上传试验副本及相关素材，并可能消耗积分。预留与预算只在请求发出前检查，实际结算以平台为准。预览含外部链接的卡片可能发起网络请求。同步、上传和删除会影响线上数据。
- 反馈问题时请使用虚构样例，移除账号、路径、素材链接和私有剧情。不要提交 `.hearthroom`、授权信息、报告、运行数据或备份。

## 许可

本项目代码采用 [MIT 许可证](LICENSE)。外部平台和第三方组件适用各自条款，详见 [第三方声明](THIRD_PARTY.md)。
