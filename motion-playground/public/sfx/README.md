# 音效库（编辑台播放与导出共用）

右侧「卡片音效」支持自动搭配、手动选择、试听/停止和音量调整。

字幕卡JSON字段为 `captionSound` / `captionVolume`，其他卡为 `sfx` / `sfxVolume`；`auto`自动搭配、`none`静音。时间轴从卡片start同步起播，暂停/定位后同步声音，最长3.2秒且不超过卡片结束时间；导出透明MOV使用同一套事件与音量。

音效清单与字幕自动映射位于 `src/audio/library.mjs`，普通卡映射位于 `src/audio/events.mjs`。AI生成规则位于overlay-fx-generator技能及 `public/style-packs/catalog.json`。


**自带 15 个默认音效**,在隔壁的 `public/sfx-default/`,全部是 CC0 授权(可商用、不用署名),
来源见那个文件夹的「来源与授权.txt」。这个文件夹(`public/sfx/`)是留给你放自己音效的。

## 换成自己的音效

1. 下载 mp3,下载前确认许可允许你的用途
2. 放进本文件夹,**和默认音效同名就会替换它**(比如放一个 `pop.mp3`,「弹出」就用你的)
3. 想加新的音效名:在 `src/audio/library.mjs` 的 `SFX_SOUNDS` 里加一行

本文件夹有同名文件就优先用它,没有就用默认音效。默认音效那个文件夹不用动,
更新时也不会和你放的文件冲突。

特效类型 → 默认音效的对应关系写在 `src/audio/events.mjs` 的 `KIND_SFX`。
