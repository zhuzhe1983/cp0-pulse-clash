# 构建、安装与回滚

所有命令都从掌机项目 `PulseClash` 的根目录执行。只想在掌机上游玩时，直接安装已构建的 ARM64 包即可。玩法见[操作说明](../README.md)。

## 已有安装包

使用运行 APPLaunch 的普通用户登录。先退出游戏，再在开发机执行下面的命令。将 `pi@DEVICE` 替换为实际 SSH 目标。脚本支持 SSH 密钥，也可以通过外部环境变量 `SSHPASS` 和 `sshpass` 连接。设备上安装软件包需有非交互式 `sudo` 权限。

```sh
dpkg-deb -f dist/pulse-clash_0.1.0-m5stack1_arm64.deb Package Version Architecture
shasum -a 256 dist/pulse-clash_0.1.0-m5stack1_arm64.deb
scripts/deploy.sh pi@DEVICE dist/pulse-clash_0.1.0-m5stack1_arm64.deb
```

脚本校验上传文件，在掌机 `~/.local/share/pulse-clash-backups/日期-时间-进程号/` 下保存原安装信息、已有游戏文件和用户设置。若已安装旧版本，还会根据旧包文件重建 `previous.deb`。安装后核对可执行文件、全部包内文件和用户设置，重启并检查用户服务 `APPLaunch.service`，同时检查动态库依赖。首次安装且没有旧文件时，只会记录安装前状态。

在启动器里选中 **PULSE**，按 OK。用「训练模式 → 新手教学」打一回合，再长按 Esc 返回。掌机版使用 320 × 170、RGB565 的 LCD 和 TCA8418 键盘。正常游玩无需启动额外服务。

### 撤回一次安装

先退出 PULSE。把下面的 `YYYYMMDD-HHMMSS-PID` 换成部署脚本显示的备份目录名。第一行预览，第二行实际执行。只运行与当前安装版本和校验值匹配的备份。

```sh
ssh pi@DEVICE 'bash -s -- YYYYMMDD-HHMMSS-PID' < scripts/rollback.sh
ssh pi@DEVICE 'bash -s -- YYYYMMDD-HHMMSS-PID --apply' < scripts/rollback.sh
```

升级回滚会装回旧版程序和配套资源。首次安装且原路径中没有旧文件时，回滚会卸载应用。两者都会保留当前用户数据。升级前的用户文件另存于 `previous.tar.gz`。如需恢复旧进度，请先另存现有存档。

### 文件位置

| 文件 | 路径 |
| --- | --- |
| 启动器入口 | `/usr/share/APPLaunch/applications/pulse-clash.desktop` |
| 可执行程序 | `/usr/share/APPLaunch/bin/pulse-clash` |
| 图标 | `/usr/share/APPLaunch/share/images/pulse-clash.png` |
| 游戏规则和卡图 | `/usr/share/APPLaunch/share/pulse-clash/{game,assets/art}` |
| 第三方声明和导入清单 | `/usr/share/doc/pulse-clash/` |
| 语言、两副自组牌、绑定及单人进度 | 默认 `~/.local/state/pulse-clash/state.json` |

设置了 `XDG_STATE_HOME` 时，存档在该目录下的 `pulse-clash/state.json`，以当前用户权限写入。`PULSE_SAVE_DIR` 可以单独指定存档目录。空白卡绑定保存本机加盐的标签指纹，身份卡昵称仅在运行期间使用。游戏不会向标签写入数据，也不会通过无线对局发送标签标识、昵称或存档。

## 从源码构建

需要 CMake ≥ 3.20、Ninja、C11/C++17 编译器。已附 QuickJS、RadioLib 所需子集和 Cap 驱动。LVGL 9.5.0 源码、系统字体及交叉编译工具链由本地 SDK 提供。测试脚本另需 Python 3 和 Node.js。打包使用支持 `--root-owner-group` 的 `dpkg-deb`。

| 变量 | 当前工作区默认位置或作用 |
| --- | --- |
| `LVGL_ROOT` | `../../Launcher/SDK/github_source/lvgl/lvgl_9_5/lvgl`，指向包含 `CMakeLists.txt` 的目录 |
| `CP0_SYSROOT` | `../Calendar/static_lib`，含掌机的 ARM64 系统头文件和库 |
| `PULSE_FONTS` | 字体目录，含 `DejaVuSans.ttf` 与 `NotoSansCJK-Regular.ttc`。也会查找系统字体和 `../../Launcher/projects/APPLaunch/APPLaunch/share/font` |
| `PULSE_LATIN_FONT`、`PULSE_CJK_FONT` | 单独指定英文字体和简体中文字体文件 |

独立解压源码包后，先用上述变量指定外部依赖的绝对路径。更换工具链或 LVGL 目录时，请使用新的 CMake 构建目录。

### 桌面试玩

先安装可由 `pkg-config` 找到的 `freetype2`、`libpng`、`libwebp` 和 `sdl2`。普通桌面版可用键盘对战。需要模拟 NFC 或无线输入时用 `--bridge`。

```sh
scripts/build.sh desktop
dist/pulse-clash-desktop --lang zh
# 固定局面，导出一张技能选目标的截图和状态
dist/pulse-clash-desktop --headless --lang zh --seed 42 \
  --keys x,x,ok,x,ok,ok --state --capture build/aim.png
```

### 掌机包

交叉编译需要 `aarch64-linux-gnu-gcc`、`aarch64-linux-gnu-g++` 和 `aarch64-linux-gnu-strip`。也可在安装了开发依赖的 Linux aarch64 机器上原生编译。运行时依赖见 [packaging/control](../packaging/control)。

```sh
python3 scripts/package.py
```

