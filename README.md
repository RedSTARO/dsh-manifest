# dsh-manifest

使用 [Git Repo](https://gerrit.googlesource.com/git-repo/) 统一管理 **16 个 DSH 插件**和 RemoteDSH Android 客户端。项目各自保留独立 Git 仓库。同步不会安装或启用插件，也不会写入 DSH 配置档。

## 同步最新代码

所有项目共用 [default.xml](default.xml)。每次运行 `repo sync`，所选项目都跟踪各自 GitHub 默认分支（`main` 或 `master`）的最新提交。分组只筛选项目，不指定版本。

安装 Git 和 `repo` 后，在空目录执行以下命令，默认同步全部 17 个项目：

```sh
mkdir dsh-plugin && cd dsh-plugin
repo init -u https://github.com/RedSTARO/dsh-manifest.git -b main
repo sync -j4
```

如只需要插件，可在首次初始化时使用 `-g plugins`。若目录中已经分别克隆了这些项目，先确保各仓库的改动已保存、远端与清单一致，再用支持 `--use-local-gitdirs` 的 `repo`（已验证 2.75）原地接管。此模式保留各项目自己的 `.git` 目录，须在工作区首次初始化时选择：

```sh
repo init --use-local-gitdirs -u https://github.com/RedSTARO/dsh-manifest.git -b main -g plugins
repo list
repo status
repo sync -j4
```

| 初始化分组 | 同步内容 |
| --- | --- |
| 未指定 | 全部插件和 Android 客户端 |
| `-g plugins` 或 `-g host` | 16 个插件，不含 Android 客户端 |
| `-g monitor` | 仅整机性能栏，支持 Windows 和主机共享设置 |
| `-g remotedsh` | 网关、可选的证书检查、语音插件和 Android 客户端 |
| `-g remote-pairing` | 仅网关和 Android 客户端，适用于[多主机证书配对](#多主机证书配对) |
| `-g gateway` | 仅 HTTPS/WSS 网关 |
| `-g certificates` | 仅本机公开证书检查 |
| `-g voice` | 本地识别服务和官方输入框适配，见[本地语音部署](#本地语音部署) |
| `-g android` | 仅 Android 客户端 |

## 项目目录

除内网网关使用仓库下的 `plugin/` 目录外，插件均从各自仓库根目录安装。各插件的运行版本和依赖要求以自己的说明为准。

| 同步目录 | 分支 | 用途 |
| --- | --- | --- |
| [dsh-antigravity-system-prompt-fix](https://github.com/RedSTARO/dsh-antigravity-system-prompt-fix) | `master` | Antigravity 系统提示兼容修复 |
| [dsh-chat-run](https://github.com/RedSTARO/dsh-chat-run) | `main` | 单击聊天代码块或选区的「运行」，直接在侧栏空闲终端或新终端执行 |
| [dsh-host-browser](https://github.com/RedSTARO/dsh-host-browser) | `main` | 右侧栏主机浏览器 |
| [dsh-lan-https](https://github.com/RedSTARO/dsh-lan-https) | `main` | 本机 HTTPS 公开证书检查，无监听、无私钥访问 |
| [dsh-local-voice](https://github.com/RedSTARO/dsh-local-voice) | `main` | 主机离线 SenseVoice Vulkan 识别服务，只允许本地 GPU，不接管录音界面 |
| [dsh-memory](https://github.com/RedSTARO/dsh-memory) | `main` | 跨会话记忆和项目偏好 |
| [dsh-mobile-terminal](https://github.com/RedSTARO/dsh-mobile-terminal) | `master` | 移动端布局与终端快捷键 |
| [dsh-plugin-subscriptions](https://github.com/RedSTARO/dsh-plugin-subscriptions) | `main` | 多提供商订阅与 API 配置管理；Codex 共享模型支持按套餐排序和流式限流处理，指定账号的模型保持绑定 |
| [dsh-provider-model-picker](https://github.com/RedSTARO/dsh-provider-model-picker) | `master` | 提供商、模型与推理等级选择 |
| [dsh-quota-recovery-notice](https://github.com/RedSTARO/dsh-quota-recovery-notice) | `master` | 配额恢复倒计时和停止等待 |
| [dsh-remote-web-control](https://github.com/RedSTARO/dsh-remote-web-control) | `master` | HTTPS/WSS 网关，固定端口 `3081`，支持直连域名、主机备注和 CA 证书下载，安装目录为 `plugin/`；内置[热重载隔离](#网关热重载) |
| [dsh-session-messenger](https://github.com/RedSTARO/dsh-session-messenger) | `main` | 工作区内独立会话互发消息 |
| [dsh-system-monitor](https://github.com/RedSTARO/dsh-system-monitor) | `main` | 整机性能栏，支持 Windows GPU、网速和电池监控，显示设置由主机按配置档保存，多端共享 |
| [dsh-terminal-clipboard](https://github.com/RedSTARO/dsh-terminal-clipboard) | `main` | Windows 终端剪贴板快捷键 |
| [dsh-voice-input-compat](https://github.com/RedSTARO/dsh-voice-input-compat) | `main` | 适配 DSH 官方输入框、语音设置与错误提示，不再注册识别器 |
| [gmail-mcp](https://github.com/RedSTARO/gmail-mcp) | `main` | Gmail MCP 连接配置，OAuth 凭据由使用者另行配置 |
| [FullscreenWebView](https://github.com/RedSTARO/FullscreenWebView) | `main` | RemoteDSH Android 客户端，支持多主机证书配对、IP 或域名、逐条地址备注和 `.local` 自动发现 |

## 日常维护

```sh
repo list                              # 列出已同步的项目
repo status                            # 查看所有项目的本地改动
repo sync -j4                          # 更新清单和选定分组
repo forall -c 'git status -sb'        # 查看各项目的分支和跟踪状态
```

`repo sync` 不会提交或推送本地改动。开发时在对应仓库使用 Git；若新检出的是分离 HEAD，先用 `repo start <分支名> <项目名>` 建分支。

新增插件时，只在 `default.xml` 添加对应的 `project` 并加入 `plugins,host` 分组。默认继承 `refs/heads/main`，使用其他默认分支的项目显式指定 `refs/heads/分支名`。仓库更改默认分支时同步更新清单，不使用提交号或标签作为 `revision`。不要将凭据、密钥、依赖目录或本地备份加入清单。

## 插件边界与验收

插件不按 DSH 版本号拒载。组合包不设 `engines.dsh`，需要声明的 `@deepseek-ai/dsh` 或 `@deepseek-ai/dsh-*` 对等依赖使用 `*`，否则宿主仍会按对等依赖拦截。实际接口、平台、权限和本地引擎授权要求照常生效；出错时排查对应服务或插件日志，不设置版本豁免。开发依赖和锁文件用来复现构建，不是宿主准入条件。

分组只用于源码同步，不是安装依赖。每个仓库自带安装清单、入口和回归测试。新增插件的运行时、构建和测试均不得读取其他本地插件仓库、改写其对象或覆盖其配置。面向 DSH 的集成请用宿主公开服务、事件、目录和插槽；可选能力撤销时释放资源。不能安全实现的功能要明确不可用，不能换用另一插件的私有实现。

在完整 `plugins` 工作区根目录，用 Node 24 执行以下检查。若只有 Repo 的清单检出，可将命令中的 `dsh-manifest` 换成 `.repo/manifests`。检查工具只用于维护，不参与任何插件安装或启动。

```sh
node dsh-manifest/scripts/check-boundaries.mjs .
node --test dsh-manifest/test/boundaries.test.mjs
```

然后在改动的插件自身仓库安装其开发依赖并执行 `npm test`，有 `build` 的仓库还需核对提交的产物。使用 `npm pack --dry-run --ignore-scripts` 检查发布文件时，进入**安装目录**而非测试工程。动态宿主测试将 `DSH_INSTALL_DIR` 指向待验证的 CLI 包目录，不能以静态检查替代。保持各仓库独立提交和回滚。

### 宿主验收

若有一套**可信、已经安装**的 Web 插件组合，包含官方语音包和 `dsh-local-voice`，可用待验证的 CLI 做独立启动测试。通过一次测试不保证后续 DSH 版本可用。

```sh
node dsh-manifest/scripts/check-runtime.mjs /path/to/node_modules/@deepseek-ai/dsh /path/to/profiles/web
```

该脚本复制已安装的包清单和依赖（开发链接仍指向原仓库），使用空白临时主目录和临时回环端口，不复制用户补丁、密钥或会话。会运行宿主代码，不是安全沙箱。第三个可选参数为已审阅的部署覆盖层。

测试检查启动、无变更热重组、客户端模块、网关接口、语音来源和退出。GPU 模式在 Linux 普通用户下用临时替身验证本地注册，不执行语音引擎，不采集音频。外部 MCP 不会启动。实际页面交互、远端服务和数据迁移应另行验收。正式切换前需要停机备份完整的 DSH 数据目录及外链插件。新版工作区、日程写回 v3 后不能直接换回旧程序读取。

另有一项跨版工作区迁移测试，传入的两个路径均为 CLI 包目录，不是用户数据目录：

```sh
DSH_OLD_CLI=/path/to/old/node_modules/@deepseek-ai/dsh \
DSH_NEW_CLI=/path/to/new/node_modules/@deepseek-ai/dsh \
node --test dsh-manifest/test/workspace-upgrade.test.mjs
```

测试先用旧版在临时目录生成两个工作区和三个合成会话，退出后复制存储。新版迁移并重新启动，核对工作区 ID、主目录、会话归属、顺序、置顶和归档；最后用旧版打开未迁移的备份并恢复会话。测试不启动模型、Web 服务或定时任务，不读取真实配置档。

### 网关热重载

网关从 `0.5.1` 起自行隔离 HTTPS/WSS 监听器的热重载上下文。初次启动、重试和切换 Wi-Fi 都走同一路径，不改写宿主、全局队列或其他插件的行为。**升级 DSH 后不需要再给宿主打补丁**。旧监听器需要在主机端重新开启或重载网关，原连接会断开。若宿主事务接口不再可识别，网关会明确提示错误，不改用明文或其他端口。

在已安装开发依赖的网关仓库运行队列、回环 HTTPS/WSS 与换网测试：

```sh
DSH_INSTALL_DIR=/path/to/node_modules/@deepseek-ai/dsh npm run test:hmr
```

若已准备好上文的 Web 插件组合，在 `check-runtime.mjs` 命令前加 `DSH_CHECK_HMR=1`，可在临时配置档中验证重组后网关的停用、启用和配置保存。

## 部署注意事项

- 本地 `link:` 跟随源码，`file:` 压缩包和从 Git 安装的副本不会随工作区更新。请在插件管理器核对实际安装来源；更新模型订阅等关键插件前，先确保另有可用模型，留好本机操作途径和备份。
- 同步不会自动安装插件。**已通过本地链接安装的用户更新前务必检查版本**：旧迁移包 2.x 曾同时承担关闭旧 HTTP 和启动 HTTPS 的工作。先从主机本地停用并卸载 HTTP 0.2.x，再准备并单独启用 `dsh-remote-web-control/plugin` 的 HTTPS 版本。确认 3081 只有 HTTPS/WSS 后，方可将旧迁移包更新到 3.x 的可选证书检查。后者不负责接入、签发、续签或启停。

### 本地语音部署

1. 先启用官方「语音输入」，按 [dsh-local-voice](https://github.com/RedSTARO/dsh-local-voice) 部署并授权主机上的离线引擎。已部署的引擎可以继续使用。
2. 安装并启用 `dsh-local-voice`。它单独提供主机识别，沿用原有识别器 ID，关闭 CPU 和云端识别；不依赖远程网关或兼容助手。
3. 要在官方工具栏和设置中只展示本地识别，请再启用 `dsh-voice-input-compat` 3.x。RemoteDSH 继续使用 WebView 的麦克风。没有可用的本地服务时停止识别，不改用云端。

**从兼容助手 2.x 迁移**：先暂停录音，更新并重载助手至 3.x，使其释放旧识别器，然后安装本地识别服务。不要同时运行 2.x 和新服务。确认只有一个主机 GPU 识别器后恢复听写。若把两个本地组合包都停用，官方语音路由可能恢复，请先停用官方语音或另行保证离线限制。

### 多主机证书配对

1. 在每台 DSH 主机上按[网关说明](https://github.com/RedSTARO/dsh-remote-web-control#安装)独立签发内网证书，已有证书可继续使用。不要在主机间复制证书目录，私钥只留在签发主机上。
2. 从可信主机的「设置 → 远程网页控制」开启远程访问，下载 `.cer` 公开证书并安全传到手机。此功能由网关提供，无需另装 `dsh-lan-https`。
3. 在 RemoteDSH「我的主机 → 导入证书」中选择文件，按[客户端说明](https://github.com/RedSTARO/FullscreenWebView#多主机证书配对)逐组核对完整 SHA-256 指纹，再点「信任并保存」。通过「添加地址」输入内网 IP 或域名，保留 HTTPS 和 `3081`，可为每条地址单独添加备注。点主机卡片右上角的「…」可修改或清除备注。

使用直连域名时，先将 DNS 解析到主机，再在主机本地「设置 → 远程网页控制」填写直连域名（如 `dsh.example.com`，不含协议和端口），保存后重新开启远程访问。DroidSpaces 会用原 CA 更新服务证书；固定地址主机按网关说明签发包含域名的证书。主机备注与手机地址备注分别保存。

以后新增主机不需要重编 APK 或安装系统 CA。主机只换 IP 时可编辑设备地址；更换 CA 后需重新核对、导入，并移除不再使用的旧记录。
