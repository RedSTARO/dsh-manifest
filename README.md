# dsh-manifest

使用 [Git Repo](https://gerrit.googlesource.com/git-repo/) 统一管理 **15 个 DSH 插件**和 RemoteDSH Android 客户端。项目各自保留独立 Git 仓库。同步不会安装或启用插件，也不会写入 DSH 配置档。

## 同步最新代码

安装 Git 和 `repo` 后，在空目录执行以下命令。默认同步 [default.xml](default.xml) 中全部 16 个项目：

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
| `-g plugins` 或 `-g host` | 15 个插件，不含 Android 客户端 |
| `-g monitor` | 仅整机性能栏，支持 Windows 和主机共享设置 |
| `-g remotedsh` | 网关、可选的证书检查、语音插件和 Android 客户端 |
| `-g gateway` | 仅 HTTPS/WSS 网关 |
| `-g certificates` | 仅本机公开证书检查 |
| `-g voice` 或 `-g android` | 仅语音插件或仅 Android 客户端 |

## 项目目录

除内网网关使用仓库下的 `plugin/` 目录外，插件均从各自仓库根目录安装。各插件的运行版本和依赖要求以自己的说明为准。

| 同步目录 | 分支 | 用途 |
| --- | --- | --- |
| [dsh-antigravity-system-prompt-fix](https://github.com/RedSTARO/dsh-antigravity-system-prompt-fix) | `master` | Antigravity 系统提示兼容修复 |
| [dsh-chat-run](https://github.com/RedSTARO/dsh-chat-run) | `main` | 单击聊天代码块或选区的「运行」，直接在侧栏空闲终端或新终端执行 |
| [dsh-host-browser](https://github.com/RedSTARO/dsh-host-browser) | `main` | 右侧栏主机浏览器 |
| [dsh-lan-https](https://github.com/RedSTARO/dsh-lan-https) | `main` | 本机 HTTPS 公开证书检查，无监听、无私钥访问 |
| [dsh-memory](https://github.com/RedSTARO/dsh-memory) | `main` | 跨会话记忆和项目偏好 |
| [dsh-mobile-terminal](https://github.com/RedSTARO/dsh-mobile-terminal) | `master` | 移动端布局与终端快捷键 |
| [dsh-plugin-subscriptions](https://github.com/RedSTARO/dsh-plugin-subscriptions) | `main` | 多提供商订阅与 API 配置管理 |
| [dsh-provider-model-picker](https://github.com/RedSTARO/dsh-provider-model-picker) | `master` | 提供商、模型与推理等级选择 |
| [dsh-quota-recovery-notice](https://github.com/RedSTARO/dsh-quota-recovery-notice) | `master` | 配额恢复倒计时和停止等待 |
| [dsh-remote-web-control](https://github.com/RedSTARO/dsh-remote-web-control) | `master` | HTTPS/WSS 网关，固定端口 `3081`，安装目录为 `plugin/`，可[单独检出 0.4.1](gateway-0.4.1.xml) |
| [dsh-session-messenger](https://github.com/RedSTARO/dsh-session-messenger) | `main` | 工作区内独立会话互发消息 |
| [dsh-system-monitor](https://github.com/RedSTARO/dsh-system-monitor) | `main` | 整机性能栏 1.5.0：Windows GPU、网速和电池监控，显示设置由主机按配置档保存，多端共享 |
| [dsh-terminal-clipboard](https://github.com/RedSTARO/dsh-terminal-clipboard) | `main` | Windows 终端剪贴板快捷键 |
| [dsh-voice-input-compat](https://github.com/RedSTARO/dsh-voice-input-compat) | `main` | 复用 DSH 官方录音控件，仅由主机本地 SenseVoice Vulkan 转写 |
| [gmail-mcp](https://github.com/RedSTARO/gmail-mcp) | `main` | Gmail MCP 连接配置，OAuth 凭据由使用者另行配置 |
| [FullscreenWebView](https://github.com/RedSTARO/FullscreenWebView) | `main` | RemoteDSH Android 客户端，支持固定 `.local` 入口和换网重试 |

## 复现 RemoteDSH 1.4.0

要让客户端和主机使用配套源码，请在新目录使用 [RemoteDSH 1.4.0 固定清单](remotedsh-1.4.0.xml)。`default.xml` 继续跟踪开发分支，`-g remotedsh` 仅筛选项目，不锁定版本。

```sh
repo init -u https://github.com/RedSTARO/dsh-manifest.git -b main -m remotedsh-1.4.0.xml
repo sync -c -j4
repo manifest -r
```

| 项目 | 固定提交 | 用途 |
| --- | --- | --- |
| `dsh-remote-web-control` | [20a9d48](https://github.com/RedSTARO/dsh-remote-web-control/commit/20a9d481d14aa211fd442de071f5e26c238996e5) | 0.4.1 网关及后续目录选择、登录页和流清理修订 |
| `dsh-lan-https` | [d4255e4](https://github.com/RedSTARO/dsh-lan-https/commit/d4255e4626d578a5ac3b3485fe256c744d5316c9) | 3.0.0 可选公开证书检查，不提供监听 |
| `dsh-voice-input-compat` | [71d3fbb](https://github.com/RedSTARO/dsh-voice-input-compat/commit/71d3fbb94eefb52c66a4d701edf700a2266dea8a) | 2.0.0 官方输入框录音，仅由已授权的主机 SenseVoice Vulkan 引擎转写 |
| `FullscreenWebView` | [93d7019](https://github.com/RedSTARO/FullscreenWebView/commit/93d701974c7ecc59f6b8d1ea365eae8c35489802) | Android 1.4.0，迁移旧入口并在前台有限重试 |

先按[网关说明](https://github.com/RedSTARO/dsh-remote-web-control/tree/20a9d481d14aa211fd442de071f5e26c238996e5#安装)配置主机，再按[客户端说明](https://github.com/RedSTARO/FullscreenWebView/tree/93d701974c7ecc59f6b8d1ea365eae8c35489802#构建与单元测试)匹配公开 CA 和固定名称。mDNS 只用于本地发现；跨网段时可用 `-PremoteDshLanIp=192.168.50.20` 在构建时添加一个兼容 IP（请替换示例地址）。不要提交部署参数或私钥。

## 单独检出远程网页控制 0.4.1

[网关固定清单](gateway-0.4.1.xml) 只同步 [dsh-remote-web-control 0.4.1](https://github.com/RedSTARO/dsh-remote-web-control/commit/e13f1e7d658d4c986397094263e4c27c07e2d40a)，不包含迁移包、语音插件或 Android 客户端。默认清单继续跟踪 `master`，历史 RemoteDSH 1.3.0 清单不变。在新的空目录执行：

```sh
repo init -u https://github.com/RedSTARO/dsh-manifest.git -b main -m gateway-0.4.1.xml
repo sync -c
```

按[网关说明](https://github.com/RedSTARO/dsh-remote-web-control/tree/e13f1e7d658d4c986397094263e4c27c07e2d40a#安装)配置证书并安装 `dsh-remote-web-control/plugin`。DroidSpaces 上的网关会跟随 Wi-Fi 地址，支持固定的 `.local` 名称。HTTPS/WSS 不限制客户端来源网段；能连到 `3081` 的设备均可打开登录页，控制主机仍需访问口令。跨网段时 `.local` 可能无法解析，可使用证书覆盖的当前 IP。

## 日常维护

```sh
repo list                              # 列出已同步的项目
repo status                            # 查看所有项目的本地改动
repo sync -j4                          # 更新清单和选定分组
repo sync dsh-system-monitor           # 只更新指定项目
repo forall -c 'git status -sb'        # 查看各项目的分支和跟踪状态
repo manifest -r -o snapshot.xml       # 导出当前工作区的精确版本
```

`repo sync` 不会提交或推送本地改动。开发时在对应仓库使用 Git；若新检出的是分离 HEAD，先用 `repo start <分支名> <项目名>` 建分支。添加新插件时，在 `default.xml` 添加对应的 `project`，指定实际分支并加入 `plugins,host` 分组。不要将凭据、密钥、依赖目录或本地备份加入清单。

## 插件边界与验收

分组只用于源码同步，不是安装依赖。每个仓库自带安装清单、入口和回归测试。新增插件的运行时、构建和测试均不得读取其他本地插件仓库、改写其对象或覆盖其配置。面向 DSH 的集成请用宿主公开服务、事件、目录和插槽；可选能力撤销时释放资源。不能安全实现的功能要明确不可用，不能换用另一插件的私有实现。

在完整 `plugins` 工作区根目录，用 Node 24 执行以下检查。若只有 Repo 的清单检出，可将命令中的 `dsh-manifest` 换成 `.repo/manifests`。检查工具只用于维护，不参与任何插件安装或启动。

```sh
node dsh-manifest/scripts/check-boundaries.mjs .
node --test dsh-manifest/test/boundaries.test.mjs
```

然后在改动的插件自身仓库安装其开发依赖并执行 `npm test`，有 `build` 的仓库还需核对提交的产物。使用 `npm pack --dry-run --ignore-scripts` 检查发布文件时，进入**安装目录**而非测试工程。动态宿主测试分别用已声明版本的 `DSH_INSTALL_DIR`，不能以静态门检替代。保持各仓库独立提交和回滚。

### 双版本验收

若有一套**可信、已经安装**的 Web 插件组合，可用对应 CLI 做独立启动测试。此工作区验证的是 DSH `0.3.0-rc.2` 与 `0.4.0-rc.1`，不表示后续版本已通过。当前组合包括官方语音包和本地语音限制，不能用版本豁免代替适配。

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

## 复现 RemoteDSH 1.3.0

在另一个空目录选择[固定版本清单](remotedsh-1.3.0.xml)。该清单独立锁定四个 RemoteDSH 项目，不会随默认清单的扩展而变动：

```sh
repo init -u https://github.com/RedSTARO/dsh-manifest.git -b main -m remotedsh-1.3.0.xml
repo sync -j4
repo manifest -r
```

## 部署注意事项

- 同步不会自动安装插件。**已通过本地链接安装的用户更新前务必检查版本**：旧迁移包 2.x 曾同时承担关闭旧 HTTP 和启动 HTTPS 的工作。先从主机本地停用并卸载 HTTP 0.2.x，再准备并单独启用 `dsh-remote-web-control/plugin` 的 HTTPS 版本。确认 3081 只有 HTTPS/WSS 后，方可将旧迁移包更新到 3.x 的可选证书检查。后者不负责接入、签发、续签或启停。1.3.0 固定清单仍保留历史交付，不用于这次迁移。
- 在自己的主机上按[网关说明](https://github.com/RedSTARO/dsh-remote-web-control#安装)签发内网证书。构建 Android 应用前，按[客户端说明](https://github.com/RedSTARO/FullscreenWebView#连接和升级)替换内网地址和 CA 公共证书。私钥只留在主机上，不要放入源码或 APK。
