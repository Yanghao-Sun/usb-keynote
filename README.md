# USB Keynote

在 Windows 11 或 Linux 的一个浏览器窗口中放映本地单文件 HTML，同时保留一块独立的 Android 竖屏镜像区。首屏占满画布，后续页面为左侧 484 × 1080、右侧 1436 × 1080。整张 1920 × 1080 画布等比居中。投影比例不符时会留黑边，手机图像也按原比例显示。

只有三张校准页随工具提供。实际演示稿单独保管，放在仓库以外。仅打开信任的兼容稿件。

## 在 Windows 11 上开始

1. 下载 [Windows 压缩包](https://github.com/Yanghao-Sun/usb-keynote/releases/download/v1.1.0/USB-Keynote-Windows.zip)，在本地文件夹中选择“全部解压”。双击 **START.cmd**。启动器会核对文件，优先使用 Chrome，其次使用 Edge。不需要 Git、Node.js、Python 或管理员权限。如有脚本限制，直接用 Chrome 或 Edge 打开解压后的 **projector.html**，无需修改系统策略。
2. 空播放器按 **O** 选择可信的本地离线稿件。已经预装稿件的副本会直接显示封面。按 **D** 自检浏览器的 WebUSB、H.264 支持和屏幕尺寸，不连接设备。也可在命令提示符运行 `START.cmd --check` 校验文件和浏览器路径。
3. 用 **Win + P** 选择“扩展”，在笔记本屏幕按 **U** 选 USB 手机。确认授权后，用 **Win + Shift + ← / →** 将窗口移到投影屏。按 **F** 进入全屏，再按 **V** 允许展示。按 **B** 可随时遮挡。没有手机可直接按 F 开讲。
4. 如果找不到手机，检查 USB 数据线、[厂商的 Android USB 驱动](https://developer.android.com/studio/run/oem-usb)、调试授权和其他投屏程序占用。Windows 下 Chrome 的 WebUSB 需要可用的 [WinUSB 接口](https://developer.chrome.com/docs/capabilities/build-for-webusb)。自检通过仍需实测真机。不自动更换驱动，也不强行停止其他程序。

## 在 Linux 上开始

安装有桌面版 Google Chrome、Git、Python 3 和 Bash 即可。预构建文件包含所需依赖，演示时不用联网。无需运行本地网站、安装浏览器扩展或启动 ADB 服务。

```bash
git clone --depth 1 --branch v1.1.0 https://github.com/Yanghao-Sun/usb-keynote.git
cd usb-keynote
./present --check
./present
```

按 **O** 选择本地稿件。也可用 `./present /path/to/guest/index.html` 直接启动。脚本校验放映文件并使用临时 Chrome 配置目录，正常退出后清理。需要便携副本时，在仓库外生成新文件，原稿不会被改写。

```bash
python3 local.py /path/to/guest/index.html ~/offline-show.html
```

也可以直接下载本仓库的 `projector.html`，核对 `SHA256SUMS` 并用桌面 Chrome 打开。这样会沿用当前浏览器配置。建议在专用演示账号下使用。请勿把合成后的私人文件、稿件或设备信息提交到仓库。

## 上台前

1. 先让观众屏保持遮挡，关掉手机和电脑的通知预览。使用扩展桌面，把窗口移到观众屏，浏览器缩放恢复 100%。先用 → 和 Home 核对画面和四角。无手机也能完整放映。
2. 使用数据线，手机保持竖屏、亮屏并打开要展示的应用。使用可信的电脑，临时启用 Android USB 调试。先退出占用 USB 的其他镜像程序。按 **U** 选手机，核对手机提示，仅允许本次调试。不需要开启额外的模拟输入权限。
3. 窗口底部显示 USB 已连接后，按 **F** 全屏。确认手机内容可以公开，再按 **V**。即使已按 V，首页仍遮住手机。按 → 进入第二页核对镜像，按 **B** 确认遮挡，按 **V** 恢复，按 Home 回开场。
4. 保留放映窗口的键盘焦点。手机只由主人操作。全屏时不会弹出选文件或 USB 选择器。物理拔线测试后，先遮住观众屏，再退出全屏进行重连。重连需要重新按 V。

| 按键 | 作用 |
| --- | --- |
| → / 空格 / Page Down | 下一步 |
| ← / Page Up | 上一步 |
| Shift + ← 或 → | 跳到相邻页的第一步 |
| 页码 + Enter | 跳页，三秒内输入，超出页数无效 |
| Home / End | 首页 / 末页 |
| R / L | 向稿件发出本页重播 / 本地视觉效果切换键，取决于稿件支持 |
| O / U | 窗口模式选稿 / 选 USB 手机 |
| F / Esc | 全屏切换 / 退出全屏 |
| **B** | 立即清空并遮挡手机，重复按仍遮挡 |
| **V** | 已全屏且有新竖屏画面时允许展示 |
| **X** | 清空并结束 USB 会话，当前页不变 |

## 隐私与故障

- **镜像是整块手机屏幕。** 不识别当前应用，也不能过滤通知。离开演示应用前先按 B。要处理私人内容先按 X。B 仍在内存解码，X 才关闭连接。结束后关闭 USB 调试，按需要撤销本次授权。
- Android USB 调试授权本身具备广泛权限。此工具每次连接使用临时密钥，通过 WebUSB 发送并启动临时 scrcpy 服务，建立显示视频流。关闭输入控制、音频、剪贴板同步和自动唤醒，不启动相机或麦克风，不建立网络转发，不保存视频。服务使用默认清理机制，启动中断可能留下临时 jar。演示电脑本身必须可信。
- 按键指令只发往隔离的稿件框架。失焦、切出、退出全屏、横屏、USB 断开或超过约 2.2 秒无解码帧会遮挡。恢复后需要手动按 V。系统锁屏仍可能是合法视频帧，不能依赖断流检测代替手动遮挡。
- 如果手机连接失败，继续用键盘讲。静止画面被设备编码器暂停时也可能触发遮挡。先检查数据线、USB 调试授权、Chrome 的 WebUSB 和 H.264 支持，以及其他程序是否占用 ADB 接口。Ubuntu 可按 [Android 的 Linux 说明](https://developer.android.com/studio/run/device) 检查 udev 规则和 plugdev 组。脚本不会更改系统权限、网络或终止其他进程。
- 现场验收请检查实际显示器的裁边、焦点、断线、手机发声与麦克风。自动化测试用虚拟 USB 和纯色 H.264 帧，不能验证实机授权或声音路由。

## 兼容范围

输入是预先打包、可信、已内联资源的 HTML，包含 `#stage.isTitle`、`aside#partner`、`#slide[data-page][data-step]`、`#rail [data-select]`。首页为 1，目录索引从 0 起。适配器针对这种结构移除预览角色、预览音频和浏览器地址更新。全屏放映只转发手动导航键。稿件运行于独立的脚本沙箱，不能使用 USB、麦克风、摄像头、桌面捕获或播放媒体。请先校验自定义稿件，尤其是更换构建方式之后。此工具不读取 PPTX 或 .key 文件。

## 复现与测试

使用 Node.js 24、npm 和 curl 执行 `npm ci --ignore-scripts`、`npm run build` 和 `npm test`。构建会下载并校验 [scrcpy-server v3.3.3](https://github.com/Genymobile/scrcpy/releases/tag/v3.3.3) 的固定 SHA-256。运行时不再下载。第三方组件来自 [scrcpy](https://github.com/Genymobile/scrcpy) 和 [Tango / ya-webadb](https://github.com/yume-chan/ya-webadb)，许可随单文件分发。

可选浏览器测试需要 Chrome 或 Edge 和开发依赖 puppeteer-core。使用 `CHROME=/path/to/chrome node tests/smoke.cjs` 运行，或追加可信单文件稿件路径。测试安装的是进程内虚拟 USB 设备，使用合成色块，既不选择真实设备也不生成录屏。
