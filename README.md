# dsh-manifest

使用 [Git Repo](https://gerrit.googlesource.com/git-repo/) 一次同步 RemoteDSH 的 Android 客户端、内网网关和语音插件。所有仓库均可匿名读取。

## 同步最新代码

安装 Git 和 `repo` 后，在新目录执行：

```sh
mkdir remotedsh && cd remotedsh
repo init -u https://github.com/RedSTARO/dsh-manifest.git -b main
repo sync -j4
```

默认使用 [default.xml](default.xml) 跟踪各项目的开发分支。以后在同一目录运行 `repo sync -j4` 即可更新。只需要主机插件或 Android 客户端时，分别给 `repo init` 加上 `-g host` 或 `-g android`。

| 同步目录 | 分支 | 用途 |
| --- | --- | --- |
| [dsh-remote-web-control](https://github.com/RedSTARO/dsh-remote-web-control) | `master` | 内网 HTTPS/WSS 网关，默认端口 `3081`，安装目录为 `plugin/` |
| [dsh-lan-https](https://github.com/RedSTARO/dsh-lan-https) | `main` | 已安装旧版 HTTP 网关时的迁移包，复用相邻网关目录，不增加端口 |
| [dsh-voice-input-compat](https://github.com/RedSTARO/dsh-voice-input-compat) | `main` | 复用 DSH 官方录音控件，仅由主机本地 SenseVoice 转写 |
| [FullscreenWebView](https://github.com/RedSTARO/FullscreenWebView) | `main` | RemoteDSH Android 客户端 |

## 复现 RemoteDSH 1.3.0

要使用本次验证过的四个提交，在另一个空目录选择[固定版本清单](remotedsh-1.3.0.xml)：

```sh
repo init -u https://github.com/RedSTARO/dsh-manifest.git -b main -m remotedsh-1.3.0.xml
repo sync -j4
repo manifest -r
```

## 部署注意事项

- 同步只下载源码，不会安装插件或改变正在运行的 DSH。新部署直接使用新版网关，不需要迁移包。旧版迁移请保持两个网关目录并列。
- 在自己的主机上按[网关说明](https://github.com/RedSTARO/dsh-remote-web-control#安装)签发内网证书。构建 Android 应用前，按[客户端说明](https://github.com/RedSTARO/FullscreenWebView#连接和升级)替换内网地址和 CA 公共证书。私钥只留在主机上，不要放入源码或 APK。
