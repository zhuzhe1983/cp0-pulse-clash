# Application Store Publish Record

**[PULSE · 商店提交 #1578](https://github.com/CardputerZero/packages/pull/1578) 已通过维护者审核并于 `2026-12-16` 正式上架商店（UUID `6bf203c0-a21e-50d7-8136-63eb4158b5dc`，分享码 `PULS`）。** 源码现已公开至 <https://github.com/zhuzhe1983/cp0-pulse-clash> 并同步更新至商店 `source_repo` 元数据。

Portal: <https://dev.cardputer.cc/#/upload>

## Package

- Debian package path: `dist/pulse-clash_0.1.0-m5stack1_arm64.deb` (8,384,500 bytes)
- Package: `pulse-clash`
- Complete Debian version (including revision): `0.1.0-m5stack1`
- Package SHA-256: `94e64031e39b11181cb09f8f4332ea603ba90e593cb73951143530412fcf20e9`
- Binary SHA-256: `78baa0cacac70fde87e393f43a52d6676491b7b5517560673e2a0d6315db6db5`
- Architecture: `arm64`
- Maintainer: Zhu Zhe <1917345+zhuzhe1983@users.noreply.github.com>
- APPLaunch desktop path: `/usr/share/APPLaunch/applications/pulse-clash.desktop`
- Executable path: `/usr/share/APPLaunch/bin/pulse-clash`

## Source and Ownership

- Uploader and package owner on the submission are [Zhu Zhe](https://github.com/zhuzhe1983) (`zhuzhe1983`, GitHub ID 1917345). The package maintainer, commit author and manifest contact use GitHub noreply.
- Public source repository: <https://github.com/zhuzhe1983/cp0-pulse-clash> (added on `2026-12-17` via metadata-only store update, preserving the exact approved `0.1.0-m5stack1` binary). The underlying web snapshot is `f8c10880d11e17d7ca4817c3d5e405cb52a217aa` in `pulse_card_game_web`. See [import manifest](docs/web-source.json).
- The source snapshot has no declared open-source license. The store field uses `LicenseRef-Proprietary` for the game. The [third-party notices](licenses/) remain in the package.
- [Contributor release](https://github.com/zhuzhe1983/packages/releases/download/czdev-buffer/pulse-clash_0.1.0-m5stack1_arm64.deb) has asset ID `874910338`, size 8,384,500 bytes and digest `sha256:94e64031e39b11181cb09f8f4332ea603ba90e593cb73951143530412fcf20e9`. Keep this asset available until promotion and catalog verification.

## Listing

- [app-builder.json](app-builder.json) holds the English, Simplified Chinese and Japanese store copy. The game UI supports English and Simplified Chinese.
- **PULSE** · `PULS` · Games · Zhu Zhe / `zhuzhe1983`
- Build a deck of devices and battle the CPU or a friend on one handheld.
- Full submitted description, locales and permissions are in [meta.json](https://github.com/zhuzhe1983/packages/blob/b48df4d063c10557c9137d0b1346ea50a4e4b675/pool/main/pulse-clash/meta.json).
- Explicit permissions are `camera=false`, `microphone=false`, `imu=false`, `network=false`, `additional_hardware=true`, `background_service=false`, `external_display=false`. The app uses direct radio packets without IP networking. When the user starts NFC on a device missing CS2, the app can request the system SPI overlay. The main application runs unprivileged.

## Assets

[Submitted files](https://github.com/zhuzhe1983/packages/tree/b48df4d063c10557c9137d0b1346ea50a4e4b675/pool/main/pulse-clash) are under `pool/main/pulse-clash/`. The standalone 256 × 256 store icon comes from `share/images/pulse-clash.png`, also installed at `/usr/share/APPLaunch/share/images/pulse-clash.png`. Both copies have SHA-256 `aabb417ddf5199e55a222a93e5d7d5e5c8915694275fab4cf14ae37a20677674`.

| Order | Source | SHA-256 matched against PR files |
| --- | --- | --- |
| 1 | `store/screenshots/02-battle.png` | `50425945ae3c7717e2e3a4bfbf8b2af3edd9e4d1599bf74a01b65c56a9bdea57` |
| 2 | `store/screenshots/03-aim.png` | `8dea36c9ced5fc30d7718aab358e5c5553b5d50e0b10a2eeca50c04ddef0c602` |
| 3 | `store/screenshots/04-cards.png` | `b7bf4af0fd32d7a95a9be2845ce4fd2f4827296db84c5625525fc20b420de592` |
| 4 | `store/screenshots/05-deck.png` | `5fca2c6a96492b969fcf28337042e433f7dc89f9bc9f431964d00cdb80148149` |
| 5 | `store/screenshots/01-home.png` | `29dfe91bdb9be9ef9264e98605f38e937ed1e5b61b94216ff2e3550b721126de` |
| 6 | `store/screenshots/06-wireless.png` | `782117e566361c88ed69d82c14319b604305fb260c0ef119a80106c2d2e5ce81` |

All six images are 320 × 170 PNGs from the installed `0.1.0-m5stack1` LCD framebuffer. Keyboard events were injected on the device. The wireless menu was captured before radio activation. The simulated binding screenshot in the local documentation was excluded.

## Device Delivery

- Timestamped backup / rollback path: `~/.local/share/pulse-clash-backups/20261213-010136-4461/` on the device. Verified `previous.deb` and previewed [rollback](scripts/rollback.sh).
- Previous installed version and executable SHA-256: `0.1.0~rc1-m5stack1` / `94cf1b2a128f411f3d45718d3e855c5af27487d3fa52cb3283e3f787b215e788`
- Verified installed version and executable SHA-256: `0.1.0-m5stack1` / `78baa0cacac70fde87e393f43a52d6676491b7b5517560673e2a0d6315db6db5`
- APPLaunch service scope / process UID / active state: user / 1000 / active
- Physical entry launch, meaningful operation, keyboard and clean return: Passed. See [device evidence and test limits](docs/VERIFICATION.md).
- User settings and cached-data preservation check: Settings digest matched after upgrade. Reopened a saved solo match, then archived the test match and selected Chinese. No prior user save existed.

## Preflight

- [x] `.deb` exists and can be parsed.
- [x] Control fields contain Package, Version, Architecture, and Maintainer.
- [x] Architecture is appropriate for the package (`arm64` for native binaries).
- [x] APPLaunch `.desktop`, executable, and PNG icon exist inside the package.
- [x] First release, upload account, version, name and share code verified against the current package pool.
- [x] Listing copy and categories have been reviewed.
- [x] 1–6 clean 320 x 170 PNG screenshots exist.
- [x] Filename and control version agree, including Debian revision.
- [x] Explicit store icon and six images verified on the submitted branch. The CLI route did not use the web portal.
- [x] Required runtime libraries and non-root launch are verified.
- [x] When device deployment is in scope: previous files backed up, service active, checksum and real framebuffer launch verified.
- [x] No credentials, tokens, or private server details are embedded.
- [x] The user explicitly approved external submission on 2026-12-13 and will film the real device.

## Submission Result

- First release submitted at `2026-12-13T14:21:07Z`. [PR #1578](https://github.com/CardputerZero/packages/pull/1578) was created from `zhuzhe1983:publish/pulse-clash-0.1.0-m5stack1-1797171504` into `CardputerZero/packages:main`. Head `b48df4d063c10557c9137d0b1346ea50a4e4b675` is based on `18585ba2e51d3d092f682f00692e7347e4f50330`.
- Used the [official AppBuilder publishing helpers](https://github.com/CardputerZero/AppBuilder/tree/fe26c8870df71108e4c239cfa6fb0fae77bcca98/scripts/czdev) and the existing contributor fork to run full package validation. All 9 PR files match the staged bytes. No workflow or application source files were pushed.
- The submission metadata sets `published_at` and `updated_at` to `2026-12-13T14:18:23+00:00`. These values precede review. Record live catalog timestamps after deployment.
- [Full validation job](https://github.com/CardputerZero/packages/actions/runs/49120856215/job/151101598531) succeeded. The [bot report](https://github.com/CardputerZero/packages/pull/1578#issuecomment-7673984939) confirms 129 files, one ARM64 executable, the expected SHA-256 and first-release human review. There were no blocking errors. The single advisory recommends an optional public source URL.
- [Capture Submission to Staging](https://github.com/CardputerZero/packages/actions/runs/49120856053) ended before any job started with `startup_failure`. GitHub declined a normal rerun. The organization mirror was absent on inspection. The original release download matches the tested binary package byte for byte. A read-only run of the [store downloader](https://github.com/CardputerZero/packages/blob/18585ba2e51d3d092f682f00692e7347e4f50330/.github/scripts/collect_packages.py#L45-L67) tried staging and then fetched and verified the original release. No manual staging or promotion was performed.

## Review Evidence

1. **Pending physical video.** 从 APPLaunch 打开 PULSE，选择「训练模式 → 技能演练」。按 OK 选中「脉冲干扰」，再按 OK 确认目标。拍到伤害和供电变化后，长按 Esc 退回启动器。把实机视频放在 [PR 评论区](https://github.com/CardputerZero/packages/pull/1578#issuecomment-new)。
2. **Pending maintainer review.** TODO record the video comment URL, review, merge time and merge commit after approval. The first release cannot auto-merge.
3. **Pending deployment.** TODO verify the package index job, website registry sync, global and China catalog entries, UUID, approved state, version, permissions, public downloads and image checksums.
