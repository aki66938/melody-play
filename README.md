# 万曲召来 · melody-play

选一首歌，马上变成八键音游。网页打开就能玩，免费，歌曲只在你自己的设备上分析，不会上传。

![海报主题的游戏画面](assets/screenshots/poster.jpg)

**[在线玩](https://aki66938.github.io/melody-play/)** · [下载本地版](https://github.com/aki66938/melody-play/releases) · [玩法](docs/玩法.md) · [更新记录](CHANGELOG.md)

## 特点

- **自己的歌也能玩。** 导入音频，自动生成入门、标准、挑战、地狱四档谱面。
- **六种音符。** 单按、长按、双押、连打、留键、星键。
- **六种主题。** 海报、霓虹、樱、夏空、星夜、漫画，各有场景和拖尾。
- **谱面可以分享。** 导出谱面文件，朋友用自己的音频也能打同一张谱，程序会自动对齐。
- **打击音跟着歌走。** 音高和音量随歌曲变化。
- **电脑和手机都能玩。** 纯网页，没有第三方依赖。

| 夏空 | 星夜 |
|---|---|
| ![夏空主题](assets/screenshots/sky.jpg) | ![星夜主题](assets/screenshots/night.jpg) |

![手机画面](assets/screenshots/phone.jpg)

## 开始玩

1. 打开在线版就能直接玩《不见龙》和《Good Model》；或者下载本地版，解压后双击 `万曲召来.html`。需要新版 Chrome 或 Edge。
2. 想打自己的歌，点「选歌」导入一首或多首，也可以直接把文件拖进页面。
3. 左手 WASD，右手方向键，箭头指哪就按哪。手机点屏幕下方的按键。

## 自己构建

需要 Node.js 22.2 或更新版本，不用安装依赖。

```
git clone https://github.com/aki66938/melody-play.git
cd melody-play
npm test
npm run build:web
```

然后用浏览器打开 `dist/web/index.html`。其他版本和代码结构见[开发说明](docs/开发.md)。

## 关于歌曲

在线版自带《不见龙》和《Good Model》，都是作者 aki66938 自己的歌（由 Suno 演唱）。其他歌曲只在这里保存谱面、署名和来源，不含音频，每首歌按作者自己的许可使用。

## 参与

欢迎提 Issue 和 Pull Request，先看一眼[参与说明](CONTRIBUTING.md)。

## 许可

公开源码，**禁止商用**。代码用 PolyForm Noncommercial 1.0.0，画面和文档用 CC BY-NC-SA 4.0，歌曲各用自己的许可，详见 [LICENSE.md](LICENSE.md)。

玩法受《初音未来 歌姬计划》这类「音符飞向落点」的音游启发。代码、画面、打击音和谱面都是自己做的，没有使用其他游戏的素材，与 SEGA、Crypton Future Media 无关。本项目使用 AI 辅助开发。
