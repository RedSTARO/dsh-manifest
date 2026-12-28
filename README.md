# dsh-manifest

使用 [Git Repo](https://gerrit.googlesource.com/git-repo/) 统一管理 **16 个 DSH 插件**和 RemoteDSH Android 客户端。项目各自保留独立 Git 仓库。同步不会安装或启用插件，也不会写入 DSH 配置档。

## 同步最新代码

安装 Git 和 `repo` 后，在空目录执行以下命令。默认同步 [default.xml](default.xml) 中全部 17 个项目：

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
| `-g remotedsh` | 网关、迁移包、语音插件和 Android 客户端 |
| `-g gateway` | 网关与迁移包，保持两个目录相邻 |
| `-g voice` 或 `-g android` | 仅语音插件或仅 Android 客户端 |

## 项目目录

插件默认安装路径是各仓库根目录，两个例外如下表所示。各插件的运行版本和依赖要求以自己的说明为准。

| 同步目录 | 分支 | 用途 |
| --- | --- | --- |
| [dsh-antigravity-system-prompt-fix](https://github.com/RedSTARO/dsh-antigravity-system-prompt-fix) | `master` | Antigravity 系统提示兼容修复 |
| [dsh-chat-run](https://github.com/RedSTARO/dsh-chat-run) | `main` | 单击聊天代码块或选区的「运行」，直接在侧栏空闲终端或新终端执行 |
| [dsh-host-browser](https://github.com/RedSTARO/dsh-host-browser) | `main` | 右侧栏主机浏览器 |
| [dsh-lan-https](https://github.com/RedSTARO/dsh-lan-https) | `main` | 已安装旧版 HTTP 网关时的迁移包，复用相邻网关目录，不增加端口 |
| [dsh-memory](https://github.com/RedSTARO/dsh-memory) | `main` | 跨会话记忆和项目偏好 |
| [dsh-mobile-terminal](https://github.com/RedSTARO/dsh-mobile-terminal) | `master` | 移动端布局与终端快捷键 |
| [dsh-plugin-subscriptions](https://github.com/RedSTARO/dsh-plugin-subscriptions) | `main` | 多提供商订阅与 API 配置管理 |
| [dsh-provider-model-picker](https://github.com/RedSTARO/dsh-provider-model-picker) | `master` | 提供商、模型与推理等级选择 |
| [dsh-quota-recovery-notice](https://github.com/RedSTARO/dsh-quota-recovery-notice) | `master` | 配额恢复倒计时和停止等待 |
| [dsh-remote-env](https://github.com/RedSTARO/dsh-remote-env) | `master` | SSH / WSL 远程工作区，安装目录为 `plugin/` |
| [dsh-remote-web-control](https://github.com/RedSTARO/dsh-remote-web-control) | `master` | HTTPS/WSS 网关，固定端口 `3081`，安装目录为 `plugin/`，可[单独检出 0.4.1](gateway-0.4.1.xml) |
| [dsh-session-messenger](https://github.com/RedSTARO/dsh-session-messenger) | `main` | 工作区内独立会话互发消息 |
| [dsh-system-monitor](https://github.com/RedSTARO/dsh-system-monitor) | `main` | 整机性能栏 1.5.0：Windows GPU、网速和电池监控，显示设置由主机按配置档保存，多端共享 |
| [dsh-terminal-clipboard](https://github.com/RedSTARO/dsh-terminal-clipboard) | `main` | Windows 终端剪贴板快捷键 |
| [dsh-voice-input-compat](https://github.com/RedSTARO/dsh-voice-input-compat) | `main` | 复用 DSH 官方录音控件，仅由主机本地 SenseVoice 转写 |
| [gmail-mcp](https://github.com/RedSTARO/gmail-mcp) | `main` | Gmail MCP 连接配置，OAuth 凭据由使用者另行配置 |
| [FullscreenWebView](https://github.com/RedSTARO/FullscreenWebView) | `main` | RemoteDSH Android 客户端 |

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

## 复现 RemoteDSH 1.3.0

在另一个空目录选择[固定版本清单](remotedsh-1.3.0.xml)。该清单独立锁定四个 RemoteDSH 项目，不会随默认清单的扩展而变动：

```sh
repo init -u https://github.com/RedSTARO/dsh-manifest.git -b main -m remotedsh-1.3.0.xml
repo sync -j4
repo manifest -r
```

## 部署注意事项

- 同步只下载源码，不会安装插件或改变正在运行的 DSH。新部署直接使用新版网关，不需要迁移包。旧版迁移请保持两个网关目录并列。
- 在自己的主机上按[网关说明](https://github.com/RedSTARO/dsh-remote-web-control#安装)签发内网证书。构建 Android 应用前，按[客户端说明](https://github.com/RedSTARO/FullscreenWebView#连接和升级)替换内网地址和 CA 公共证书。私钥只留在主机上，不要放入源码或 APK。