脚本调用 `scripts/build.sh arm64`，构建程序并生成 `dist/pulse-clash_0.1.0-m5stack1_arm64.deb`，再解包比对文件。只更新 JavaScript 或卡面时，可用 `python3 scripts/package.py --no-build` 复用已编译的同版二进制。掌机的显示和输入直接使用 framebuffer 与 evdev，桌面构建使用 SDL2。两个版本共用 LVGL、绘制代码及 QuickJS 运行的同一套规则。

## 测试

```sh
scripts/check.sh
# 增加随机丢包及空中时序模拟的对局数
PULSE_MATCHES=500 PULSE_AIR_MATCHES=100 scripts/check.sh
# 在同一份源码构建且安装后，复查掌机端和双端交互
scripts/check-device.sh pi@DEVICE
```

`scripts/check-device.sh` 需要掌机上有 Python 3。脚本先核对在机程序与本地构建的 SHA-256，然后在掌机临时目录中运行模拟总线、空白标签与存档测试。单独运行 `python3 tests/smoke.py --remote pi@DEVICE` 或 `python3 tests/native.py --remote pi@DEVICE` 可以分别检查在机交互、跨平台双端对局。

`--bridge` 只使用标准输入输出。可输入 `key ok`、`wait 1600`、`tag 04112233445566 blank`、`packet <十六进制帧>`、`shot <文件名>`、`state`、`quit`。程序输出 JSON 状态和以 `TX ` 开头的待发送帧。脚本模式不启用物理扩展板，默认不读写用户存档。自动测试需要存档时使用独立的临时目录。`--headless` 和 `--bridge` 不接管掌机屏幕。测试分层及结果见[验证记录](VERIFICATION.md)。

## 扩展板接口

[Cap CC1101](https://docs.m5stack.com/en/cap/Cap_CC1101) 包含 CC1101 和 ST25R3916。[Cap LoRa-1262](https://docs.m5stack.com/en/cap/Cap_LoRa-1262) 使用 SX1262。关机后再换板。无线对战前需接妥天线，按实际硬件选择无线模式及当地允许使用的频率。程序启动及普通键盘对战均不会打开扩展板。

| 功能 | 掌机接口 | 程序配置 |
| --- | --- | --- |
| CC1101 | `/dev/spidev0.1`，GPIO 14 / 15 | 2-FSK，2.4 kbps，−10 dBm，433.920 / 868.000 / 915.000 / 315.000 MHz |
| ST25R3916 | `/dev/spidev0.2`，CS GPIO 22，IRQ GPIO 23 | SPI mode 1、5 MHz，NFC-A Type 2，仅读取 NDEF |
| SX1262 | `/dev/spidev0.1`，GPIO 23 / 22 / 26，`/dev/i2c-1` 上的 PI4IO 0x43 | LoRa 点对点，869.525 / 915.000 MHz，SF7，BW 125 kHz，CR 4/5，0 dBm，私有同步字 0x12 |

- CC1101 与读卡器共用同一个后台线程访问 SPI。若屏幕提示 USB 模式，请把 EXT P0/P1 切到 GPIO。读卡器初始化失败时仍能使用键盘。
- 仅在请求读卡且缺少 `/dev/spidev0.2` 时，程序尝试通过 `sudo -n` 运行系统的 `dtoverlay`，载入 `/boot/firmware/overlays/spi0-spidev2-gpio22-overlay.dtbo`。需要 BSP 提供此文件和相应权限。该操作不改写启动配置，运行时覆盖层保留至重启。退出时停止读卡，沿用参考驱动对共用显示总线的处理。
- SX1262 使用不同的引脚分配，不同时启用 ST25R3916。两种调制方式不能直接互通。单进程对每个频率的滑动一小时发送量设有上限，CC1101 为 450 帧，SX1262 为 600 帧。
- 对战协议 `PLS1` 每帧 38 字节。双方交换房间号、会话随机数和牌组信息，使用相同的种子开局。操作经过顺序号、CRC16、规则标识和局面摘要校验，收到重复操作只回复确认。房间号用于配对，无加密或身份认证。

## 维护与来源

- [web-source.json](web-source.json) 记录本地 `pulse_card_game_web` 在 `f8c10880d11e17d7ca4817c3d5e405cb52a217aa` 的导入清单。`python3 scripts/import_web.py /path/to/pulse_card_game_web` 读取指定工作区，更新掌机的 `game/web`、`assets/art` 与清单。会覆盖导入副本，原网页目录保持不变。
- `game/match.js` 处理动作与牌组，`game/link.js` 负责双端同步，`game/app.js` 和 `game/view.js` 管理交互及画面。`main/` 提供显示、输入、存档、QuickJS 和硬件适配。
- 扩展板实现参考 [CC1101 SubG Chat](https://github.com/CardputerZero/Cap-CC1101-SubG-Chat/tree/0a775feab041233d55ba9cae4d7e46596e3e2cb4)、[CC1101 NFC](https://github.com/CardputerZero/Cap-CC1101-NFC/tree/e0e0902caea8d46abedc8c6f97acfa23e7de92f1) 和 [LoRa-1262](https://github.com/CardputerZero/Cap-LoRa-1262/tree/7901ac0ee391772af5bc50e024c097f355cc1aaf)。
- `vendor/quickjs` 使用 QuickJS 2026-06-04。`vendor/radiolib` 取自 [RadioLib](https://github.com/jgromes/RadioLib/tree/187ef24791c3d844939b2be13a68bd890bd04e4c)。将该提交放在 `build/refs/RadioLib`，运行 `python3 scripts/import_radio.py` 可重新生成 SX1262 子集，脚本会应用 `packaging/radiolib-widths.patch`。第三方许可和声明见 [licenses](../licenses/)。
