---
name: overlay-fx-generator
description: 特效生成——当用户提供 SRT 字幕文件(或带时间戳的口播文字稿)时,根据字幕内容和时间自动生成 Overlay Studio 可直接导入的动效卡片 JSON(overlay JSON)。触发词:特效生成、根据SRT生成动效、生成overlay JSON、给这期视频配动效卡。
---

# 特效生成:SRT → Overlay JSON

把 SRT 字幕自动编排成动效卡片时间轴,输出 **overlay JSON**,用户在 Overlay Studio(仓库里的 `motion-playground`,双击「启动 Overlay Studio.command」或 `npm run dev`)里点「📥 导入 JSON」即可预览微调。

## 开工与收工(每次会话的固定动作)

- **开工先问版本**:这个 skill 有两个版本,开工第一句先问用哪个 —— **精编版**(就是本文件:先拆节拍表、选编排模板、素材盘点,交付前三道校验;慢一些,稳)还是 **快排版**(同目录 `版本-快排版.md`:分好段直接按卡表配卡,只跑 lint;快,规则少)。用户已经指明就不问;**没回答或说随便,默认精编版**。快排版按同目录 `版本-快排版.md` 分段和交付。两种模式共用[风格包选卡范围](#风格包选卡范围)、卡片库和火柴人动作表。
- **开工先读 STATUS.md**:在这期视频的素材目录里找 `STATUS.md`(和 SRT/JSON 同目录)。有就先读,按里面的「当前阶段」和「待办」接着干,不要求用户重新交代;没有就从同目录 `STATUS.template.md`(本 skill 目录下)复制一份创建,填上已知信息。
- **卡片库变了就同步 skill**:只要 `motion-playground/src/effects/` 新增或删除了卡片,跑 `cd motion-playground && npm run sync:cards` —— 下方【卡片库】会自动多出/移走对应行,新卡的「口播说法」列留着 `⬜ 待补`,补两三句真实口播例句,附实际动作能力与简短约束(用途和参数是从源码读的,不用手写)。不确定有没有漏,跑 `npm run check:cards` 查。
- **开工先读偏好表**:同目录三层,同名条目后者覆盖前者 —— `我的偏好.default.md`(出厂中性默认)→ 已启用的风格预设(同目录 `偏好预设-*.md`;用户说「用XX预设」或在 `我的偏好.md` 顶部写 `预设:XX` 即为启用,写 `预设:无` 或没启用就跳过这层;预设文件里写了「其余沿用某份预设」的——如某份预设写着沿用另一份——先读被沿用的那份,再用本份覆盖)→ `我的偏好.md`(用户自己的,永远最优先)。本文档里凡是写成 **【偏好·分区·条目】** 的地方,取值一律去这几份表里查,**不要自己编数字**。都查不到就按 default 表的说法办(多数是"不设/可选",那就真的不设)。
- **开工先定编排模板**:读同目录 [编排模板.md](编排模板.md)。用户说「用XX模板」或 `我的偏好.md` 顶部写 `模板:XX` 即为启用;模板里写到的**密度与段落骨架**优先于偏好表和风格预设的同名条目(模板是这一期的选择,偏好表是跨期沉淀)。没启用模板、或用到的段型标着「待补」,照偏好表办。**用户开口没说用哪个模板时,读完 SRT、开始分段之前先问**:先跑 `python3 <本 skill 目录>/scripts/recommend-template.py <字幕.srt>` 拿到推荐和字幕原句依据,再按 [编排模板.md](编排模板.md)「从 SRT 推荐模板」里的话术一次问完(推荐 + 两三句原句 + 素材确认 + 其余可选模板 + 有风格预设且用户没指定时问「风格用哪一套」);没有合适的就说明是新期型,按最接近的模板排、交付后补进模板。**不许跳过这一问直接套偏好表的平均密度。**
- **收工必更新 STATUS.md**:每次交付/修改完,把当前阶段、关键文件路径、本期决定(主色/皮肤/风格)、已完成、待办、**素材盘点结论(运镜类卡的落位已并进这一步,见【素材盘点】)**写回去。下一个会话靠它接力。

## 工作流程

1. **解析 SRT**:提取每条字幕的 start/end(秒)和文本。相邻字幕如果属于同一个语义段(同一个观点/列举/数据),合并为一个时间区间。
1.5. **取逐字时间(有视频必走,先于选卡)**:`python3 <本 skill 目录>/scripts/word-times.py 视频.mp4 --srt 字幕.srt --out 词时间.json`,3 分钟视频约十几分钟,放后台跑。字幕只有整句起止,按字数估的卡点会差 0.5–1.5 秒。**只有字幕没有视频时跳过这步,交付说明第一行写「卡点未核准:没有逐字时间」**,check-cues 也会打印这句。
2. **分段脚本与节拍表(先于选卡,见【先分段,再配卡】)**:按论点拆「章 → 段 → 节拍」,一段保持一个解释目标。每段先写起止秒/标题/语义色/段界收法/贯穿对象与布局,再逐拍填写主类型、承载字幕、解释目标、画面动作和动作时刻。**完成字幕覆盖检查、数字关系检查后再选卡**;节拍是意义的推进,不等于一条字幕或一张卡。 **启用了编排模板时,段落表每段多标一列 `段型`**(见 [编排模板.md](编排模板.md)),这一段的密度和用卡按段型走,不按整期平均值。
3. **素材盘点(先于选卡,硬步骤,见【素材盘点】)**:分好段就把「哪几段该放真素材」一次性列成一张表交给用户确认。**没做这一步不许开始选卡** —— 一段有没有真录屏/截图,直接决定它该用录屏卡还是图形卡;等卡都排完了素材就没位置进来了。要素材的运镜卡(`demo-rail`/`demo-tour`/`screen-demo`/`cam-pan`/`shot-pop`/`clip-parade`)在这一步跟素材一起定,**不再单独出「运镜建议清单」**;只动人物、不要素材的运镜(`pip-shrink`/`layout-shot`/`cam-frame`/`focus-card`)按语义主动排,见【人物运镜】。**问不到用户(用户说了别问、不在电脑前)时,表照列,每行按「有,但还没拍/还没截」排** —— 用户亲口说「没有」才退回图形卡。
4. **检查语义与连续性**:按【节拍表验收】检查覆盖、关系和口播动作节点。类型已在第 2 步标完,这一步只检查,不重复分类。
4.5. **取新鲜感基线**:`python3 <本 skill 目录>/scripts/recent-kinds.py` —— 打出最近几期的「老面孔」。**只是弱线索**:适配度决定候选,两张以上同样贴、表达没明显差距时才用它破同分,**不贴的卡再新鲜也不用**(见【偏好·卡型升降权·选卡顺序】)。交付说明里要报换血率那一行,也从这个脚本出,不要手数。
5. **匹配卡片**:先按[风格包选卡范围](#风格包选卡范围)确定候选，再带着节拍主类型与解释目标,去下方【卡片库】「口播说法」列找意思相近的候选,再核对「用途/关键 params」能否完成画面动作与卡点。例句用于理解,不是关键词触发器;按【选卡核对】记录最终选择。偏好按开工时的取值层级执行;经验规则用于审美取舍,不能覆盖卡片能力和真实时间。**只能用当前卡片库中的 kind 和真实参数。** 用户已有「脚本设计」时沿用其画面意图与指定卡,在同一张节拍表补足类型、来源和时间,不另起一套映射。
6. **编排落位与密度**(见【编排规则】)。**要用信息板的段,先按关系类型从 [版式预设.md](版式预设.md) 里挑一个预设,再往里填内容**(一段用不用板、段头配不配,见【偏好·结构·一段一板】【偏好·结构·段头】) —— 不要面对 27 种行型自由组合,同一期里同关系类型必须用同一个预设。
7. **交付文件**:输出可直接导入的纯 JSON 文件,另附分段脚本(含节拍表与选卡记录)、素材清单和校验说明。节拍表是编排依据,不写进 overlay JSON 的未知字段。
8. **三道校验(交付前必跑,缺一不可)**

   **先装依赖**:`motion-playground/node_modules` 不存在时,先跑 `cd motion-playground && npm i` 再跑 ①;不要因为报「找不到 tsx」就跳过 ①。装不上(没网、没权限)就在交付说明里写明「① 没跑,原因 xxx」,不能写成已通过。

   | # | 命令 | 管什么 |
   |---|---|---|
   | ① | `cd motion-playground && npm run -s lint:overlay -- <生成的.json> [--duration 秒]` | 时间越界 / 占位文案 / 底板叠层 —— **工程正确性** |
   | ② | `python3 <本 skill 目录>/scripts/check-cues.py <字幕.srt> <生成的.json> --words 词时间.json` | 卡的落点和词的真实开口差多少(超过 0.15 秒算错);没视频时不带 `--words`,只和整句开口比,结果标「未核准」 —— **时间正确性** |
   | ③ | `python3 <本 skill 目录>/scripts/check-semantics.py <生成的.json> [分段脚本.md]` | 说明书里写了、但编排时没执行的规则 —— **语义正确性** |

   ①②的 **error 必须修完再交付**;③的「必须修」同样。三者的 warn / 人判不强求修,但要列进交付说明。

   **为什么要第三道:** 前两道都通过、JSON 零 error,画面照样可能是错的 —— 段头把卡上的话又说一遍、
   集合类卡没定义单位、并列要点没编号、全片一处真素材都没有。这些规则说明书里全写着,
   但**写了不等于执行了**。第三道就是查这个。它的八条规则和各自出处写在脚本开头。

9. **lint 自检细则**:`cd motion-playground && npm run -s lint:overlay -- <生成的.json> [--duration 视频秒数]`。**error 必须修完再交付**(占位文案残留/时间越界都是硬伤);warn 不强求修,但要把 warn 列表附在交付说明里给用户过目。规则阈值在 `motion-playground/lint-rules.default.json`(公共)+ `lint-rules.local.json`(用户个人,含三档尺寸等)。

## 素材盘点(选卡之前的硬步骤)

真素材(录屏 / 截图 / 往期成片 / logo / 头像)是"说服力"和"不像 PPT"的主要来源。
**卡片库里每张带素材位的卡,空着时都会画一个带说明的占位框**(`shot-pop`「传截图 / 录屏」、
`demo-rail`「录屏 / 截图」、`proof-shot`「证据图/视频」、`clip-parade`「上传视频」)——
占位是设计好的状态,不是坏画面。

### 怎么做

分段脚本出来之后,**先翻一遍现有素材**(`motion-playground/public/demo/` 和 `public/logos/`,
列出文件名),再把这一期所有"值得放真素材"的位置列成一张表,**一次性**贴给用户:

| 段 | 时间 | 这段在讲什么 | 建议放什么素材 | 配哪张卡 |
|---|---|---|---|---|

**一张表一次问完,不要一句一句问九遍。** 用户按行回一个字,分三档:

| 回答 | 怎么排 |
|---|---|
| **有** | 按真素材排,素材路径直接填进卡;运镜(推近/漂移/逐站讲解)一起设计进去 |
| **有,但还没拍 / 还没截** | **卡照排、时间照定、文案照写,只有图位留空** —— 画面上是占位框,用户补完拖进去即可 |
| **没有** | 才退回图形卡(`info-board` / 图形行 / 示意动画) |

### 硬规则

- **没问过就别自作主张塞空图位**(这是 2026-08-15 那条规则的本意);**问过并且用户说"有/要留位"的,就必须留占位,不许因为文件还没到就换成图形卡。**
- 用户说"有"的位置,**图形示意卡让位真素材** —— 同一时间窗不要既放录屏又放同语义的示意动画。
- **问不到用户时默认「有,但还没拍」**:用户说了别问、或人不在,表照样列进分段脚本,每一行都按这一档排(图位留占位、写清该放什么),不要替用户答「没有」。用户亲口说「没有」的,才退回图形卡。
- 表里每一行都要给出**具体到能去拍/去截**的描述(「B站后台涨粉曲线」这种程度),不能写「相关截图」。
- 盘点结果写进分段脚本;交付时的「素材清单」只列**还没到位的那几格**,不再重复已经填好的。

## 人物运镜(只动人物、不要素材,按语义主动排)

`pip-shrink`(人缩成侧边窗)、`layout-shot`(一分二 / 二变三 / 大板 + 圆头像)、`cam-frame`(人收成圆框)、`focus-card`(人收框 + 逐条要点)动的只是人物画面,空出来的地方放内容(`pip-shrink`/`focus-card`/`cam-frame` 在留白侧叠内容卡;`layout-shot` 用自己的框字段,或给内容卡加 `inSlot`),没素材的留占位,**不依赖素材盘点**。是否主动排看【偏好·落位·运镜类卡】;出厂默认是主动排。

| 口播在讲 | 用 |
|---|---|
| 「接下来讲三点」「有这么几件事」 | `focus-card`,或 `cam-frame` + 要点卡 |
| 两样东西对比、A 引出 B | `layout-shot` 一分二 |
| 「看这张图」「这个界面」「我做的这个作品」 | `layout-shot` 大板 + 圆头像,框里放素材或留占位 |
| 一整段讲流程 / 讲解 | `pip-shrink` + 内容卡 |

- **用多少**:大约每 2-3 段一处,同段不连用(`lint: cam-repeat`),排少了报 `lint: person-cam-sparse`(按带 `rel` 的段头卡数段,`lint-rules.local.json` 里 `personCamEvery: 0` 关掉);`focus-card` 每条要点超 8 字报 `focus-item-long`;开头钩子和结尾不排,人留满屏。
- **人缩小多久**:连续不超过约 15 秒就回满屏(`lint: cover-run`),全片合计也别超过上限(`lint: cover-ratio`)。
- **没素材的框**:留占位,写清该放什么,列进素材清单。

## 每段的段头卡必须写 `rel`(硬规则)

分段时定下的关系类型,要**写回段头卡**,不能只留在分段脚本里:

```json
{ "id": "card-23", "kind": "section-head", "seg": "s5", "rel": "set_partition", "params": {...} }
```

九个合法值:`set_partition` `nested_subset` `sequence` `causal_chain` `parallel`
`contrast_pair` `total_to_unit` `accumulation` `evidence_for_claim`。

语义闸门第 8 条据此检查**骨架**:集合段有没有带分母的行、对照段有没有两边、
举证段有没有图位或引述。对不上直接红灯。查的是观众「看不懂」的那一类,
不查「好不好看」—— 用哪种行型、什么颜色、怎么动,闸门一概不管。

确实有理由不按预设来,在同一张卡上写 `"relWhy": "理由"`,写了就放行,
理由会原样打给人看。**`relWhy` 是你的破例说明,`lintOff` 是用户的决定,不许混用、
更不许自己写 `lintOff` 绕过检查。**

## lintOff 是用户的主动决定(硬规则)

卡片上的 `"lintOff": true` 或 `"lintOff": ["规则名"]` 是用户在 Studio 里亲手点「忽略」写下的标记,表示"我知道这条规则,我就是要这样"。**重新编排、单卡重写、加密时一律原样保留这个字段,严禁把这张卡"修复"成规则认可的样子。**

## 输出格式(必须严格遵守)

```json
{
  "version": 1,
  "theme": "dark",
  "emph": "plate",
  "breath": true,
  "cards": [
    {
      "id": "card-1",
      "kind": "kinetic-words",
      "start": 0.5,
      "end": 4.2,
      "params": { "chunks": "你是不是|也这样?", "accent": "pink", "position": "center" }
    }
  ]
}
```

- `theme`:`"dark"`(暗调视频)或 `"light"`(亮调视频)。用户没说就问一句;不方便问默认 `"dark"`。
- `emph`(顶层,可选):醒目——`"plate"` 垫底板(深色实底 + 大字)/ `"bare"` 精修·无底板(同一套精修版动效,去掉深色底,靠投影托字,画面花、想通透时用)/ `"outline"` 不垫底板(描边 + 硬投影)/ 不写=关。`plate` 和 `bare` 下,**精修版的卡**(编辑台效果库「浏览范围 → ✦ 精修版」那一批,名单在 `motion-playground/src/effects/refinedIds.ts`,72 张)走专门重做的排版和动法,参数表里带「精修版」字样的参数只在这两档生效;别的卡只套通用底板。**用户没说就默认写 `"plate"`**。单张精修卡可在自己的 `params` 里写 `"emph"` 盖过整期:`"auto"` 跟随整期(缺省)/ `"plate"` / `"bare"` / `"off"` 原版 / `"outline"`;只在用户点名某张卡要不同样式时写。
- `breath`(顶层,可选):呼吸感——`true` 时卡片落定后微动(手持镜头、漂浮、落地余震),不再是静图;信息板还会逐行指示、讲完清场。**用户没说就默认写 `true`**;用户嫌晃再关。单张卡可在自己的 `params` 里写 `"breath": false` 单独关掉(整期开着、只这张不晃,比如这张要读密字或贴着录屏);`"breath": true` 则整期关着也让这张呼吸;不写 = 跟随整期(缺省)。只在用户点名某张卡要不同时写。编辑台里对应参数面板「样式」组的「呼吸感(此卡)」开关。
- `id`:`card-1`、`card-2`… 递增,不得重复。
- `kind`:必须是卡片库中的 id。
- `start`/`end`:秒(可带小数),**必须来自 SRT 的真实时间**,end > start。
- `seg`(卡片顶层字段,可选):**段落分组**——同 seg 的卡进左列自动顺排容器(x=120,y=96 起竖排,间距 28px,左边线天然共线,卡高变化自动让位)。首成员(通常是 section-head)是整段的拖拽把手:它的 offsetX/offsetY 移动整段;其余成员的 offset 是组内微调。**每段的 段头+板+块级标题 必须同 seg**;跨小段共享大段头时全部并进同一 seg(块会随时间在段头下自然接替)。独立大卡(map-territory/quad-map/type-shift 等一段一张的)不用 seg。
- `params`:只写需要覆盖的字段,其余自动用该卡调试好的默认值(**不要臆造字段**)。
- 通用参数(所有卡都支持):`theme`(覆盖全局)、`offsetX`/`offsetY`(位置微调 px)、`accent`(强调色,只能用这几个:`blue`/`green`/`alert`/`orange`/`violet`/`pink`/`teal`)、`scale`(单卡大小倍数)、`speed`(单卡动画速度倍数,默认 1)。
- **禁止**:凭空写入运行时尚未实现的卡片类型或参数、自定义 UI/样式字段(如 x/y/w/fontSize/color 十六进制)、无时间的卡、把整期内容塞进一张卡、在 JSON 文件内混入解释文字。获准开发扩展或新卡时,先实现验证,再使用真实参数;在实验运行时可用不等于已装进用户平台。

## 常驻层(见【偏好·常驻层】)

全程在场的常驻层能让画面不空。**配哪几张、配不配,见【偏好·常驻层】**;要配的话各一张,start=0、end=视频结尾:

1. `chapter-bar` 章节导航条:把稿子分成若干章(章数、章名长度见【偏好·常驻层】),`chapters` 填「章名 起始秒」(| 分隔)。章节切换点选在讲述的自然转折句上。
2. `caption-track` 双语字幕层:`lines` 一行一条 `起始|结束|中文|英文`。中文从 SRT 原句轻度整理(去语气词、口误);**每条都给英文翻译**(短而地道,小字展示);每条至少标一处 `*关键词*`(这句真正的重点词,标了会被强调色点亮)。文本里不许出现竖线(用 / 代替)。
   - **第五列 `待更新`**:用户在编辑台字幕稿里改了中文,编辑台会把字幕卡同一句的中文跟着换掉,但英文没法自动翻,就在行尾记 `|待更新`。**看到它就按新中文重翻这句英文,然后把 `|待更新` 删掉**;英文其实还对(用户只是改了错字)也要删掉标记。这一列字幕卡不读、进不了成片,但留着就说明活没干完。

   - **动效字幕卡(`caption-*`,23 种)只给少数金句**:双语字幕层是全程底线,每期只挑几句真正的重点句换成动效字幕,一句一张,start/end 对齐那句 SRT,`title` 填原句。两者画在底部同一位置,**换成动效字幕的那句必须从 `caption-track` 的 `lines` 里删掉**,否则会叠成两行(编辑台只对导入 SRT 生成的字幕层自动让位,手写的 `lines` 不让)。选哪种看这句话的语气,见【卡片库·动效字幕】。

3. `ambient-wash` 氛围色洗:每章一张,颜色和 strength 见【偏好·颜色】;**整期跟一个主色、还是按章轮换语义色,见【偏好·颜色·底幕跟色】** —— 两种都是成立的做法,不要自己选一种当默认。

这三类常驻卡都不计入"密度/多样性"指标,也不受"相邻不同 kind"约束;其余内容卡照常编排。

## 先分段,再配卡(段落场景制,优先级最高)

整体感来自"按段组织版面":**逐句进场的是元素,按段组织的是版面**。严禁直接从 SRT 逐句挑卡——必须先做出【工作流程】第 2 步的分段脚本,再按段编排。下方版式建议服从【节拍表验收】与【选卡核对】:先保证解释目标和动作卡点,再选择一板累积或连续场景,不为常驻而让画面停滞。

1. **分段脚本格式**:段落表每段一行:`段ID | 起止秒 | 中文标题 | 英文小标签(可选) | 语义色 | 贯穿对象与布局 | 段界收法`。标题取值见【偏好·文字量】;每段下面附节拍表:`拍ID | 起止秒 | 主类型 | 承载字幕(ID+原文) | 解释目标 | 画面动作(对象:前态→后态) | 动作时刻(绝对秒+依据) | 延续上一拍`。
2. **段头常驻**:每段配一张 `section-head`(**配不配、长什么样、分不分档见【偏好·结构·段头】**;`num` 填 01/02 变章头大编号),从段落第一句撑到最后一句,中途不许撤,讲过填 `dimAt`。段落内容本身已含完整段头结构的可省(如 `info-board` 的 head 行、`glow-badges` 的眉题、`stat-proof` 的 kicker 已经是段头时,不必再叠 section-head)。
   - **段头不许复述段内卡(硬规则)**:段头回答「现在在讲哪一块」,段内卡回答「具体是什么」,两者不能是同一句话的两种说法。段内主卡自带眉题/结论巨字时,**段头必须往上走一层**(或者干脆不配段头),`sub` 论点行宁可留空也不要复述。**同一句话在画面上只许出现一次** ——字幕已经在念原话了,段头再抄一遍、卡上再抄一遍就是三重复读。
   - **并列的第 N 点必须同构**:一段里的并列要点用同一张卡型、同一套 `num` 编号(01/02/03),章节名也要把数量写进去(「五步流程」「三个能力」,不是「怎么用」「能干什么」)——观众要能随时知道「这是几点里的第几点」。
3. **一段一板(整体感的一种做法;用不用、多强,见【偏好·结构·一段一板】)**:同段的卡可填 `seg` 字段共线顺排(**用不用见【偏好·结构·seg】**);段内元素**尽量装进一块 `info-board`**(强度见【偏好·结构·一段一板】)。**板内选行也图形优先**(用户明确要求:口播介绍性内容多,纯文字行会枯燥):一出现数字/比例/趋势/对比,行型选 count/bar/ring/dots/spark/mult/vs 这类"动画在演语义"的图形行;机制用 formula、证据用 img、多方用 icons;纯文字行(tag/head/note/quote)只承担定性、结论和出处,**图形行占比见【偏好·结构】**。**独立卡 vs 行的取舍**:"一拍的论据"进板用行(strike/check/compare/term/count/ring/dots/spark…都是独立卡的板内版),"一段的主角"才用独立卡(terminal-3d/map-territory/quad-map/竖柱 bar-race/巨字);能用行就不要另开一张卡(场景容器:tag/head/stat/formula/img/quote/kv/bar/stamp 行混排,`times` 踩台词逐行点亮)——同一块板 = 同一底板、同一宽度、同一条左边线、同一套字号,"像一张设计过的卡"就是这么来的。行型骨架、行数上限、`density` 气质和「至少几行会动」按 [版式预设.md](版式预设.md) 取(**用哪一份预设包、数值要不要覆盖,见【偏好·结构·版式预设】**;骨架是手艺不许改,数值是口味随便改),**别现场自由组合**。**严禁一段叠四五张各自为政的小卡**(每张卡底板/字号/宽度都不同,offset 对得再齐也是乱的)。板之外一段最多再配一张"标志性主卡"(terminal-3d/map-territory/quad-map/巨字闪词这类,一段一张)。段内只进不出:行踩台词点亮,停到段尾;讲过的行自动压暗。
3.5. **长段优先一根线陪跑(逻辑感的来源)**:长过【偏好·结构·长段陪跑阈值】的流程段/并列段,**优先用一张陪跑卡贯到底**
   (`timeline-h` 时间线(横/竖)、`pin-board` 要点钉板、`step-timeline` 竖章节卡、`info-board` 累积板),
   靠 `times` 逐点亮推进;**不要拆成三四张卡接力**。接力一次,观众就要重新建立一次坐标;
   一根线从头贯到尾,任何时刻都知道「走到第几步了」。陪跑卡之上可以再叠 1-2 张轮换主卡,
   形成「常驻提纲 + 轮换内容」两层结构。
4. **段界统一清场**:段落结束时同段所有卡一起退场(共用 end);或整段交给全屏 b-roll 卡(`cam-pan`/`screen-demo`/`focus-takeover`)换景。**换景频率见【偏好·结构】**,给观众喘息。
   - **板内行级缩放**:`info-board` 行类型后可加 `@倍数` 单独缩放该行(0.5~2.5),如 `kv@1.4|300万|粉丝总量`(重点行放大)、`note@0.8|SOURCE·官网`(次要行缩小)。放大几行见【偏好·结构·板内行级缩放】,全放大等于没放大。
5. **一段一色**:段内所有卡 `accent` 一致 = 该段主色(色义约定见【偏好·颜色】);`ambient-wash` 跟段(或章)换色。
6. **来源行是证据的标配**:证据卡必须填出处字段(`proof-shot` 的 caption、`doc-scroll` 的 title、`quote-cite` 的 source、`info-board` 的 tag 行),格式仿 mono 来源行:`SOURCE·OpenAI官方·2026.6` / `NEWS·7/14·一个人手搓` / `CASE·博主自述`。没有出处的截图不算证据。
7. **双列对照排版**(GLOBAL vs CHINA 式):段意本身是左右对照(国外vs国内/旧vs新/A派vs B派)时,拆成两个同时间窗的 seg 分组——左组正常(默认落左列),右组的段头填【偏好·落位·双列对照的右列 offsetX】整组挪到人物右侧,两列各自顺排、同段同色,中缝可放一颗结论药丸(punch-pill center)。
8. **留白段**:密段之间安排"只有段头、什么都不堆"的空段(时长见【偏好·结构】)。不是每段都要厚,呼吸感来自疏密交替。

## 节拍表验收

涉及流程、对照、集合或同一对象多阶段变化时,先读 [连续场景编排.md](连续场景编排.md)。在分段脚本中记录 `scene_id`、关系、对象身份、每拍保留/改变的对象及实际动作时刻;这些是编排依据,不是新增的 overlay JSON 字段。总述后接举例时,先决定总述只立方向还是提前演示,不要无说明地重置同一出戏。

- **主类型固定十种**:数字 / 证据 / 对比 / 金句 / 步骤 / 引用 / 钩子 / 术语 / 列举 / 过渡。每拍恰好一个主类型,按这拍最需要解释的任务选;例如“原来30分钟,现在3分钟”主类型为对比,数值仍完整记录。类型不限制同拍使用数值、图像或引用。
- **覆盖不漏不重**:以原 SRT 序号为依据,每条字幕恰好归属一拍;同一意思可以合并多条字幕。若一条字幕确有两个独立意义,标为 `12a/12b` 并记录不重叠的原文范围,共同覆盖原字幕,不得丢字或重复计算。SRT 未提供词级时间时,标记“句内时刻待核听”,不伪造精确卡点。过渡也要归拍,可以明确写“留白/保持”。
- **数字完整,关系不拆**:记录每个有信息意义的数字、单位、口径及比较对象;同一对比、比例、区间或变化里的数字优先同拍呈现,允许拍内分时揭示。序号、产品版本名、口头“一下”不自动生成数据卡;没有数值依据不画精确比例。
- **解释目标要可检验**:写“看懂只重做一块,其他不变”,而非“突出重点”。画面动作写对象如何拆分、移动、替换、连接、对照或接受检查;仅写“出现标题/放大文字”不足以解释机制。确实适合金句或引用时可用文字,说明它承担的作用,避免字幕、段头和卡面重复同一句。
- **同段延续**:优先沿用同一对象、编号、布局和视觉样式推进,每拍说明保留什么、改变什么。切换卡片要说明与上一拍的视觉联系;“同一张卡一直挂着”不等于连续讲解。复杂操作可拆拍,不用为了同段同卡漏掉动作。
- **动作跟口播**:将拆分、分发、否定、检查、合并等关键动作标到对应开口时刻;同拍可有多个动作点。到下一项语义变化时,应有相应视觉响应或明确的保持理由。漂浮、呼吸、重复循环不计作新的信息动作,不靠加速全卡或提前展示结论掩盖错位。

## 选卡核对

选卡前先读 [卡库优先与扩展.md](卡库优先与扩展.md)。先按语义和真实动作能力找现成卡,优先适配或扩展好设计,确无合适基础再新建。历史常用卡不能限定候选或在语义筛选前升权;只有语义与实现均适配、无明显表达差距时才按卡片喜好决胜。配色排版的风格继承不等于固定kind;此排序优先于一段一板等选卡捷径和旧经验中的初选升权/换血配额,用户点单与已确认片段仍保留。

每拍选卡后补 `候选与能力依据 | 决策(复用/适配/扩展/新建/留白) | kind | 匹配或未选理由 | 参数与动作时刻对应 | 能力缺口/素材需求`。直接适配可简写;扩展或新建须记录最接近的现成候选及具体缺口,不许只写“库里没有”。同一张卡可以承载多拍,同一拍也可以组合必要的卡;不要按字幕条数或节拍数凑卡数。

1. **先关系后外观**:候选必须能说明解释目标。“几个东西依次出现”可列举,不自动等于“把任务分给不同人”;“选中一块”不自动等于“替换这一块且其他不变”。
2. **核对实际能力**:查本版本卡表和必要的组件源码,确认状态、数量、素材位及时间控制。没有的 kind/参数/动作写入能力缺口,改用可实现的组合、真实录屏或明确标注的近似表达,不能把想象中的动作当作已实现。
3. **先卡内推进,再换卡**:相同对象能持续解释时保持布局;因能力不足换卡,沿用对象名称/编号/颜色与位置建立联系。复用同 kind 可以有意形成一套,不为种类指标强行换风格。
4. **逐个算卡点**:优先用组件支持的非均匀时间参数;说明参数是相对卡片 start 的秒、毫秒还是绝对秒。只有固定间隔的卡,必须核算各动作的实际发生时间;无法对齐就换承载方式或注明近似,不能仅用总时长除条目数。
5. **回放验收**:分别核对动作开始、关键状态成立和停留结束;对应关键词需要的是开始还是完成,由解释目标决定,不能统一按开口启动。再带声音按正常速度连续播放整段,检查晚到、抢跑、长时间停滞、读不完和换景断裂。只能抽帧时明确标“连续节奏待验”;生成有声预览文件也不等于已经核听或验收。

## 选了一套风格时(手账风和其他成套风格通用)

这期定了风格(手账 `scrap-`、综艺风 `variety-`、节目组 `zy-`、专业 `pro-`、财经 `fin-` 等;综艺风和节目组是两套,用户说哪套用哪套),下面这些规则生效。带 `lint` 的违反时 `lint:overlay` 会报。

- **配字幕时版式会变**:横版 `scrap-recipe`、`scrap-map`、`scrap-table` 的下方长条在字幕的位置上,和字幕同屏时自动退回靠边的版式,这是设计行为,不用改参数。
- **指向类和运镜窗**:`scrap-circle` 的目标被运镜窗盖住一半以上时,圈收掉,只留说明字条;要圈就把目标放在窗外,或换时间段。
- **常驻层**:`scrap-corner`、`scrap-tabs` 和内容卡压在同一角时自动换角;两个角都压着 lint 才报 same-spot。

1. 按[风格包选卡范围](#风格包选卡范围)确定候选卡。
2. **人优先留在满屏。** 观众是来看人说话的,默认选叠加版(竖版列 still、half)。
   - 整屏卡(竖版列 full)和窗口类运镜,**单段连续不超过约 15 秒**(`lint: cover-run`):再长观众就忘了是谁在说话。
   - **全片合计不超过 25%**(`lint: cover-ratio`):3 分钟一期约 45 秒,够放下三段各 15 秒的重点资料。这是按一期样本定的起点,不是定论,用户可在 `lint-rules.local.json` 改 `maxCoverRun`、`maxCoverRatio`。
   - **同段不连用多张运镜**(`lint: cam-repeat`),要变版式用一张卡的 `steps`。
3. **同屏不相撞。** 同时显示的卡不能落同一块(`lint: same-spot`):人名胶带在左下,同时出的数字就放右边。常驻书签默认贴侧边,和靠右的高卡会相交;内容卡多放右侧的片子,书签用 `layout: top`。
4. **第三方人名不指人。** 说的人不在画面里(「卡帕西说」「李录认为」)时不画指向出镜者的箭头。`scrap-name` 默认没有箭头,只有名字就是出镜本人才开 `arrow`。
5. **同卡不复制。** 同一张卡同一版式第 3 次起要换版式或换同功能的卡(`lint: same-layout-repeat`)。连着讲几个同级的东西可以成套,但也要在 2 张之后变样。
6. **没素材不选要图的卡。** 放素材的卡(功能是 shot、gallery、video)没图时只有字条或「待放素材」(`lint: empty-media`)。素材盘点说没有,就换纯字的卡;确定之后会补,写进素材清单。全片本来就没有素材时,校验 ③ 加 `--no-media`。
7. **段头没有 section-head。** 这类风格没有 `section-head`、`info-board`:段头用该套的章节卡(手账是 `scrap-chapterstrip`,人不离开;`scrap-chapter`、`scrap-tear` 整屏,算进第 2 条),`rel` 照写在这张卡的 params 里,段内不叠段头卡;「一段一板」改成这段的主内容卡陪跑,优先用能逐条出的列表卡。
8. **口播没说的不写进卡。** 卡上每个说法都要能在这段原话里找到,包括补的基准数和推断的结论。
9. **落点对准词,不是卡开始对准词。** 砸下、写完、亮出那一刻叫落点,卡要提前进场,提前多少每张卡不一样,不要自己估。有逐字时间时,start 和 times 不手填,写草稿让工具算:
   - 每张卡写大致的 `start`、`end`,再写要对准的词:`cue`(整卡落点对准的词)、`itemCues`(逐条对准的词,`|` 分开,留空的格不定)、`atCues`(卡早就在画面上,念到才发生动作:`[{"param":"at","word":"图表"}]`,start 不动,`land` 选第几个落点)。词照字幕原文写。
   - `cd motion-playground && npx tsx --tsconfig tsconfig.app.json scripts/cues.ts snap 草稿.json 词时间.json --out overlay.json`,算出的 start 和 times 写进结果,这几个字段留着给 check-cues 查。
   - 没写词的内容卡 check-cues 会列出来,算未核准。支持逐条的卡看卡表「关键 params」里有没有 `times`;新卡用 `effects/cardTimes.ts`,并给 `ScrapStage` 传 `itemLands`(第几条落定的时刻),其他三套在根节点写 `data-land`、`data-land-items`。
10. **变化要念到才发生。** 输入变输出用 `scrap-before` 的 `at`(念到才翻);两边取舍没有数字时用 `scrap-versus` 的 `lean` 指定看重哪边。两样东西只是类比、不是旧换新,`scrap-before` 用 `mode: analogy`,不划线。
11. **留人物专场。** 没有卡、人单独出镜的段落是节奏的一部分,不是漏配。情绪、个人表达、讲故事、「我觉得」「说实话」这类句子优先不放卡;字卡能凑上不等于该放。常驻层和字幕不算卡。
   - 全片内容卡以约 60% 为目标用足,不是越少越好(`lint: card-ratio` 查超过 60%,`card-sparse` 查不到 45%):同一期 27 张密度合适,18 张偏少。专场靠挑句子留出来,不靠少配卡。每 45 秒至少一段 6 秒以上的纯人物(`lint: bare-gap`)。数字可在 `lint-rules.local.json` 改 `maxCardRatio`、`minCardRatio`、`bareEvery`、`minBareRun`。
   - 这条和第 2 条的满屏上限是两回事:第 2 条管人被盖住,这条管画面上有没有卡。
11.5. **任何时刻不压脸。** 进场放大、甩动、退场横穿都算。有开发服务时,交付前跑 `STUDIO_BASE=<地址> node scripts/verify-face.mjs --doc overlay.json`(量实际像素);压了就换边,或用 `boxDX` 这类位置参数挪开。只有两种卡豁免:铺满且带小头像的卡,和目标由用户指定的指向卡(def 的 `faceExempt`);指向卡的目标别选在脸上。
12. **最后一条要停够。** 卡结束前至少留 1.5 秒给最后一条(`lint: last-dwell`)。
13. **关系和走势的版式。** 讲因果用 `scrap-flow` 的 `layout: cause`,连接词写 `links`,只写口播说了的词。没有数字的走势用 `scrap-line` 的 `trend`,不要编数;一条路分成两条用 `fork`。要对照好几列用 `scrap-table` 的 `heads`。

### 风格包选卡范围

<!-- STYLE-PACKS:AUTO -->卡片库里 10 个风格包(节目组 `zy-*`、手账拼贴风 `scrap-*`、综艺风 `variety-*`、财经风 `fin-*`、专业风 `pro-*`、赛博朋克风 `cyber-*`、粗野海报风 `zine-*`、动态文字风 `kinetic-*`、液态玻璃风 `glass-*`、手绘故事风 `doodle-*`)是整期换装用的。用户没点名某个风格时,这 319 张一张都不选<!-- /STYLE-PACKS:AUTO -->。风格归属按【卡片库】的分组判定。前缀只供检索，同前缀的通用卡仍归原组。用户在编排要求中点名风格才启用对应包，选定后按指定的整期或段落从该包挑卡。包内确实无法表达这一拍时，才用通用 HUD 卡，在分段脚本的对应位置注明「退回 HUD」和缺少的能力。不同风格包不混用。常驻层、段头、证据、爆点等编排示例和个人偏好，都在已定范围内匹配同功能的卡。用户点名单张卡时按【指定卡片】执行，其他段沿用本期已定范围。无论是否点名，先看这句话要表达的关系和动作，再核对卡表的用途和参数。口播例句按意思匹配，候选同样贴合时再参考个人偏好。

## 编排规则

- **信息覆盖优先**:每个解释目标都应有画面承载或明确的留白理由。优先在已有场景里增加有意义的动作,再考虑增加卡片;不因拿不准就堆卡。
- **密度**:每分钟张数见【偏好·密度与节奏·密度区间】,跟着语义走——讲到新名词、新数字、新动作、新情绪、新例子就出新东西。目标是**每隔【偏好·密度与节奏·新动作间隔】有一个新动作**(新卡进场,或卡内下一条弹出;两者都算)。留白只给真正的叙述过渡,上限见【偏好·密度与节奏·留白上限】。
- **多样性(硬指标)**:
  - 相邻不同 kind 是默认偏好;同段连续解释或同级论点成套呈现时可以复用同 kind,在节拍表注明理由。明确的用户点单优先;不为多样性打断语义。
  - 每 60 秒内要用到的不同分组数、全片 kind 种类数下限、同种卡重复上限,**都见【偏好·多样性】**(偏好表写「不设」就真的不设,别自己补一个)。
- **同屏可以叠 3-4 张,但要"逐条累积"而不是同时炸出**:
  - 每个章节可给一张**常驻章节卡**(如 `step-timeline`/`punch-pill` 放角落,整章不消失,期间其他卡来来去去);
  - 常驻卡之外再叠几张轮换内容卡(上限见【偏好·多样性·同屏叠卡】),落位错开(left/right/bottom/top),进场时间彼此错开的最小间隔见【偏好·多样性·同屏进场错开】;
  - 同一落位同一时刻只许一张可见;**段落结束时同段全体清场(共用 end),再重新开始累积**(见【先分段,再配卡】)。
  - 标注"独占全屏"的卡(screen-demo/cam-pan/letter-glitch)仍然不与其他卡同屏。`pip-shrink`、`focus-card` 留白那一侧可以叠内容卡(落位放在留白侧,别压到人物窗);`cam-frame` 同理。专业风的运镜卡(`pro-pip`、`pro-cornercam`、`pro-splitcam`)不一样:时段内要叠内容卡,见 编排模板.md 第四节。
  - 例外只有 `layout-shot`:设了 `inSlot:"a"`/`"b"` 的内容卡可以和它同屏,会被放进它的框里;时间段要落在版式卡里面,同一个框同一时刻只放一张。没设 `inSlot` 的卡照样不许同屏(会盖在版式上、不进框)。
  - 几张 `layout-shot` 要连着变版式:前一张 `chainNext:true`,后一张的 `start` 紧贴前一张的 `end`(缝 ≤0.15 秒),否则会先回满屏再变。
- **落位避人(硬约束)**:人物在画面中间,卡不许盖脸。**有没有固定主轴、哪类内容落哪儿,见【偏好·落位】** —— 偏好表没规定的,按卡片自身建议的 position 落位,别自己发明一套。
- **时长**:各档时长见【偏好·密度与节奏】。内容卡一律跟着讲述时长走,不要套固定值。
- **节奏**:开头要不要钩子、放在前几秒,见【偏好·密度与节奏·开头钩子】;总结/反转/金句/有意义的数字要有对应视觉响应,可以是已有卡内的变化,不必每次新开一张。
- **让在场的卡活着(卡内翻页)**:节奏感来自"卡内容在换页",不是狂加新卡。长过【偏好·密度与节奏·证据卡翻页阈值】的证据卡优先用多图翻页(`proof-shot`/`phone-shot` 的 img1-img3)或滚动(`doc-scroll`);跨段落的数字故事用 `fact-stack` 常驻累积;对比讲完要不要盖章收尾,见【偏好·卡型升降权·收尾盖章】。
- **爆点必炸**:笑点/情绪高点/最重的金句,用哪张/哪几张见【偏好·卡型升降权·爆点用卡】(库里 `burst-halo` 光环锚人物、`punch-zoom` 镜头推近可同窗 —— 先推近、光环随后炸开)。每期用几处见【偏好·密度与节奏·爆点卡】,炸多就廉价。
- **论点养一块板,别撒一把卡**:一个论点只配一块 `info-board` 陪跑整段(时长见【偏好·密度与节奏·论点板陪跑】),信息按讲述节奏一行行"长"上去(标题→标签→数据条→引语→红章收尾),讲过的行压暗不撤场——厚度感来自累积,不来自卡数。讲人/公司先钉名牌、数字用什么演、结论怎么收,见【偏好·卡型升降权】—— 别把某一张卡当成某个语义的唯一答案(例:`dot-crowd` 只装得下全集 + 3 层,超过 3 层必须换成集合板)。

## 图形优先(重要:防 PPT 化)

动效是**视觉伴奏**,不是把字幕再打一遍。按这个优先级选卡:

1. **证据优先(最高)**:观点要用真素材背书,不要用文字复述——里程碑/成绩用 `stat-proof`(滚动计数);有真实截图可证的用 `proof-shot`(空着 img1,交付时列进素材清单让用户补图);取舍用 `win-lose`;立场用 `rule-card`;量级对比用 `bar-race`。
2. **数字可视化**:单个关键数字选 `metric-focus`/`odometer`/`ring-metric`;多项排名/对比选 `rank-bars`/`compare-split`;遇到占比拆解、前后涨幅、增减算账、目标达成、多维对比、事件折线、趋势分布或表格排序，优先从下方「数据图表」组挑专卡（如 `donut-split`/`growth-bars`/`waterfall-bridge`/`bullet-target`/`waffle-fill`/`radar-profile`/`line-story`/`table-sort` 等）;同一对比或比例里的数字保留在同场景,按口播分时揭示。序号和版本号不自动配数据卡。
3. **图标/图形结构**:并列列举 → `chip-cluster`(认真选表意 emoji)/`magic-bento`;流程 → `flow-chart`/`stepper-flow`;工具/生态 → `ecosystem-hub`;二选一 → `versus-card`;文件/代码 → `project-window`/`terminal-3d`。
4. **实物图/截图/录屏**:引用他人 → `quote-cite`(带头像);提往期视频/文章/作品 → `cover-stack`(封面图);演示界面 → `screen-demo`/`cam-pan`;聊天记录、群消息、评论这类长文字,应该让用户贴**截图**(cover-stack/quote-cite 的图位),绝不要打成文字卡。
5. **纯文字卡是最后的选择**:只给钩子/反转/金句时刻(`kinetic-words`/`strike-flip`/`char-assemble`/`punch-pill`/`blur-text`),占比上限见【偏好·文字量】。

文字量红线:
- **禁止把 SRT 原句整句搬上卡**(硬约束),必须提炼成词块。**字数上限见【偏好·文字量】** —— 偏好表没给数字,就守住「明显短于口播原句」这条底线。
- 需要长内容时选"图"的形态(截图/封面/引用卡),不选"段落"。
- 图标字段:`chip-cluster` 和 `glow-badges` 的 icon **优先填内置矢量图标名**(透明圆环+强调色线稿)——可用名字(49 个,以 `src/effects/hud/vecIcons.tsx` 为准):`aperture` `arrow-down` `arrow-right` `arrow-turn` `arrow-up` `bolt` `books` `brain` `bulb` `chain` `chart` `chat` `check` `clock` `code` `copy` `cut` `doc` `download` `drag` `film` `folder` `gear` `globe` `key` `layers` `map` `mic` `mountain` `palette` `pen` `people` `phone` `question` `rocket` `save` `search` `sparkle` `spin` `target` `terminal` `timer` `train` `trend-down` `trend-up` `upload` `wand` `warn` `x`;没有贴切的矢量名才退回 emoji(会原样显示)。`ecosystem-hub` 仍用 emoji,按语义挑,别全填 ✦。
- **品牌 logo 一律用素材库,不许用文字/emoji 代替**:提到具体公司/App/模型(DeepSeek、微信、Claude、B站…)时,图位直接填 `/logos/<名>.svg`(项目 `public/logos/` 已有 36 个:anthropic claude claudecode googlegemini deepseek meta mistralai huggingface ollama perplexity qwen google apple nvidia tesla alibabadotcom wechat qq alipay bilibili xiaohongshu tiktok douban baidu meituan github vercel figma notion obsidian discord telegram x youtube chromewebstore openai)。`info-board` 的 icons 行、ent 行头像图、`icon-pop` 的 img1 都吃这个路径。库里没有的(如 OpenAI/微软,被商标方从图标集下架)列进素材清单让用户补,补完落库复用——素材库是逐期滚雪球的,新 slug 加进 `scripts/build-logos.mjs` 重跑即可。
- **卡内节奏必须卡点(重要)**:凡是"逐条/逐词/逐步出现"的卡(kinetic-words、number-beats、checklist、pain-points、stepper-flow、karaoke-line、word-spin、card-swap、step-timeline 等),它的节奏参数(`holdMs`/`stepMs`/`wordMs`/`swapMs`/`spinMs`)**必须用 SRT 实际时长推算,不许用默认值**:
  - 先列真实动作时刻,再查看组件的进场延迟、时间参数和 speed 的影响,换算每个动作在视频中的实际发生时间。
  - 支持逐项时刻时按实际间隔填写;只有固定间隔时,仅在口播近似等间隔的情况下估算,并逐项核对。不要默认“总时长÷条目数再减10%”就能卡点。
  - 条目间隔明显不均匀时,优先换成支持不均匀卡点的卡;必要时分成连续小卡并保持布局,不要把所有动作一起加速。
  - 卡内时刻的单位按该参数的实际定义换算。例如 `strikeAtMs` = (转折句开口秒 − 卡片 start) × 1000;提前渲染的结果文字、组件固定延迟也要计入核对。
- **颜色分工**:同一期里同一语义永远同色,这是硬要求。**但「哪个色代表哪种语义」是设计约定,见【偏好·颜色·色义约定】** —— 偏好表没规定就整期用同一个 accent,千万别每张卡一个色。

## 通用参数(所有卡都支持)

- `dimAt`(秒,时间轴绝对时间):**讲过变浅+缩小**。到点后整卡压暗并缩小(幅度见【偏好·让位与压暗】,偏好表没给就用组件默认值),同 seg 顺排的卡缩放时(zoom 参与布局,下方内容自动上移补位,不会被挤出屏幕),但不退场;整个话题结束才用 `end` 退场。`dimMode` 可选让位方式:`both`(默认,变浅+缩小)/`fade`(只变浅)/`shrink`(只缩小),一般不用填。编排时给每张证据/论点卡都填:值 = 下一个话题开始的秒数。这是"组合感"的关键——旧信息在场但让位,观众随时能回看已讲过的论据。

## 卡片库(328 种,只能用这些 kind)

<!-- CARDS:AUTO-BEGIN 由 `npm run sync:cards` 从 registry.ts 生成。
     新增卡片后跑一次,表里会自动多一行;「触发条件」列写着「⬜ 待补」的需要人工补一句。
     已有行的文案会原样保留,放心精修。 -->

### 动效字幕
| kind | 用途 | 触发条件 | 关键 params |
|---|---|---|---|
| `caption-bounce` | still 不让 | 短促弹入，强调行动、数字和结论 | 「这一步只要3分钟」;「现在就去把它打开」；每字带回弹逐个蹦出,关键词变色;整句一次砸下来改 caption-slam | `title`(SRT 原文)、`keyword`(强调词)、`subtitle`(可选翻译)、`captionSize`(字号，默认44)、`captionY`(底边位置，默认78%)、`captionSound` / `captionVolume` |
| `caption-reveal` | still 不让 | 柔和上浮，适合日常讲述与解释 | 「这个功能其实就是帮你自动整理文件」;「我先解释一下它的原理」；逐字轻上浮去模糊,最平稳;要逐字敲出悬念改 caption-typewriter | `title`(SRT 原文)、`keyword`(强调词)、`subtitle`(可选翻译)、`captionSize`(字号，默认44)、`captionY`(底边位置，默认78%)、`captionSound` / `captionVolume` |
| `caption-editorial` | still 不让 | 轻微错位与色带标记，适合金句引用 | 「慢一点,其实也是一种选择」;「工具不重要,想清楚才重要」；宋体错位入场,关键词放大垫色带;只要荧光涂重点改 caption-highlight | `title`(SRT 原文)、`keyword`(强调词)、`subtitle`(可选翻译)、`captionSize`(字号，默认44)、`captionY`(底边位置，默认78%)、`captionSound` / `captionVolume` |
| `caption-typewriter` | still 不让 | 文字逐字敲入，适合提问、步骤和悬念 | 「你有没有想过,问题到底出在哪」;「第一步,先写下你的需求」；带光标逐字敲出,字没敲到不显示;整句先在、高亮跟读改 caption-karaoke | `title`(SRT 原文)、`keyword`(强调词)、`subtitle`(可选翻译)、`captionSize`(字号，默认44)、`captionY`(底边位置，默认78%)、`captionSound` / `captionVolume` |
| `caption-karaoke` | still 不让 | 整句可读，高亮按句时长逐字推进 | 「我们一句一句跟着读下来」;「这段提示词我念一遍你听」；整句先在,高亮逐字扫过可对口型;要字逐个出现改 caption-typewriter | `karaokeSegments`(逐词分段（拼起来需等于字幕原文）)、`karaokeTimes`(逐词开始时间（距本卡开始）)、`title`(SRT 原文)、`keyword`(强调词)、`subtitle`(可选翻译)、`captionSize`(字号，默认44)、`captionY`(底边位置，默认78%)、`captionSound` / `captionVolume` |
| `caption-wipe` | still 不让 | 横向遮罩揭开句子，适合答案与揭晓 | 「答案其实就在这里」;「最后总结一下就是这句话」；遮罩从左往右揭开整句,一秒内走完;从中线上下打开改 caption-shutter | `title`(SRT 原文)、`keyword`(强调词)、`subtitle`(可选翻译)、`captionSize`(字号，默认44)、`captionY`(底边位置，默认78%)、`captionSound` / `captionVolume` |
| `caption-wave` | still 不让 | 字形依次轻起伏后落稳，适合轻松情绪 | 「做完这个,下班都轻松了」;「是不是还挺好玩的」；字依次上下轻晃再落稳,语气轻快;要更有劲的回弹改 caption-bounce | `title`(SRT 原文)、`keyword`(强调词)、`subtitle`(可选翻译)、`captionSize`(字号，默认44)、`captionY`(底边位置，默认78%)、`captionSound` / `captionVolume` |
| `caption-flip` | still 不让 | 字形沿横轴逐个翻入，适合反转与转折 | 「但事实刚好相反」;「换个角度看,结果完全不同」；每字绕横轴依次翻起立住,适合转折句;要沿弧线转着落位改 caption-orbit | `title`(SRT 原文)、`keyword`(强调词)、`subtitle`(可选翻译)、`captionSize`(字号，默认44)、`captionY`(底边位置，默认78%)、`captionSound` / `captionVolume` |
| `caption-zoom` | still 不让 | 字形从小到大推进后停稳，突出成长和递进 | 「从10个用户涨到了1万」;「一步一步离目标越来越近」；每字由小放大依次停稳,有递进感;整句由大往下砸改 caption-slam | `title`(SRT 原文)、`keyword`(强调词)、`subtitle`(可选翻译)、`captionSize`(字号，默认44)、`captionY`(底边位置，默认78%)、`captionSound` / `captionVolume` |
| `caption-slam` | still 不让 | 整句由大砸落，适合短促的强结论 | 「这就是最关键的一点」;「千万别这么做」；整句同时由大砸落带轻抖,适合短句强结论;要逐字蹦出改 caption-bounce | `title`(SRT 原文)、`keyword`(强调词)、`subtitle`(可选翻译)、`captionSize`(字号，默认44)、`captionY`(底边位置，默认78%)、`captionSound` / `captionVolume` |
| `caption-slide` | still 不让 | 字形带倾斜从侧面依次滑入 | 「接下来进入第二步」;「我们换到下一个工具」；字带倾斜从左侧依次滑入,可改从右;要从上方落下改 caption-drop | `title`(SRT 原文)、`keyword`(强调词)、`subtitle`(可选翻译)、`captionSize`(字号，默认44)、`captionY`(底边位置，默认78%)、`captionSound` / `captionVolume` |
| `caption-drop` | still 不让 | 字形从上方落下并轻微回弹 | 「新功能终于上线了」;「第三个工具来了」；字从上方逐个落下并轻回弹;要从侧面滑进改 caption-slide | `title`(SRT 原文)、`keyword`(强调词)、`subtitle`(可选翻译)、`captionSize`(字号，默认44)、`captionY`(底边位置，默认78%)、`captionSound` / `captionVolume` |
| `caption-tracking` | still 不让 | 字符从分散位置向中心收拢 | 「把这几条线索连起来看」;「说到底就是一件事」；整句同时从散开向中心收拢;要每字上下两半拼合改 caption-split | `title`(SRT 原文)、`keyword`(强调词)、`subtitle`(可选翻译)、`captionSize`(字号，默认44)、`captionY`(底边位置，默认78%)、`captionSound` / `captionVolume` |
| `caption-focus` | still 不让 | 整句从虚焦变清晰，字形位置保持稳定 | 「现在终于看清了真正的问题」;「本质上它只是一个搜索框」；整句同时从虚焦变清,字不移位;要逐字上浮的柔和版改 caption-reveal | `title`(SRT 原文)、`keyword`(强调词)、`subtitle`(可选翻译)、`captionSize`(字号，默认44)、`captionY`(底边位置，默认78%)、`captionSound` / `captionVolume` |
| `caption-glitch` | still 不让 | 短暂水平错位与红青重影，随后恢复清晰 | 「这里程序直接报错了」;「AI 在这一步出现了幻觉」；字左右抖动带红青重影后恢复;要柔和亮起留光晕改 caption-neon | `title`(SRT 原文)、`keyword`(强调词)、`subtitle`(可选翻译)、`captionSize`(字号，默认44)、`captionY`(底边位置，默认78%)、`captionSound` / `captionVolume` |
| `caption-neon` | still 不让 | 文字柔和亮起并保留彩色光晕 | 「灵感就是在那一刻冒出来的」;「未来的工作方式会是这样」；整句同时亮起并保留彩色光晕;要错位故障感改 caption-glitch | `title`(SRT 原文)、`keyword`(强调词)、`subtitle`(可选翻译)、`captionSize`(字号，默认44)、`captionY`(底边位置，默认78%)、`captionSound` / `captionVolume` |
| `caption-outline` | still 不让 | 先显示空心轮廓，再从下向上填满字形 | 「这个想法一步步做成了产品」;「框架搭好了,再往里填内容」；先出空心描边字,再从下往上填满;要遮罩横向揭开改 caption-wipe | `title`(SRT 原文)、`keyword`(强调词)、`subtitle`(可选翻译)、`captionSize`(字号，默认44)、`captionY`(底边位置，默认78%)、`captionSound` / `captionVolume` |
| `caption-highlight` | still 不让 | 文字先显示，荧光色带逐字涂过 | 「这条原则一定要记住」;「笔记里我把这句标出来了」；字先在,荧光色带逐字涂过;只要底下一条线改 caption-underline | `title`(SRT 原文)、`keyword`(强调词)、`subtitle`(可选翻译)、`captionSize`(字号，默认44)、`captionY`(底边位置，默认78%)、`captionSound` / `captionVolume` |
| `caption-underline` | still 不让 | 文字先显示，下划线依次绘出 | 「这条结论我反复确认过」;「依据就是这份官方文档」；字先在,下划线逐字划出;要整块涂色改 caption-highlight | `title`(SRT 原文)、`keyword`(强调词)、`subtitle`(可选翻译)、`captionSize`(字号，默认44)、`captionY`(底边位置，默认78%)、`captionSound` / `captionVolume` |
| `caption-split` | still 不让 | 每个字的上下两半从错位位置拼合 | 「两种思路终于合在了一起」;「人负责判断,AI 负责执行」；每字上下两半同时错位拼合;要从两侧向中心收拢改 caption-tracking | `title`(SRT 原文)、`keyword`(强调词)、`subtitle`(可选翻译)、`captionSize`(字号，默认44)、`captionY`(底边位置，默认78%)、`captionSound` / `captionVolume` |
| `caption-shutter` | still 不让 | 从字形中心向上下打开遮罩 | 「答案现在正式揭晓」;「今天要公布的就是这个」；整句同时从中线向上下打开,可改左右开;要从左往右揭开改 caption-wipe | `title`(SRT 原文)、`keyword`(强调词)、`subtitle`(可选翻译)、`captionSize`(字号，默认44)、`captionY`(底边位置，默认78%)、`captionSound` / `captionVolume` |
| `caption-orbit` | still 不让 | 字形沿小弧线旋转归位 | 「换条路也能走到目标」;「我们往另一个方向试试」；字依次沿小弧线转着归位;只翻一下立起改 caption-flip | `title`(SRT 原文)、`keyword`(强调词)、`subtitle`(可选翻译)、`captionSize`(字号，默认44)、`captionY`(底边位置，默认78%)、`captionSound` / `captionVolume` |
| `caption-elastic` | still 不让 | 字形横向拉伸与纵向压缩后恢复 | 「这套流程弹性很大,随时能改」;「整个人都轻松了」；字依次横拉竖压再弹回,有活力;只要上下轻晃改 caption-wave | `title`(SRT 原文)、`keyword`(强调词)、`subtitle`(可选翻译)、`captionSize`(字号，默认44)、`captionY`(底边位置，默认78%)、`captionSound` / `captionVolume` |

### 综艺风 · Variety
| kind | 用途 | 触发条件 | 关键 params |
|---|---|---|---|
| `variety-impact` | half 人下沉 | 爆炸放射与斜切横幅，让反转观点弹性砸入 | 「重点来了,这个功能真的太强了」;「结果完全反过来,谁都没想到」；一句大字砸屏加副句,无条目;观众反应表情改 variety-reaction | `variant`(组件变体)、`title`、`subtitle`、`label`、`entrance` / `exit`、`surface` / `decoration` |
| `variety-reaction` | half 人下沉 | 惊叹圆脸与疑惑方脸配反应字幕 | 「等等,居然是这样?」;「我当时整个人都懵了,这到底啥意思」；表情脸加一句反应字幕,惊叹/疑惑二选一;观点砸屏改 variety-impact | `variant`(组件变体)、`title`、`subtitle`、`label`、`entrance` / `exit`、`surface` / `decoration` |
| `variety-bubble` | half 人下沉 | 带尖角对话框与圆润内心气泡 | 「说实话,这合理吗」;「我心里想的是:又要加班了」；对白或内心气泡一句话,可配旁注;要一问一答改 variety-qa | `variant`(组件变体)、`title`、`subtitle`、`label`、`number`、`entrance` / `exit`、`surface` / `decoration` |
| `variety-reveal` | half 人下沉 | 双侧打开或向上揭纸，延迟展示答案 | 「答案到底是什么?先别急」;「揭晓一下,最后赢的是它」；遮挡先停再拉开揭出一句答案;只是砸重点改 variety-impact | `variant`(组件变体)、`title`、`subtitle`、`label`、`number`、`entrance` / `exit`、`surface` / `decoration` |
| `variety-versus` | half 人下沉 | 双方滑入，居中 VS 碰撞，两种对阵构图 | 「ChatGPT 和 Claude,到底谁更强」;「自己写还是交给 AI,咱们比一比」；只放两方名字加 VS,无数据;要百分比改 variety-vote | `variant`(组件变体)、`title`、`subtitle`、`label`、`entrance` / `exit`、`surface` / `decoration` |
| `variety-score` | half 人下沉 | 星级评分牌与翻页式数字牌 | 「这个工具我给 9.8 分」;「满分 10 分,它能拿几分?」；单个分数亮牌,星按 scoreMax 折算;排名改 variety-ranking | `scoreMax`(评分满分)、`starMode`(星星含义)、`variant`(组件变体)、`title`、`subtitle`、`number`、`label`、`entrance` / `exit`、`surface` / `decoration` |
| `variety-vote` | half 人下沉 | 双方比例横条与双柱投票，支持实际百分比 | 「评论区投票,68% 的人选了 A」;「大家更想要哪个,结果很一边倒」；只取 2 项,progress 定 A 占比;无数据改 variety-versus | `variant`(组件变体)、`title`、`subtitle`、`items`、`progress`、`label`、`entrance` / `exit`、`surface` / `decoration` |
| `variety-countdown` | half 人下沉 | 圆环节拍与电子大屏，归零后显示口号 | 「三、二、一,开始」;「给你五秒钟,准备好了吗」；按 number 秒逐拍倒数,归零出口号;清单改 variety-mission | `countdownBeatSec`(每一拍时长（可压缩节奏）)、`variant`(组件变体)、`title`、`subtitle`、`number`、`label`、`entrance` / `exit`、`surface` / `decoration` |
| `variety-mission` | half 人下沉 | 逐项勾选挑战清单或撕线任务票 | 「今天的挑战有三步,一个个来」;「第一步搞定,第二步也搞定了」；2-4 项挑战按 progress 逐项打勾;要排名次改 variety-ranking | `variant`(组件变体)、`title`、`subtitle`、`items`、`progress`、`label`、`entrance` / `exit`、`surface` / `decoration` |
| `variety-award` | half 人下沉 | 绶带奖章与奖杯形徽章，突出人物成就 | 「本期最佳工具,颁给它」;「这一轮的 MVP 就是你」；奖章里放一个名次或数字加一句颁奖词;多项排名改 variety-ranking | `variant`(组件变体)、`title`、`subtitle`、`number`、`label`、`entrance` / `exit`、`surface` / `decoration` |
| `variety-nameplate` | half 人下沉 | 头像身份牌与入场通行证，支持上传人物素材 | 「今天请到的嘉宾是这位老师」;「先介绍一下我们的分享者」；单人头像加名字身份,可传 img1;要放现场画面改 variety-photo | `variant`(组件变体)、`title`、`subtitle`、`number`、`label`、`img1`、`entrance` / `exit`、`surface` / `decoration` |
| `variety-qa` | half 人下沉 | 问答顺序弹出，支持对话与双卡并排 | 「很多人问:新手怎么开始?」;「问题是要不要付费,我的回答是先试免费版」；一组 Q 加 A 先后弹出,只一问一答;单句吐槽改 variety-bubble | `variant`(组件变体)、`title`、`subtitle`、`label`、`entrance` / `exit`、`surface` / `decoration` |
| `variety-ranking` | half 人下沉 | 名次条从第 1 名起依次落位、逐级变矮(不是 2-1-3 领奖台摆位) | 「人气排行第一名是它」;「前三名分别是这几个」；2-4 项按顺序编号落位,首位带星;只评一个分改 variety-score | `variant`(组件变体)、`title`、`subtitle`、`items`、`label`、`entrance` / `exit`、`surface` / `decoration` |
| `variety-photo` | half 人下沉 | 照片加反应贴纸或双画面对比，支持图片和视频素材 | 「来看这个名场面」;「改之前和改之后,差别一眼就出来」；1 张图配吐槽或 2 张图对照;介绍人物改 variety-nameplate | `variant`(组件变体)、`title`、`subtitle`、`label`、`img1`、`img2`、`entrance` / `exit`、`surface` / `decoration` |
| `variety-celebrate` | half 人下沉 | 上方撒彩带或底部喷射，搭配收尾祝贺文案 | 「挑战成功,撒花」;「今天就到这里,恭喜你学会了」；彩带撒落或喷射加一句收尾祝贺,无条目;颁给某人改 variety-award | `variant`(组件变体)、`title`、`subtitle`、`label`、`entrance` / `exit`、`surface` / `decoration` |

### 赛博朋克风 · Cyberpunk
| kind | 用途 | 触发条件 | 关键 params |
|---|---|---|---|
| `cyber-neon` | half 人下沉 | 双色切片字与空心霓虹线字，建立片头视觉 | 「未来已经来了」;「这一期聊一个会改变一切的东西」；一句霓虹大字做片头或宣言,无条目;要逐行打字改 cyber-terminal | `variant`(组件变体)、`title`、`subtitle`、`label`、`entrance` / `exit`、`surface` / `decoration` |
| `cyber-terminal` | half 人下沉 | 逐行命令输入或字母解码，支持中文文案 | 「输入指令,系统开始执行」;「我们一步步把它解码出来」；2-4 行逐字打出或乱码解码,每行出 OK;要节点连箭头改 cyber-flow | `variant`(组件变体)、`title`、`subtitle`、`items`、`label`、`number`、`entrance` / `exit`、`surface` / `decoration` |
| `cyber-alert` | half 人下沉 | 切角警示面板与居中广播，附移动警戒条 | 「注意,这里有个大坑」;「风险提示:这样做账号可能被封」；警示图标加一句警告,无条目;权限通过或拦截改 cyber-access | `variant`(组件变体)、`title`、`subtitle`、`label`、`number`、`entrance` / `exit`、`surface` / `decoration` |
| `cyber-identity` | half 人下沉 | 矩形身份档案与圆形扫描镜，支持人物素材 | 「先看看这个人是谁」;「他的身份是:前 Google 工程师」；头像 img1 加 2-4 行档案字段;锁定一个目标改 cyber-target | `variant`(组件变体)、`title`、`subtitle`、`items`、`label`、`number`、`img1`、`entrance` / `exit`、`surface` / `decoration` |
| `cyber-target` | half 人下沉 | 四角锁定框与刻度瞄准镜，动画收拢定位 | 「我们的目标只有一个」;「把注意力锁定在这一点上」；准星收拢锁定一句目标,无条目;要人物档案改 cyber-identity | `variant`(组件变体)、`title`、`subtitle`、`label`、`number`、`entrance` / `exit`、`surface` / `decoration` |
| `cyber-radar` | half 人下沉 | 旋转扇形扫描与方形探测面板，搭配信号清单 | 「我扫了一圈,发现三个机会」;「这几个方向值得盯一下」；雷达扫描配 2-4 行信号清单,不表关系;要节点连线改 cyber-network | `variant`(组件变体)、`title`、`subtitle`、`items`、`label`、`number`、`entrance` / `exit`、`surface` / `decoration` |
| `cyber-energy` | half 人下沉 | 斜切电量分段与半圆仪表，支持百分比 | 「进度已经完成 82%」;「我的精力基本充满了」；单个百分比进度条或仪表;多项对比数据改 cyber-data | `variant`(组件变体)、`title`、`subtitle`、`progress`、`label`、`number`、`entrance` / `exit`、`surface` / `decoration` |
| `cyber-data` | half 人下沉 | 横向数据条与霓虹柱图；条目写 名称:数值,带不带 % 都行,按最大值缩放 | 「三个模型的准确率分别是 86、64、48」;「看数据,A 项占了 70%」；2-4 项 名称:数值 横条或柱图;单个进度改 cyber-energy | `variant`(组件变体)、`title`、`subtitle`、`items`、`label`、`number`、`entrance` / `exit`、`surface` / `decoration` |
| `cyber-network` | half 人下沉 | 中心辐射与闭环节点，表达关系与互联 | 「内容、产品、用户全都连在一起」;「这几个环节形成一个闭环」；2-4 个节点辐射中心或首尾成环,不分先后;有先后顺序改 cyber-flow | `variant`(组件变体)、`title`、`subtitle`、`items`、`label`、`number`、`entrance` / `exit`、`surface` / `decoration` |
| `cyber-flow` | half 人下沉 | 横向链路与纵向步骤栈，展示执行路径 | 「输入、处理、验证、输出,一条龙」;「先做这步,再做下一步」；2-4 步编号加箭头,横排或竖排;要逐项打勾完成改 cyber-mission | `variant`(组件变体)、`title`、`subtitle`、`items`、`label`、`number`、`entrance` / `exit`、`surface` / `decoration` |
| `cyber-hologram` | half 人下沉 | 倾斜悬浮仪表与层叠信息面板 | 「把关键信息汇总一下」;「观察、分析、判断、行动,就这四点」；悬浮面板列 2-4 条并列要点,无顺序无状态;有先后改 cyber-flow | `variant`(组件变体)、`title`、`subtitle`、`items`、`label`、`number`、`entrance` / `exit`、`surface` / `decoration` |
| `cyber-access` | half 人下沉 | 锁环开启授权与拦截访问，两种状态动作 | 「权限拿到了,可以进入下一步」;「这个功能国内直接被拦掉了」；锁环打开或拦截二选一加一句说明;只是风险警告改 cyber-alert | `variant`(组件变体)、`title`、`subtitle`、`label`、`number`、`entrance` / `exit`、`surface` / `decoration` |
| `cyber-map` | half 人下沉 | 抽象街区路线与十字坐标扫描，不依赖外部地图 | 「我带你走一遍这条路线」;「先定位到我们现在的位置」；抽象路线或坐标,标不了真实地点;要步骤改 cyber-flow | `variant`(组件变体)、`title`、`subtitle`、`label`、`number`、`entrance` / `exit`、`surface` / `decoration` |
| `cyber-spectrum` | half 人下沉 | 实时感条形频谱与镜像信号波形，确定性时间驱动 | 「声音也能被看见」;「我们保持同一个频率」；装饰性频谱跳动,不跟真实音频,无条目;要数值柱图改 cyber-data | `variant`(组件变体)、`title`、`subtitle`、`label`、`number`、`entrance` / `exit`、`surface` / `decoration` |
| `cyber-mission` | half 人下沉 | 编号任务列表与双列目标板，按进度逐项确认 | 「这次任务有四个目标」;「前三个已经完成,只剩最后一个」；2-4 项目标按 progress 逐项打勾;只看顺序改 cyber-flow | `variant`(组件变体)、`title`、`subtitle`、`items`、`progress`、`label`、`number`、`entrance` / `exit`、`surface` / `decoration` |

### 粗野海报风 · Brutalist / Zine
| kind | 用途 | 触发条件 | 关键 params |
|---|---|---|---|
| `zine-headline` | half 人下沉 | 高对比巨型标题或倾斜色块标题 | 「我直说了，你大部分的忙都是无效忙碌」;「这期只讲一个观点：别再囤教程了」；单句观点巨字加重点词变色(倾斜版不变色)，带转折用zine-tear，下定论用zine-stamp | `variant`(组件变体)、`title`、`keyword`、`subtitle`、`label`、`number`、`texture`、`entrance` / `exit`、`surface` / `decoration` |
| `zine-poster` | half 人下沉 | 编号宣言与粗线分区组成海报，支持反白排版 | 「我对AI写作的立场就三条」;「第一不外包思考，第二不照抄，第三自己署名」；标题下最多4条编号宣言；只有一句观点用zine-headline，逐项打勾用zine-sem-checklist | `variant`(组件变体)、`title`、`keyword`、`subtitle`、`label`、`number`、`items`、`texture`、`entrance` / `exit`、`surface` / `decoration` |
| `zine-tear` | half 人下沉 | 撕裂色带与错位文字强调转折或冲突 | 「大家都说要日更，但我偏偏反着来」;「以前我信这套，后来发现全是错的」；撕裂色带加一句转折大字(色带需开装饰)；没有转折的单纯强调用zine-headline | `variant`(组件变体)、`title`、`keyword`、`subtitle`、`label`、`number`、`texture`、`entrance` / `exit`、`surface` / `decoration` |
| `zine-stamp` | half 人下沉 | 倾斜粗边印章，适合否定或强结论 | 「结论很简单：不值得买」;「这种用法，我直接判死刑」；倾斜双框印章盖一句短判决，不支持重点词；要列多条风险用zine-sem-warning | `variant`(组件变体)、`title`、`subtitle`、`label`、`number`、`texture`、`entrance` / `exit`、`surface` / `decoration` |
| `zine-xerox` | half 人下沉 | 复印噪点、套印偏移或半调网点海报 | 「说实话，这宣传图修得也太假了」;「不精致没关系，真实的东西更打动人」；复印套印或半调网点的粗糙单句吐槽卡；要干净有力的观点用zine-headline | `variant`(组件变体)、`title`、`keyword`、`subtitle`、`label`、`number`、`texture`、`entrance` / `exit`、`surface` / `decoration` |
| `zine-sem-compare` | half 人下沉 | 把两个方案左右并置，依次入场，展示差异与取舍。 | 「同一个需求，用ChatGPT和用Claude差别很大」;「手动整理和自动化放一起，你就看懂了」；左右A/B加VS，只取前2项；要分列优点缺点用zine-sem-proscons | `variant`(组件变体)、`title`、`subtitle`、`label`、`items`、`entrance` / `exit`、`surface` / `decoration` |
| `zine-sem-steps` | half 人下沉 | 编号节点沿横向路线依次出现，说明操作先后。 | 「整个流程就三步：先装插件，再配密钥，最后跑一遍」;「首先打开设置，然后找到这个开关」；横向2-4个编号节点加箭头，按时逐个变勾；无先后的核对项用zine-sem-checklist | `variant`(组件变体)、`title`、`subtitle`、`label`、`items`、`entrance` / `exit`、`surface` / `decoration` |
| `zine-sem-metric` | half 人下沉 | 数值递增并展示独立可编辑的完成比例，突出量化结果。 | 「用了这个方法，我一个月涨了3000粉」;「效率直接提升了60%」；单个数字从0滚到目标值，下方一条完成比例进度条；多项数据比较用zine-sem-bars | `variant`(组件变体)、`title`、`subtitle`、`label`、`number`、`progress`、`entrance` / `exit`、`surface` / `decoration` |
| `zine-sem-bars` | half 人下沉 | 条形按实际数值比例生长；条目格式为 名称:数值，缺值显示横线。 | 「三款工具我实测了速度，差距非常明显」;「播放量对比一下，A是2万，B是8万」；最多4条 名称:数值 按比例生长，支持负值；只有一个数字用zine-sem-metric | `variant`(组件变体)、`title`、`subtitle`、`label`、`items`、`entrance` / `exit`、`surface` / `decoration` |
| `zine-sem-warning` | half 人下沉 | 提醒符号与风险条目先后出现，强调边界和注意事项。 | 「用之前一定注意这三点，不然很容易翻车」;「最大的误区，就是把AI的话全当真」；感叹号加最多4条编号风险；只有一句否定结论用zine-stamp | `variant`(组件变体)、`title`、`subtitle`、`label`、`items`、`entrance` / `exit`、`surface` / `decoration` |
| `zine-sem-formula` | half 人下沉 | 条件、过程和结果分段出现，用加号与等号连接因果关系。 | 「好内容，就等于好选题加好表达」;「数据加反馈，最后得到的就是增长」；2-4段用加号相连、末段接等号；讲操作先后顺序用zine-sem-steps | `variant`(组件变体)、`title`、`subtitle`、`label`、`items`、`entrance` / `exit`、`surface` / `decoration` |
| `zine-sem-checklist` | half 人下沉 | 检查项逐条打勾，适合准备、验收和执行确认。 | 「发布之前，我会逐项检查这几件事」;「材料准备好了，环境也配好了，可以开干」；最多4项逐条打勾，不分先后；有先后箭头的流程用zine-sem-steps | `variant`(组件变体)、`title`、`subtitle`、`label`、`items`、`entrance` / `exit`、`surface` / `decoration` |
| `zine-sem-proscons` | half 人下沉 | 条目按优点、缺点交替填写，画面先列全部优点(+)再列全部缺点(−)，最多2优2缺。 | 「这个方案有好处，但代价也不小」;「优点是上手快，缺点是贵还依赖网络」；条目按优缺交替填，最多2优2缺分加减号；只摆两个方案对比用zine-sem-compare | `variant`(组件变体)、`title`、`subtitle`、`label`、`items`、`entrance` / `exit`、`surface` / `decoration` |
| `zine-sem-pyramid` | half 人下沉 | 从窄到宽逐层建立结构，展示优先级和基础支撑。 | 「最底层是基础能力，往上才轮到技巧」;「按优先级排一下，最重要的放在最顶上」；2-4层，第一项是最窄的塔尖，越往下越宽；层层筛选变少用zine-sem-funnel | `variant`(组件变体)、`title`、`subtitle`、`label`、`items`、`entrance` / `exit`、`surface` / `decoration` |
| `zine-sem-funnel` | half 人下沉 | 逐层收窄的阶段依次出现，解释筛选、转化和聚焦。 | 「一百个选题，筛到最后只剩三个能做」;「从曝光到点击再到付费，每一层都在流失」；2-4层，第一项最宽逐层收窄；底层支撑上层的结构用zine-sem-pyramid | `variant`(组件变体)、`title`、`subtitle`、`label`、`items`、`entrance` / `exit`、`surface` / `decoration` |

### 动态文字风 · Kinetic Typography
| kind | 用途 | 触发条件 | 关键 params |
|---|---|---|---|
| `kinetic-keyword` | half 人下沉 | 整句弹近入场，句中关键词变色或加色块，适合观点与结论 | 「说到底，真正值钱的是判断力」;「这期你只要记住一个词：复利」；整句弹近，keyword变色或上色块，加框加线用kinetic-focus | `variant`(组件变体)、`title`、`keyword`、`subtitle`、`label`、`entrance` / `exit`、`surface` / `decoration` |
| `kinetic-reveal` | half 人下沉 | 按字逐个落位或打字，适合短句揭示 | 「答案其实就三个字：先做完」;「我花了半年才想明白这件事」；单句逐字升起或打字出现，要回弹节奏用kinetic-bounce | `variant`(组件变体)、`title`、`keyword`、`subtitle`、`label`、`entrance` / `exit`、`surface` / `decoration` |
| `kinetic-bounce` | half 人下沉 | 字形带回弹依次进入，适合积极强调和节奏点 | 「别犹豫，今天就动手」;「冲，这波直接用起来」；单句逐字回弹或波浪，配积极短句，平稳揭晓用kinetic-reveal | `variant`(组件变体)、`title`、`keyword`、`subtitle`、`label`、`entrance` / `exit`、`surface` / `decoration` |
| `kinetic-stretch` | half 人下沉 | 整句拉伸或压缩后回到清晰字形，适合转折与反差 | 「但是，事情没那么简单」;「原来的工作量直接被压缩了一大半」；整句拉伸或压扁后回正，只配转折句，单纯换话题用kinetic-slide | `variant`(组件变体)、`title`、`keyword`、`subtitle`、`label`、`entrance` / `exit`、`surface` / `decoration` |
| `kinetic-slide` | half 人下沉 | 标题从左或右快速切入并停稳，适合观点切换 | 「我们换个角度来看」;「再说说另一边的情况」；整句左或右滑入停稳，管换话题，要冲突感用kinetic-rotate | `variant`(组件变体)、`title`、`keyword`、`subtitle`、`label`、`entrance` / `exit`、`surface` / `decoration` |
| `kinetic-rotate` | half 人下沉 | 字形从旋转聚拢或形成错位基线，适合冲突与个性表达 | 「这条老规矩，我偏要打破」;「AI 把整个行业都搅乱了」；逐字旋转聚拢或停在错位，表冲突，平稳强调用kinetic-keyword | `variant`(组件变体)、`title`、`keyword`、`subtitle`、`label`、`entrance` / `exit`、`surface` / `decoration` |
| `kinetic-hero` | half 人下沉 | 超大实心或轮廓文字，适合章节开场与关键数字 | 「第一部分，我们先聊工具」;「效率直接翻了三倍」；巨字只放数字或两三字，要计数带进度条用kinetic-sem-metric | `variant`(组件变体)、`title`、`keyword`、`subtitle`、`label`、`entrance` / `exit`、`surface` / `decoration` |
| `kinetic-focus` | half 人下沉 | 用下划线或细框聚焦句中的一个词，适合一句话重点 | 「关键不在工具，而在你怎么提问」;「这件事的核心就两个字：复盘」；keyword加下划线或细框，只要变色弹近用kinetic-keyword | `variant`(组件变体)、`title`、`keyword`、`subtitle`、`label`、`entrance` / `exit`、`surface` / `decoration` |
| `kinetic-sem-compare` | half 人下沉 | 把两个方案左右并置，依次入场，展示差异与取舍。 | 「手动做要一小时，用 AI 只要五分钟」;「新手和老手的区别就在这儿」；只取前2项A对B，要逐条摆优缺用kinetic-sem-proscons | `variant`(组件变体)、`title`、`subtitle`、`label`、`items`、`entrance` / `exit`、`surface` / `decoration` |
| `kinetic-sem-steps` | half 人下沉 | 编号节点沿横向路线依次出现，说明操作先后。 | 「先装插件，再登录，最后点导出」;「整个流程其实就三步」；横排最多4步带箭头打勾，讲因果推结果用kinetic-sem-formula | `variant`(组件变体)、`title`、`subtitle`、`label`、`items`、`entrance` / `exit`、`surface` / `decoration` |
| `kinetic-sem-metric` | half 人下沉 | 数值递增并展示独立可编辑的完成比例，突出量化结果。 | 「这个月涨粉一千二」;「目前已经完成了七成左右」；1个数字计数加进度比例，只要巨字用kinetic-hero | `variant`(组件变体)、`title`、`subtitle`、`label`、`number`、`progress`、`entrance` / `exit`、`surface` / `decoration` |
| `kinetic-sem-quote` | half 人下沉 | 放大引号与正文逐层浮现，副标题可填写来源。 | 「乔布斯说过一句话，保持饥饿」;「那本书里有句话我一直记着」；只显示1句引文，副标题填出处，自己的观点用kinetic-keyword | `variant`(组件变体)、`title`、`subtitle`、`label`、`items`、`entrance` / `exit`、`surface` / `decoration` |
| `kinetic-sem-warning` | half 人下沉 | 提醒符号与风险条目先后出现，强调边界和注意事项。 | 「这里有三个坑，一定要避开」;「注意，免费版有这几个限制」；最多4条全是风险，好坏都有用kinetic-sem-proscons | `variant`(组件变体)、`title`、`subtitle`、`label`、`items`、`entrance` / `exit`、`surface` / `decoration` |
| `kinetic-sem-formula` | half 人下沉 | 条件、过程和结果分段出现，用加号与等号连接因果关系。 | 「好提示词加上好素材，就等于好结果」;「输入的质量决定了输出的质量」；2到4项加号相连末项等号，只有先后用kinetic-sem-steps | `variant`(组件变体)、`title`、`subtitle`、`label`、`items`、`entrance` / `exit`、`surface` / `decoration` |
| `kinetic-sem-proscons` | half 人下沉 | 双栏先排优点再排缺点，自动标加减号，展示收益与代价。 | 「好处是快，坏处是贵」;「它确实方便，但短板也很明显」；items优缺交替填，最多2优2缺，比两方案用kinetic-sem-compare | `variant`(组件变体)、`title`、`subtitle`、`label`、`items`(优缺交替填,第1、3项为优、第2、4项为缺,`\|`分隔最多4项)、`pros` / `cons`(可改为分开填,`\|`分隔)、`entrance` / `exit`、`surface` / `decoration` |

### 液态玻璃风 · Liquid Glass
| kind | 用途 | 触发条件 | 关键 params |
|---|---|---|---|
| `glass-card` | half 人下沉 | 高光边缘与半透明圆角信息框，承载关键指标 | 「先看一个核心数据，完播率 86%」;「这个月的留存涨到了六成」；1个静态大数字加一行说明，要计数和进度用glass-sem-metric | `variant`(组件变体)、`title`、`subtitle`、`label`、`number`(大数字)、`items`(只取第1项,作数字下方一行说明)、`entrance` / `exit`、`surface` / `decoration` |
| `glass-panel` | half 人下沉 | 玻璃分区或多层悬浮面板，适合功能和要点总览 | 「这个工具主要有四个功能」;「我把工作区分成了这几块」；2×2分区最多4项并列，有先后顺序用glass-sem-steps | `variant`(组件变体)、`title`、`subtitle`、`label`、`items`、`entrance` / `exit`、`surface` / `decoration` |
| `glass-tag` | half 人下沉 | 悬浮状态标签或多个玻璃胶囊，适合分类和状态 | 「它的定位就是轻量、免费、开源」;「目前状态：已经上线」；1个状态胶囊或最多4个短词胶囊，每项要说明用glass-panel | `variant`(status=单个title胶囊/chips=items胶囊组)、`title`(仅status显示)、`items`(`\|`分隔,最多4个,仅chips显示)、`entrance` / `exit`、`surface` / `decoration` |
| `glass-button` | half 人下沉 | 玻璃按钮造型与圆形箭头，适合行动提示的视觉展示 | 「点下面这个按钮就能开始」;「赶紧去试一下吧」；一行按钮文字加箭头，纯号召不载信息，带数字用glass-card | `variant`(组件变体)、`title`、`entrance` / `exit`、`surface` / `decoration` |
| `glass-orb` | half 人下沉 | 悬浮玻璃球和细轨道，适合数字强调与装饰层 | 「这是我们的第一个里程碑」;「第一百期，终于来了」；球心放1个短编号或数字，作里程碑，看具体指标用glass-card | `variant`(组件变体)、`title`、`subtitle`、`label`、`number`、`entrance` / `exit`、`surface` / `decoration` |
| `glass-sem-compare` | half 人下沉 | 把两个方案左右并置，依次入场，展示差异与取舍。 | 「手动做要一小时，用 AI 只要五分钟」;「免费版和付费版差在哪儿」；只取前2项A对B不表态，要表达倾向用glass-sem-balance | `variant`(组件变体)、`title`、`subtitle`、`label`、`items`、`entrance` / `exit`、`surface` / `decoration` |
| `glass-sem-steps` | half 人下沉 | 编号节点沿横向路线依次出现，说明操作先后。 | 「先装插件，再登录，最后点导出」;「整个流程其实就三步」；横排最多4步带箭头打勾，讲时间阶段用glass-sem-timeline | `variant`(组件变体)、`title`、`subtitle`、`label`、`items`、`entrance` / `exit`、`surface` / `decoration` |
| `glass-sem-metric` | half 人下沉 | 数值递增并展示独立可编辑的完成比例，突出量化结果。 | 「这个月涨粉一千二」;「目前已经完成了七成左右」；1个数字计数加进度比例，静态数字配说明用glass-card | `variant`(组件变体)、`title`、`subtitle`、`label`、`number`、`progress`、`entrance` / `exit`、`surface` / `decoration` |
| `glass-sem-bars` | half 人下沉 | 条形按实际数值比例生长；条目格式为 名称:数值，缺值显示横线。 | 「三个模型的得分分别是 35、68、92」;「付费用户占了将近一半」；items写名称:数值，最多4条，只有1个数用glass-sem-metric | `variant`(组件变体)、`title`、`subtitle`、`label`、`items`、`entrance` / `exit`、`surface` / `decoration` |
| `glass-sem-timeline` | half 人下沉 | 节点沿纵轴依次展开，讲述阶段、时间和发展过程。 | 「前年起步，去年转型，今年终于稳定了」;「这个项目一共经历了三个阶段」；纵轴最多4个阶段讲时间演进，操作步骤用glass-sem-steps | `variant`(组件变体)、`title`、`subtitle`、`label`、`items`、`entrance` / `exit`、`surface` / `decoration` |
| `glass-sem-quote` | half 人下沉 | 放大引号与正文逐层浮现，副标题可填写来源。 | 「乔布斯说过一句话，保持饥饿」;「那本书里有句话我一直记着」；只显示1句引文，副标题填出处，亮关键词用glass-tag | `variant`(组件变体)、`title`、`subtitle`、`label`、`items`、`entrance` / `exit`、`surface` / `decoration` |
| `glass-sem-warning` | half 人下沉 | 提醒符号与风险条目先后出现，强调边界和注意事项。 | 「这里有三个坑，一定要避开」;「注意，免费版有这几个限制」；最多4条全是风险，正反掂量用glass-sem-balance | `variant`(组件变体)、`title`、`subtitle`、`label`、`items`、`entrance` / `exit`、`surface` / `decoration` |
| `glass-sem-cycle` | half 人下沉 | 环形连线描画后节点浮现，解释迭代、复盘和循环。 | 「做完看数据，复盘再改，一直循环」;「这就是一个正反馈闭环」；2到4个节点首尾成环，一次走完不回头用glass-sem-steps | `variant`(组件变体)、`title`、`subtitle`、`label`、`items`、`entrance` / `exit`、`surface` / `decoration` |
| `glass-sem-balance` | half 人下沉 | 两侧方案悬挂在可倾斜横梁上，用比例参数表达取舍倾向。 | 「省下的时间和多花的钱，你得掂量一下」;「两边比一比，我更偏向稳的那边」；只取前2项，progress过50向第二项沉，不表态用glass-sem-compare | `variant`(组件变体)、`title`、`subtitle`、`label`、`items`、`progress`、`entrance` / `exit`、`surface` / `decoration` |
| `glass-sem-funnel` | half 人下沉 | 逐层收窄的阶段依次出现，解释筛选、转化和聚焦。 | 「一百个选题，筛到最后只剩三个」;「从看到到下单，一层层在流失」；2到4层逐层变窄表由多到少，不减量的递进用glass-sem-steps | `variant`(组件变体)、`title`、`subtitle`、`label`、`items`、`entrance` / `exit`、`surface` / `decoration` |

### 手绘故事风 · Doodle
| kind | 用途 | 触发条件 | 关键 params |
|---|---|---|---|
| `doodle-stickman` | half 人下沉 | 手绘人物 · 思考、情绪与行动 | 「我当时也很困惑，到底该从哪下手」;「做完那一刻，我真的想欢呼」；火柴人挠头配思考泡或欢呼配对话泡，一句短字；重点在说的话用doodle-speech | `variant`(thinking/celebrate/character)、`text`(气泡文字,超三行截断)、`title`(标题)、`entrance`(draw/pop/fade)、`exit`(fade/erase/none)、`paper`(纸张底板)、`showTitle`(关掉作独立标注) |
| `doodle-arrow` | half 人下沉 | 手绘箭头 · 因果、方向与相互作用 | 「因为没有复盘，所以一直在原地打转」;「这个动作会直接带来结果的变化」；两端各一个标签加直/弧/双向箭头，端点可拖；三步以上用doodle-process | `variant`(straight/curved/both)、`labels`(取前2项=起点\|终点文字)、`arrowX1`/`arrowY1`/`arrowX2`/`arrowY2`(端点坐标,画布900×520)、`title`(标题)、`entrance`(draw/pop/fade)、`exit`(fade/erase/none)、`paper`(纸张底板)、`showTitle`(关掉作独立标注) |
| `doodle-circle` | half 人下沉 | 圈重点 · 圈选、下划线与框选 | 「这一句话，你一定要记住」;「重点就在这个词上」；一句大字加手绘圆圈、双下划线或方框；想把概念画成图形用doodle-icon | `variant`(oval/underline/box)、`text`(被圈的大字,超三行截断)、`title`(标题)、`entrance`(draw/pop/fade)、`exit`(fade/erase/none)、`paper`(纸张底板)、`showTitle`(关掉作独立标注) |
| `doodle-icon` | half 人下沉 | 手绘图标 · 灵感、关心与目标 | 「那一刻我突然有了个灵感」;「目标一定要定得够具体」；灯泡、爱心或靶心三选一大图标加一句说明；纯文字划重点用doodle-circle | `variant`(idea/heart/target)、`text`(图标下说明)、`title`(标题)、`entrance`(draw/pop/fade)、`exit`(fade/erase/none)、`paper`(纸张底板)、`showTitle`(关掉作独立标注) |
| `doodle-process` | half 人下沉 | 手绘流程 · 步骤、分支与反馈循环 | 「我的做法是先发现问题，再试方法，最后看反馈」;「做不好就回到第一步，再来一遍」；2-4个手绘框箭头相连，分支版固定一分二，循环版加回环；只有因果两端用doodle-arrow | `variant`(steps/branch/loop)、`labels`(框内文字,steps/loop取2-4项,branch固定3框,`\|`分隔)、`title`(标题)、`entrance`(draw/pop/fade)、`exit`(fade/erase/none)、`paper`(纸张底板)、`showTitle`(关掉作独立标注) |
| `doodle-speech` | half 人下沉 | 对话气泡 · 说话、内心想法与强调 | 「我心里在想，要不先试一次」;「我当时就跟同事说，这个必须改」；举手人物加说话、思考或喊话气泡，一句话；重点在情绪状态用doodle-stickman | `variant`(talk/thought/shout)、`text`(气泡文字,超三行截断)、`title`(标题)、`entrance`(draw/pop/fade)、`exit`(fade/erase/none)、`paper`(纸张底板)、`showTitle`(关掉作独立标注) |
| `doodle-relationship` | half 人下沉 | 人物关系 · 合作、分歧与指导 | 「一个人做不完，就得找伙伴一起干」;「我和老板在这件事上意见完全不一样」；左右两个带名字的人物加双箭头、闪电或指导弧线；同一人前后变化用doodle-before-after | `variant`(team/conflict/mentor)、`labels`(取前2项=左\|右人物名)、`text`(中间短语)、`title`(标题)、`entrance`(draw/pop/fade)、`exit`(fade/erase/none)、`paper`(纸张底板)、`showTitle`(关掉作独立标注) |
| `doodle-before-after` | half 人下沉 | 前后对比 · 认知、状态与信心变化 | 「以前我完全没头绪，现在每天都能开工」;「之前特别疲惫，用了之后整个人都有劲了」；左右BEFORE/AFTER两人物各配一个标签；两个人之间的互动用doodle-relationship | `variant`(clarity/energy/confidence)、`labels`(取前2项=之前\|之后文案)、`title`(标题)、`entrance`(draw/pop/fade)、`exit`(fade/erase/none)、`paper`(纸张底板)、`showTitle`(关掉作独立标注) |
| `doodle-scene` | half 人下沉 | 手绘小场景 · 工作、协作与成长旅程 | 「每天晚上我就坐在桌前一点点改」;「慢慢来，也是在往目标走」；桌前工作、两人讨论或爬坡插旗的小场景加底部一句话；讲前后变化用doodle-before-after | `variant`(desk/team/journey)、`text`(底部一句话)、`labels`(只有journey用第1项作旗子文字)、`title`(标题)、`entrance`(draw/pop/fade)、`exit`(fade/erase/none)、`paper`(纸张底板)、`showTitle`(关掉作独立标注) |
| `doodle-sem-metric` | half 人下沉 | 数值递增并展示独立可编辑的完成比例，突出量化结果。 | 「这条视频播放量破了10万」;「三个月下来，目标完成了76%」；单个数字滚动计数加手绘斜纹进度条；多项数据对比用doodle-sem-bars | `variant`(组件变体)、`title`、`subtitle`、`label`、`number`、`progress`、`entrance` / `exit`、`surface` / `decoration` |
| `doodle-sem-bars` | half 人下沉 | 条形按实际数值比例生长；条目格式为 名称:数值，缺值显示横线。 | 「我统计了一下四个平台的粉丝数」;「打开率A只有12%，B有35%」；最多4条 名称:数值 按比例生长；只有一个数字用doodle-sem-metric | `variant`(组件变体)、`title`、`subtitle`、`label`、`items`、`entrance` / `exit`、`surface` / `decoration` |
| `doodle-sem-quote` | half 人下沉 | 放大引号与正文逐层浮现，副标题可填写来源。 | 「乔布斯说过一句话，我一直记着」;「书里有一句话特别戳我」；大引号只显示第1条正文，来源填副标题；划自己说的重点用doodle-circle | `variant`(组件变体)、`title`、`subtitle`、`label`、`items`、`entrance` / `exit`、`surface` / `decoration` |
| `doodle-sem-warning` | half 人下沉 | 提醒符号与风险条目先后出现，强调边界和注意事项。 | 「这里有三个坑，新手几乎都会踩」;「千万注意，别把密钥直接发出去」；感叹号加最多4条编号风险；逐项确认准备好了用doodle-sem-checklist | `variant`(组件变体)、`title`、`subtitle`、`label`、`items`、`entrance` / `exit`、`surface` / `decoration` |
| `doodle-sem-formula` | half 人下沉 | 条件、过程和结果分段出现，用加号与等号连接因果关系。 | 「清晰目标加持续反馈，就等于有效进步」;「方法加坚持，结果自然会来」；2-4段用加号相连、末段接等号；有先后动作的流程用doodle-process | `variant`(组件变体)、`title`、`subtitle`、`label`、`items`、`entrance` / `exit`、`surface` / `decoration` |
| `doodle-sem-checklist` | half 人下沉 | 检查项逐条打勾，适合准备、验收和执行确认。 | 「出发前我会检查这三样东西」;「目标明确了，材料也齐了，可以开始了」；最多4项逐条打勾；带箭头先后的步骤用doodle-process | `variant`(组件变体)、`title`、`subtitle`、`label`、`items`、`entrance` / `exit`、`surface` / `decoration` |

### 开场·章节·结尾
| kind | 用途 | 触发条件 | 关键 params |
|---|---|---|---|
| `section-head` | still 不让 | 段头三件套:竖色条+mono EN 标签+中文标题,段落常驻;`num` 填编号变章头大字(01 TOKEN COST 式);`size=s` 变**块级小标题** | 「这一段讲它为什么有效」;「接下来看看成本」；段头按偏好启用并撑到段尾,已有标题不重复;块级size=s | `num`(空=段头/01=章头)、`en`(mono 英文标签)、`zh`(中文标题,`*重点词*`换色)、`sub`(论点行,可空)、`subAt`(论点行出现秒,卡点)、`src`(来源行,可空:SOURCE·出处·日期)、`size`(l 段头/s 块级标题)、`accent`(=段落语义色)、`position`(top-left 默认)、`motion`(进场动法:rise 上浮·默认 / slide 从竖条后抽出 / focus 虚焦收拢 / punch 重点词弹) |
| `stroke-title` | still 不让 | 综艺花字 · 粗字黑描边大标题,前缀小标签+多行逐行砸出 | 「这也太离谱了」;「我终于不用再熬夜了」；综艺式重强调,不承担流程解释 | `theme`(底色(此卡独立生效))、`position`(落位)、`tag`(前缀小标签(可空))、`text`(标题(\| 换行,*词* 强调色))、`fill`(主填色)、`accent`(强调色(*词*))、`size`(字号)、`stepMs`(每行间隔(卡点用))、`motion`(动法:pop 放大弹入·默认 / slam 砸落 / bounce 逐字弹 / wipe 色块刷出) |
| `duo-title` | half 人下沉 | 双色块标题 · EN小标+两行色块大标题(黑底彩字/彩底黑字),一卡一对色 | 「先做对,再做快」;「上半句讲问题,下半句给答案」；两行对仗色块标题 | `theme`(底色(此卡独立生效))、`position`(落位)、`mode`(版式)、`en`(EN 小标(全大写))、`line1`(第一行(*词* 上 A 色))、`line2`(第二行(*词* 上 B 色))、`accentA`(A 色(第一行/短横))、`accentB`(B 色(第二行/下划线))、`grad`(第二行渐变色(A→B))、`chip1Bg`(第一块底色)、`chipShape`(色块形状)、`chipDeco`(色块外围虚线框)、`note`(小注(可空))、`noteAt`(小注出现秒) |
| `kinetic-words` | half 人下沉 | 逐词大字钩子 | 「你是不是也遇到过这种事」;「为什么越努力反而越累」；开场钩子词块,不把整段旁白搬上来 | `chunks`(词块`\|`分隔,`*关键词*`高亮)、`holdMs`(默认750)、`position`(center/top/bottom) |
| `clock-promise` | still 不让 | 限时讲明白 · 秒表扫一圈、数字滚上来,一句话滑入,主角词大写砸下 | 「两分钟给你讲明白这个工具」;「三分钟带你看懂这件事」；秒表+数字→一句话→主角词三拍,踩数字/动词/主角词开口;只砸一个词→`char-assemble` | `theme`(底色(此卡独立生效))、`position`(落位)、`num`(大数字)、`unit`(单位)、`line`(第二行的一句)、`word`(主角词(砸下来那个))、`times`(卡点秒:秒表\|第二行\|主角词(\| 分隔))、`accent`(强调色)、`icon`(精修版 · 数字左边的图标(stopwatch=秒表;可填 check、rocket、target 等图标名或一个字/emoji;留空不显示)) |
| `warp-title` | still 不让 | 星空穿梭标题 · 黑底星轨飞驰,大标题闪现微震(章节转场) | 「现在开始第二章」;「下一部分我们讲实操」；强章节断点与穿梭标题 | `title`(主标题)、`sub`(副题(留空不显示))、`accent`(强调色(副题/星轨点缀))、`speed`(穿梭速度) |
| `light-sweep` | still 不让 | 光扫转场 | 「接下来换个话题」;「下面进入下一部分」；章节断点光扫,约1-1.5秒 | `theme`(底色(此卡独立生效))、`motion`(动法:sweep 斜光扫过·默认 / double 双光扫 / scan 扫描线 / flash 闪白) |
| `converge` | half 人下沉 | 汇聚结尾 | 「最后这些能力会汇成一个结果」;「把前面几条合在一起,就是这句话」；仅结尾,词向中心汇聚 | `theme`(底色(此卡独立生效))、`core`(中心)、`nodes`(汇聚的词(用 \| 分隔))、`line`(收尾金句(*关键词* 高亮))、`accent`(强调色) |
| `follow-cta` | half 人下沉 | 点个关注 · 头像名片滑入,指针点下「+ 关注」变成「✓ 已关注」,弹出一句收尾 | 「关注我」;「点个关注」;头像名片 + 指针点关注变已关注,片尾号召;times 踩「关注」 | `theme`(底色(此卡独立生效))、`position`(落位)、`avatar`(头像图路径(空=用名字首字))、`name`(名字)、`sub`(一句话介绍)、`btn`(按钮文字)、`btnDone`(点完变成)、`line`(点完弹出的一句(*关键词* 高亮))、`times`(卡点秒:点关注\|金句(\| 分隔))、`accent`(强调色) |
| `like-save` | still 不让 | 点赞收藏 · 心形和星星两颗圆钮,念到时一压一弹变色、迸碎片、飘 +1 | 「点赞收藏」;「记得点个赞,收藏一下」；两颗圆钮各自在念到时变色弹起,times 踩「赞」「藏」开口;要点关注→`follow-cta` | `theme`(底色(此卡独立生效))、`position`(落位)、`likeLabel`(心形下的字)、`saveLabel`(星星下的字)、`times`(卡点秒:点赞\|收藏(\| 分隔))、`accent`(强调色)、`likeIcon`(精修版·第一颗图标(heart/star/矢量名/emoji))、`saveIcon`(精修版·第二颗图标(和第二颗的字都空=只出一颗))、`bumpText`(精修版·点中飘起的字(空=不飘)) |

### 金句观点(口播最常用,一句话一张)
| kind | 用途 | 触发条件 | 关键 params |
|---|---|---|---|
| `quote-lockup` | half 人下沉 | 金句定格卡 | 「收藏不等于真正学会」;「最后我想留给你这句话」；少量文字逐行揭示,引用时署名 | `quote`(`\|`分行)、`author`、`accent`(默认pink)、`side`(left/right) |
| `quote-cite` | half 人下沉 | 引用卡 | 「他当时说了这样一句话」;「先介绍一下这位作者」；引用填头像与来源,纯介绍可留空quote | `quote`(空=人物介绍)、`img1`(真头像图,Twitter 头像等,列进素材清单)、`avatar`(没图时的字/emoji 占位)、`author`、`source`、`media`(none/image/video)、`position`(left/right)、`tag`(右上角小签(精修版,空=不显示))、`sourceLabel`(来源前的小字(精修版,空=不显示)) |
| `punch-pill` | still 不让 | 金句药丸 | 「所以,你会怎么选」;「关键就在这里」；短句定格,不是机制解释 | `text`、`position`(bottom/top-left/top-right)、`motion`(动法:pop 淡入放大·默认 / stretch 从圆点拉开 / drop 落定 / ring 光圈弹出)、`icon`(圆章图标(精修版;图标名或 emoji,空=对话气泡)) |
| `formula-pill` | still 不让 | 公式药丸:图标 + A = B → C 一行讲完一个机制,自动配色(首节白/中间跟点缀色/→后结果绿) | 「邀请好友就能重置额度,于是需求被带起来了」;「把输入和规则合在一起,才有这个结果」；机制脚注,用等号箭头概括关系 | `icon`(矢量图标名,空=无)、`text`(用 = 和 → 分节)、`accent`(中间节颜色)、`resAccent`(结果节颜色,默认绿)、`position` |
| `slam-quote` | still 不让 | 金句重锤 · 逐词进场,*重词*砸下带刀光、~划掉词~一笔划掉、^发光词^逐字亮起 | 「杀鸡不用牛刀,不是因为牛刀不好」;「不是更努力,而是选对方向」；逐词 times 踩每个词开口,*重词* ~划掉~ ^发光^ 三种标记;只要一句虚焦浮现→`blur-text` | `theme`(底色(此卡独立生效))、`position`(落位)、`lines`(金句(一行一句,词用 \| 分;*重词* ~划掉~ ^发光^))、`times`(每个词出现秒(按先后 \| 分隔))、`strikeAt`(划掉的时刻(0 = 出现后 0.5s))、`dimPast`(讲到下一行时压暗前面)、`accent`(强调色) |
| `word-spin` | half 人下沉 | 词槽轮换 | 「它可以写代码,做演示,还可以整理资料」;「同一套方法能用在这些场景」；固定句式轮换词槽,不是步骤链 | `prefix`、`words`(`\|`分隔)、`suffix`、`spinMs`、`position` |

### 文字特效
| kind | 用途 | 触发条件 | 关键 params |
|---|---|---|---|
| `blur-text` | still 不让 | 模糊浮现 | 「那一刻我终于松了一口气」;「有些事需要慢慢想明白」；走心短句虚焦浮现,节奏仍跟台词 | `text`(`\|`分隔,`*关键词*`可夹在句中)、`staggerMs`、`position`(center/top/bottom)、`motion`(动法:rise 上浮对焦·默认 / drift 侧飘收拢 / zoom 拉焦 / bloom 关键词发光) |
| `decrypt-text` | still 不让 | 解密文字 | 「答案终于揭晓了」;「藏在背后的关键词就是它」；乱码解出关键词,不是解题过程 | `kicker`、`text`(`*关键词*`)、`lockMs`、`position` |
| `true-focus` | still 不让 | 焦点扫词 | 「注意,重点是这个词」;「这几个概念要一个个分清」；对焦框逐词强调 | `words`(`\|`分隔)、`focusMs`、`loop`、`position`(center/top/bottom) |
| `char-assemble` | still 不让 | 字符聚拢 | 「真正重要的是不可替代」;「我只想强调这一个词」；单个2-6字重词聚拢 | `lead`(引导小字)、`word`(聚拢词,2-6字)、`position` |
| `type-shift` | still 不让 | 排版流 | 「走到最后,我才明白这件事」;「前面的经历让我留下这几句话」；结尾多行排版,文字克制 | `lines`(`\|`分隔;`*`开头=大标,`—`开头=小字)、`shiftAtMs`、`position`、`draftTag`(草稿角标(精修版,留空不显示)) |
| `rolling-letters` | half 人下沉 | 字母滚动 · 每个字从遮罩下滚上来,从中间往两边错开落位 | 「这一期只讲一件事」;「三个字:别内耗」;章节开头的大标题、一句短口号；每个字从遮罩下滚上来,默认从中间往两边错开,整句约 1 秒落定,适合 2–8 个字的短句;要虚焦浮现→`blur-text`,字四散飞聚→`char-assemble`,巨字砸在人两侧→`word-flank` | `theme`(底色(此卡独立生效))、`position`(落位)、`text`(文字(\| 换行,*关键词*))、`from`(从哪边滚进来)、`staggerFrom`(错峰起点)、`staggerMs`(每个字间隔)、`rollMs`(单字滚动时长)、`delayMs`(开始滚的时间)、`size`(字号)、`accent`(关键词颜色) |
| `karaoke-line` | still 不让 | 跟读高亮句 | 「这句话里的每个词都很重要」;「请注意,是只改这一段」；关键短句跟读高亮,不替代全程字幕 | `words`(词块`\|`分隔按语速)、`wordMs`(默认420)、`position`(bottom/top/center)、`kLayout`(版式(新动效):last 末块放大做落点 / flow 整句等大)、`kHit`(收尾变色的字(新动效,空=末块整块)) |
| `word-flank` | still 不让 | 巨字夹脸:巨型综艺黄大字一左一右"砸"在人物两侧,果冻弹入+轻微歪斜 | 「居然是免费的」;「这就是我最想要的字幕」；综艺巨字夹脸,可能压人,提醒抠像 | `words`(`\|`分隔 1-4 块,落位 左→右→左下→右下;每块最多 8 字,字越多字号越小,超了就换短词)、`tone`(gold 综艺黄/accent 跟点缀色)、`stepMs`(逐块砸入)、`accent`、`burst`(背后爆裂(精修版))、`stars`(星光点缀(精修版)) |

### 一个数字
| kind | 用途 | 触发条件 | 关键 params |
|---|---|---|---|
| `metric-focus` | half 人下沉 | 核心数字 | 「留存率是92.4%」;「平均每次只花2.5秒」；单项指标与口径,支持小数 | `kicker`、`value`、`decimals`、`suffix`、`caption`、`accent`(默认blue)、`side`(left/right) |
| `odometer` | still 不让 | 翻牌计数器 | 「总数已经到一千了」;「这次一共完成了二十条」；整数滚轮计数,比 `metric-focus` 更机械 | `kicker`、`value`(整数)、`unit`、`label`、`position` |
| `ring-metric` | half 人下沉 | 指标环 | 「十个人里有八个完成了」;「现在已经走完四分之三」；圆环演占比或达成度,明确总量 | `kicker`、`value`、`max`、`unit`、`label`、`position`(left/right/center) |
| `number-beats` | still 不让 | 大数字分点 | 「第一,先看成本」;「第二,再看效率」；数字是分点序号,不当真实指标 | `points`(`标题,一句话`用`\|`分隔)、`holdMs`(每点停留,对齐讲述节奏)、`position`(left/right/center) |
| `stat-proof` | half 人下沉 | 数字实证,巨号滚动计数 | 「终于做到三万粉了」;「这次实际收入是一万元」；滚动计数强调成绩,填来源与口径 | `kicker`(EN等宽)、`kickerZh`、`value`、`prefix`/`suffix`、`footEn`/`footZh`、`countMs`(卡点)、`position` |
| `fact-stack` | still 不让 | 累积数字胶囊:逐颗落地全程不消失 | 「起初只有两个人,后来投了一万元」;「再过两周就交付了」；故事数字依次累积保留,不是排名 | `items`(「大字 小注」`\|`分隔)、`stepMs`(对齐报数时刻)、`position`(bottom-left 等) |
| `drop-arrow` | half 人下沉 | 降幅大箭头 · 前值→俯冲箭头→后值,巨号降幅百分比砸出 | 「从一百降到了十二」;「成本一下减少了88%」；前后值与降幅同场景,上涨另选 | `theme`(底色(此卡独立生效))、`position`(落位)、`kicker`(EN 眉题(可空))、`title`(标题(\\n 分行,*词*强调))、`fromVal`(前值)、`fromLabel`(前值小注)、`toVal`(后值)、`toLabel`(后值小注)、`pct`(降幅大字(如 −88%))、`pctNote`(降幅小注)、`foot`(底注(可空,*词*加粗))、`times`(4 拍点亮秒数:标题\|前值\|箭头+后值\|降幅)、`accent`(强调色) |
| `dot-crowd` | half 人下沉 | 点阵人群比:大数字铺成一片点阵逐个亮起(规模感),再压红条比例、黄字数量,巨型比率收尾 | 「报名的人这么多,名额只有这么点」;「平均一百多人抢一个机会」；点阵演规模与供需比,保留同一比较口径 | `title`(名目`\|`大数字)、`dots`(点数)、`sub1`(红条:强调`\|`小注`\|`0-100)、`sub2`(黄字:名目`\|`大数字`\|`单位)、`ratio`(比率`\|`小注,留空不要)、`times`(四段:点阵`\|`红条`\|`黄字`\|`比率)、`accent`、`position` |

### 数据图表
| kind | 用途 | 触发条件 | 关键 params |
|---|---|---|---|
| `rank-bars` | half 人下沉 | 数据排名条 | 「A占42%,B占21%」;「排名前三的是这几个」；多项同口径数据排名 | `title`、`rows`(`名称,数值`用`\|`分隔)、`suffix`、`position`(left/right) |
| `bar-race` | still 不让 | 条形赛跑,最大值自动高亮 | 「把这几项放在一起比」;「第一名比其他几项高了一大截」；同口径数值赛跑,最大值高亮 | `kicker`/`kickerZh`、`rows`(「标签 数值」`\|`分隔)、`unit`、`stepMs`(卡点)、`verdict`(结论盖章,条形跑完弹出)、`layout`(**h 横条 / v 竖柱**——数值顶在柱头、标签在底、最大柱自动绿,时间序列涨势用 v 气势足;非最大柱跟 accent,最高柱色用 topAccent 换,想要"蓝柱+绿顶"就 accent=blue)、`position` |
| `stack-share` | half 人下沉 | 占比拆解 · 一根堆叠条看清钱花哪了 | 「这笔钱主要花在三个地方」;「时间一半用在准备上」；堆叠条拆总量占比,各部分有依据 | `theme`(底色(此卡独立生效))、`position`(落位)、`kicker`(眉题(EN 等宽))、`title`(标题(\\n 分行,*星号*=强调色))、`segs`(分段(占比 名称,\| 分隔))、`bracketN`(括号圈前几段)、`bracketText`(括号文字)、`caption`(条下说明)、`note`(绿框批注(*星号*=绿色加粗))、`times`(5 拍秒数(标题\|条\|括号\|图例\|批注))、`accent`(强调色(标题/分段条)) |
| `column-stack` | full 人缩小窗 | 逐轮堆叠柱 · 底层越垫越厚,新增只有薄薄一层 | 「每次只加一点,底子却越来越厚」;「前面的积累会带到下一轮」；逐轮堆叠演积累,示意曲线需注明 | `theme`(底色(此卡独立生效))、`position`(落位)、`kicker`(眉题(EN 等宽))、`title`(标题(\\n 分行,*星号*=强调色))、`rounds`(柱子根数)、`pow`(增长曲线(1=线性,大=后程发力))、`legendA`(图例·薄盖层(绿))、`legendB`(图例·厚底层(跟强调色))、`ticks`(横轴刻度(\| 分隔均匀铺开))、`foot`(底注)、`times`(4 拍秒数(标题\|柱阵\|图例\|底注))、`accent`(强调色(标题/柱身)) |
| `stair-bars` | half 人下沉 | 分档对比柱 · 绿到红逐级恶化,同指标不同档 | 「级别越高,耗时越长」;「这几个档位的差距很明显」；同指标3-5档比较,不是时间趋势 | `theme`(底色(此卡独立生效))、`position`(落位)、`kicker`(眉题(EN 等宽))、`title`(标题(\\n 分行,*星号*=强调色))、`vals`(柱值(数字,\| 分隔))、`valTexts`(柱顶数值文案(\| 分隔))、`labels`(档位标签(\| 分隔))、`colors`(柱色(\| 分隔,可用 var(--hud-*) 令牌))、`grid`(网格线数值(\| 分隔))、`gridUnit`(网格线单位)、`caption`(柱下说明)、`foot`(底注(*星号*=加粗))、`times`(4 拍秒数(标题\|柱\|说明\|底注))、`accent`(强调色(眉题/标题))、`focus`(重点柱(精修版))、`trend`(柱顶趋势线(精修版)) |
| `compound-bars` | half 人下沉 | 复利堆 · 柱子逐根长高,新增高亮、继承压暗,越加越多 | 「每次加的都比上次多」;「利息滚利息,后面越涨越快」；柱子逐根长高,继承段压暗、新增段高亮,演加速累积;平滑上涨→`growth-curve`,数字逐颗落地→`fact-stack` | `theme`(底色(此卡独立生效))、`position`(落位)、`kicker`(眉题(英文等宽))、`kickerZh`(眉题中文小注)、`adds`(每次新增量(\| 分隔,越往后越大 = 复利))、`times`(每根长出秒(\| 分隔,踩台词开口))、`totalLabel`(累计数的名目)、`unit`(累计数的单位)、`punch`(结论巨字(可空))、`punchEn`(结论 EN 小字)、`punchAt`(巨字砸下秒(卡点))、`accent`(强调色) |
| `growth-curve` | half 人下沉 | 增长曲线:平滑曲线动画画出+渐变面积,峰值滚动计数 | 「这几年一直往上涨」;「越积累,后面增长越快」；真实趋势用对应数据,不凭叙述编造数值 | `kicker`/`kickerZh`、`points`(「标签 数值」`\|`分隔)、`unit`、`drawMs`(画完时长,卡点)、`caption`(数据口径)、`position`、`focus`(大字标哪个点(精修版))、`delta`(大字旁显示首尾倍数(精修版)) |
| `diverge-lines` | still 不让 | 双线分叉图:绿线升红线降,同点出发反向走,端点亮起后标签带↗↘箭头浮现 | 「需求在涨,供给却在降」;「大家都在进步,差距反而越拉越大」；反向用split,同涨差距用gap | `aLabel`/`bLabel`(两线标签)、`aColor`/`bColor`(两线颜色,默认绿/红,可换主题色)、`mode`(**split 一升一降(默认)/ gap 差距模式**:同起点都在涨、A 发光指数上扬带里程碑亮点、B 灰线平走,终点红虚线把差距竖着量出——"拉开差距/一快一慢"的语义用 gap)、`gapLabel`(gap 模式差距标注,如 "效率差距 Δ")、`drawMs`(画出时长,卡点)、`kicker`/`kickerZh`(可空)、`bg`(dark黑玻璃/none)、`position` |
| `multiply-grid` | half 人下沉 | 乘法成本 · 方块阵 列×行,两个乘数是相乘不是相加 | 「五个人各做四次,总共二十次」;「人数乘上轮数,成本就上来了」;「每天 3 条,一个月就是 90 条」;「一个人干了 4 个人的活」;「效率翻了 6 倍」；凡是两个数相乘、规模翻倍放大都可用,方块行列演乘法,不混同相加;右卡要配一个佐证数字(statVal),没有就换卡 | `theme`(底色(此卡独立生效))、`position`(落位)、`kicker`(眉题(EN 等宽))、`title`(标题(\\n 分行,*星号*=强调色))、`gridCols`(方块列数)、`gridRows`(方块行数)、`result`(结果行(强调色))、`factor1`(乘数一)、`factor2`(乘数二)、`gridCaption`(左卡小字)、`statVal`(右卡大数字)、`statUnit`(右卡角标)、`statText`(右卡正文(*星号*=加粗))、`times`(5 拍秒数(标题\|方块\|结果\|大数\|正文))、`accent`(强调色(方块/大数字)) |
| `tier-gate` | full 人缩小窗 | 阈值梯队 · 达标等级逐档点亮,命中那档整条上色 | 「到 80% 算正常,95% 就是爆款」;「这个分数落在哪一档」；数值配档位坐标逐档点亮,命中档整条上色;孤立比例→`ring-metric`,两量对比→`compare-split` | `theme`(底色(此卡独立生效))、`position`(落位)、`kicker`(眉题(英文等宽))、`kickerZh`(眉题中文小注)、`tiers`(档位(一行一档:阈值\|中文标签\|图标名))、`times`(每档点亮秒(\| 分隔,踩台词开口))、`hit`(达到第几档(0 = 都没到))、`value`(左侧当前值大字(可空))、`valueLabel`(大字下的小注)、`accent`(强调色) |
| `scale-swap` | half 人下沉 | 尺子换对了 · 同一数字两把刻度,假进度条现形 | 「换个统计口径就不一样了」;「这点成绩放到总量里看呢」；同一数字换刻度,不是两个独立指标 | `theme`(底色(此卡独立生效))、`position`(落位)、`title`(标题(\\n 分行,*星号*=强调红))、`labelA`(条A名目(旧刻度))、`pctA`(条A读数(%))、`tagA`(条A旁注)、`markPct`(真实窗口位置(%))、`markNote`(虚线标记注释)、`labelB`(条B名目(新刻度))、`valB`(条B大数字)、`warnB`(条B警告语)、`foot`(底注)、`times`(5 拍秒数(标题\|条A\|标记\|条B\|底注))、`bgAlpha`(底板透明度(越小越透))、`accent`(强调色(标题红/深红条)) |
| `share-shift` | half 人下沉 | 占比迁移 · 一根堆叠条分 A/B 两段,旁边的驱动旋钮从低拧到高,A 段缩短、B 段伸长、百分比同步滚动,到底时 B 段发光弹出小标签 | 「模型越强,我们的工作越变成监督」;「这部分占比越来越大」；驱动旋钮拧动,堆叠条 A 缩 B 涨、百分比同步滚,演一个因素推动比例迁移 | `title`(标题)、`driver`(驱动名(旋钮))、`aLabel`(A 段名(会缩短))、`bLabel`(B 段名(会伸长))、`from`(起始 B 占比)、`to`(终止 B 占比)、`endTag`(到底时弹出的标签(空 = 不要))、`tickLabels`(条下刻度(\| 分隔,空 = 不要))、`kicker`(眉题(英文 · 中文))、`times`(卡点秒:开始拧\|拧到底) |
| `spectrum-marker` | half 人下沉 | 光谱标记 · 一群样本点聚在光谱中段,主角点蓄力后冲到最右端撞出闪光、弹出「最极端」标签,再贴一张警示小贴纸 | 「它是用 AI 最极端的一家公司」;「样本虽然单一,但很极端」；光谱上样本点聚中间,主角点冲到端点+最极端标签,可贴样本有限警示 | `kickerEn`(眉题英文)、`title`(光谱标题)、`leftLabel`(左端字)、`rightLabel`(右端字)、`hero`(主角名字)、`heroLogo`(主角 logo 图(空 = 首字))、`extremeLabel`(冲到端点后的标签)、`caveat`(警示贴纸(空 = 不贴))、`samples`(样本点数量)、`times`(卡点秒:样本出现 \| 主角冲刺 \| 警示贴上) |
| `galton-dist` | half 人下沉 | 弹珠台分布 · 小球从漏斗落下穿过钉阵,在格子里堆成分布直方图;随后画出分布曲线、落下均值线,再标出「你在这」那一格 | 「大部分人其实都落在中间」;「分数是这么分布的,你在这一档」；小球落钉阵堆成直方图,再画曲线、均值线、标「你在这」,讲分布/大多数/你处在哪一档;values 填各档数量 5–13 格 | `kickerEn`(眉题英文)、`kickerZh`(眉题中文)、`title`(标题(*词* 强调))、`values`(每格数量(\| 分隔,5–13 格))、`labels`(格子下方刻度(\| 分隔))、`total`(右上角计数终值(0 = 不显示))、`totalUnit`(计数单位)、`meanAt`(均值在第几格(0 = 自动算))、`meanLabel`(均值标签)、`markBin`(「你在这」第几格(0 = 不标))、`markLabel`(标记文字)、`times`(卡点秒:落球 \| 曲线 + 均值 \| 标记) |
| `donut-split` | half 人下沉 | 环形占比 · 各段顺时针依次长出成一个环,念到哪项那段外弹发光、其余压暗,圆心切换成这一项的占比,环外小圆点滑过去指着 | 「整体由这几块组成」;「其中最大的一块是 A,占了四成」；环形各段长出,focusTimes 逐项念到时外弹聚焦+圆心切换占比,2–6 项;想用一根堆叠条看占比→`stack-share` | `kickerEn`(眉题英文)、`kickerZh`(眉题中文)、`title`(标题(*词* 强调))、`items`(条目(一行一项:名称:数值,2–6 项))、`unit`(图例数值后的单位)、`centerLabel`(聚焦前圆心的字)、`times`(开始画环(秒))、`focusTimes`(每项念到的秒(\| 分隔,空 = 不聚焦)) |
| `waterfall-bridge` | half 人下沉 | 瀑布图 · 起点柱升起,每个增项像积木从上方砸下落地回弹、每个减项从水位往下抽走,水位虚线一级级牵过去,最后终点柱发光升起并弹出总变化 | 「从 100 到 120,中间发生了什么」;「增加了这些,又被这些吃掉了」；起点柱→增项砸下/减项抽走→终点柱+总变化,拆解一个数怎么变过来的,最多 6 步 | `kickerEn`(眉题英文)、`kickerZh`(眉题中文)、`title`(标题(*词* 强调))、`start`(起点(名称:数值))、`steps`(每一步(一行一步:名称:+数值 / -数值,最多 6 步))、`endLabel`(终点柱名字)、`unit`(数值单位)、`times`(卡点秒:起点柱 \| 终点柱)、`stepTimes`(每一步落下的秒(\| 分隔,空 = 自动)) |
| `bullet-target` | half 人下沉 | 目标达成条 · 每行实际值冲向目标线:超过的把目标线撞断、发光,弹出「超出 x」;没到的停在半路抖一下,虚线标出还差多少 | 「这几项有没有达标」;「目标是 80,实际做到了 92」；每行实际值冲向目标线,超了撞断+超出标签,没到标出差距,最多 5 行 | `kickerEn`(眉题英文)、`kickerZh`(眉题中文)、`title`(标题(*词* 强调))、`rows`(条目(一行一项:名称:实际:目标,最多 5 项))、`unit`(单位)、`max`(刻度上限)、`bands`(背景分档线(\| 分隔,空 = 不分档))、`times`(每行冲刺的秒(\| 分隔))、`overLabel`(达标标签)、`gapLabel`(未达标标签) |
| `waffle-fill` | half 人下沉 | 百格华夫 · 10×10 方格从底部蛇形灌满,一道水流按类别依次倒进去,每格弹起落位后在水面轻晃,图例数字跟着灌的进度滚;灌完可聚焦某一类,其余压暗 | 「每 100 个人里有 38 个是这样」;「超过三分之一都属于这一类」；100 格按类别像倒水一样灌满,图例数字跟着滚,灌完可聚焦一类,2–8 类;要逐项念到聚焦→`donut-split` | `kickerEn`(眉题英文)、`kickerZh`(眉题中文)、`title`(标题(*词* 强调))、`items`(类别(一行一类:名称:数值,2–8 类,按比例分进 100 格))、`unit`(数值后的单位)、`focus`(灌完聚焦第几类(0 = 不聚焦))、`times`(卡点秒:开始灌 \| 聚焦) |
| `scatter-cluster` | half 人下沉 | 散点聚团 · 一阵点雨落进坐标、落地轻弹,随后各点沿弧线自己聚成几团并染上各团颜色,圈出团名;再画一条发光趋势线,最后手绘圈套住那个离群点 | 「数据一摆出来,自然分成了三群」;「越往右越往上,但有一个例外」；点雨落进坐标后自聚成 1–5 团,画趋势线再圈出离群点,点位按团心+松散度自动生成,不读真实散点;只比几个数的大小→`rank-bars` | `kickerEn`(眉题英文)、`kickerZh`(眉题中文)、`title`(标题(*词* 强调))、`xLabel`(横轴名)、`yLabel`(纵轴名)、`groups`(点团(一行一团:名称:中心x,中心y,坐标 0–100,1–5 团))、`perGroup`(每团点数)、`spread`(团的松散程度)、`outlier`(离群点坐标 x,y(空 = 没有))、`outlierLabel`(离群点标注)、`trendLabel`(趋势线标注(空 = 不写))、`times`(卡点秒:点雨 \| 聚团 \| 趋势线 \| 圈离群点) |
| `heat-calendar` | half 人下沉 | 热力日历 · 贡献格日历,一道扫描光从左到右缓入缓出扫过,每列格子被扫到时闪亮弹起再落定到各自的热度色,总数跟着滚;最后最热那天放大弹出、其余压暗,冒出气泡写它的数 | 「这半年几乎每天都在做」;「越到后面越密,最多一天做了 36 次」；贡献格日历被扫描光逐列点亮,最热那天放大弹出气泡,格子按走势+种子自动生成,不读逐日数据;要讲累计增长曲线→`growth-curve` | `kickerEn`(眉题英文)、`kickerZh`(眉题中文)、`title`(标题(*词* 强调))、`weeks`(周数(列数))、`trend`(整体走势(0–10 的数,\| 分隔,按周拉伸))、`seed`(格子分布(换个数换一种))、`colLabels`(上方时间刻度(\| 分隔))、`total`(右上角总数(空 = 不显示))、`totalUnit`(总数单位)、`peakLabel`(最热那天的说明)、`peakValue`(最热那天的数)、`times`(卡点秒:开始扫 \| 最热那天弹出) |
| `radar-profile` | half 人下沉 | 雷达画像 · 网格旋转着展开,主对象的多边形从圆心长出(每个顶点各自弹出带过冲),对比对象的虚线形叠上来;最后差距最大的那根轴闪三下,两顶点间拉出亮杆,轴名旁跳出差值 | 「强在哪、差在哪,一张图看清」;「跟对手比,技术这一项差了 30 分」；多边形从圆心长出,可叠一个对比对象,自动找差距最大的轴闪烁并标差值,3–10 个维度;只比各对象在一项上的高低→`rank-bars` | `kickerEn`(眉题英文)、`kickerZh`(眉题中文)、`title`(标题(*词* 强调))、`axes`(维度名(\| 分隔,3–10 个))、`nameA`(主对象名)、`valuesA`(主对象各维度分(\| 分隔))、`nameB`(对比对象名(空 = 不对比))、`valuesB`(对比对象各维度分(\| 分隔))、`max`(满分)、`times`(卡点秒:主对象长出 \| 对比叠上 \| 差距轴闪) |
| `slope-rank` | half 人下沉 | 斜率排名 · 左列按「之前」名次逐个落位,连线平着拉到右列;到卡点右端带弹性甩到新名次,线就此交叉换位,涨的染绿跌的染红、名次变化徽章弹出;最后聚焦名次变化最大(或指定)的那条,其余压暗 | 「一年过去,排名整个洗牌了」;「原来垫底的,现在冲到了第二」；两列名次用连线连起来,到卡点线交叉换位、涨绿跌红并标升降几名,2–8 条,自动聚焦名次变化最大的;只看某一时刻的高低排名→`rank-bars` | `kickerEn`(眉题英文)、`kickerZh`(眉题中文)、`title`(标题(*词* 强调))、`leftLabel`(左列名)、`rightLabel`(右列名)、`rows`(条目(名称:前值:后值,\| 分隔,2–8 条))、`unit`(单位)、`focus`(聚焦条目名(空 = 名次变化最大的))、`times`(卡点秒:左列落位 \| 名次换位 \| 聚焦) |
| `treemap-cut` | half 人下沉 | 矩形树图 · 先是一整块(右上角合计数滚到位),一道亮刀按面积比例划过去切成两半,两半带弹性分开、各自染色;一刀接一刀切到每块面积 = 占比;最后最大那块朝镜头抬起(放大+投影+描边),其余压暗后退 | 「钱都花在哪了,一刀刀切开看」;「光这一项就占了快四成」；一整块被亮刀按面积一刀刀切成各类占比,最后最大块抬起,2–10 块;占比只有 2–5 类、想要环形→`donut-split` | `kickerEn`(眉题英文)、`kickerZh`(眉题中文)、`title`(标题(*词* 强调))、`items`(条目(名称:数量,\| 分隔,2–10 块))、`unit`(单位)、`times`(卡点秒:第一刀 \| 推近最大块) |
| `candle-ticker` | half 人下沉 | K 线 · 蜡烛一根根长出(影线先上下探出、实体再从开盘价弹到收盘价),纵轴随新高新低实时撑开、刻度滚动;价格游标虚线 + 右侧价签跟着当前那根跳;关键日蜡烛落定时旗杆升起、旗面弹开;收尾标出最高最低,右上角弹出区间涨跌 | 「这一个月的走势,一根根给你看」;「就是这一天,消息一出直接拉了一根大阳线」；填真实开高低收,蜡烛逐根长出、价签跟着跳,关键日插旗,收尾标最高最低和区间涨跌,2–40 根,可选红涨绿跌/绿涨红跌;只有一串收盘数、讲涨势→`growth-curve` | `kickerEn`(眉题英文)、`kickerZh`(眉题中文)、`title`(标题(*词* 强调))、`bars`(K 线(一行一根:标签:开:高:低:收,2–40 根))、`flags`(关键日(第几根:旗子文字,\| 分隔))、`prefix`(价格前缀(如 ¥ $))、`colorRule`(涨跌配色)、`times`(卡点秒:开始长出 \| 收尾结论(蜡烛在两者之间铺开)) |
| `line-story` | half 人下沉 | 事件折线 · 近景镜头跟着笔头沿折线追(笔头带实时数值),每到一个事件点在念到的那一刻刹停、引线弹出注释卡(编号 + 事件 + 当点数值);笔头离开后注释收成编号圆钉;最后镜头拉远看全貌,事件图例在下方排开。和增长曲线的区别:这张讲「线上发生了什么」 | 「这条线每一次拐弯,背后都有一件事」;「就在这里,它掉头往下走了」；镜头沿折线追,到念事件的那一秒刹停弹注释,最后拉远看全貌,2–24 个点、最多 6 个事件;只讲一路增长、没有事件→`growth-curve` | `kickerEn`(眉题英文)、`kickerZh`(眉题中文)、`title`(标题(*词* 强调))、`points`(数据点(一行一个:标签:数值,2–24 个))、`events`(事件(第几个点:事件文字,\| 分隔,最多 6 个))、`unit`(单位)、`times`(卡点秒:开始画线 \| 拉远看全貌)、`eventTimes`(每个事件念到的秒(\| 分隔,镜头这一刻停到那个点)) |
| `pareto-split` | half 人下沉 | 帕累托 · 柱子按原顺序冒出、再弹簧滑成降序;累计占比曲线经过每根柱子右上角画过去(笔头带实时百分比);到卡点 80%(可改)阈值线从右轴扫进来、撞上曲线后垂直落下一刀切开,左边「关键少数」柱子点亮抬起、其余压暗,底部给出「前 K/N 项 → 贡献 X%」 | 「八成的结果,其实来自两成的项目」;「真正要抓的,就是前面这三项」；条目顺序随意,卡里自动降序,累计线过阈值处一刀切开、点亮关键少数,阈值可改(默认 80%),3–12 项;只看各项占比构成→`donut-split` | `kickerEn`(眉题英文)、`kickerZh`(眉题中文)、`title`(标题(*词* 强调))、`items`(条目(一行一项:名称:数值,3–12 项,顺序随意))、`unit`(单位)、`threshold`(累计阈值(%))、`times`(卡点秒:柱子长出 \| 累计线画出 \| 阈值线扫过) |
| `rose-bloom` | half 人下沉 | 南丁格尔玫瑰 · 花瓣从正上方的花苞一片片顺时针转出去、半径带弹性长到位(半径按数值开方,面积诚实),整朵花边开边转一点后落定,标签在瓣尖外浮出;到卡点最大(或指定)的一瓣外推发光、其余压暗,花心滚出它的占比 | 「每一块各占多少,像花一样开出来」;「开得最大的这一瓣,就是七月」；花瓣按真实数值开方定半径,一片片绽开,最后聚焦最大或指定那瓣、花心给占比,3–12 项,适合月份/方位这类成圈的类别;只有两三项、讲构成→`donut-split` | `kickerEn`(眉题英文)、`kickerZh`(眉题中文)、`title`(标题(*词* 强调))、`items`(条目(一行一项:名称:数值,3–12 项))、`unit`(单位)、`focus`(聚焦条目名(空 = 最大的))、`times`(卡点秒:开始绽开 \| 聚焦) |
| `stream-river` | half 人下沉 | 河流图 · 各层按真实数值叠成一条河(中心对齐),河水带着一道会晃的水线从左往右涌进来,水面反光斜带一直慢慢漂;到卡点,一道浪头沿主流(占比涨得最多或指定的那层)从左推到右、把别的层挤开,主流染成强调色描边发亮,其余压暗;底部写出主流占比从头到尾的变化 | 「这半年,此消彼长的趋势一眼看清」;「原来不起眼的这一块,最后成了主流」；每层填各时间点真实数值,2–6 层、3–12 个时间点,浪头沿占比涨得最多(或指定)的那层推过去,底部写出占比变化;只看两个时间点的名次变化→`slope-rank` | `kickerEn`(眉题英文)、`kickerZh`(眉题中文)、`title`(标题(*词* 强调))、`steps`(时间点(\| 分隔,3–12 个))、`layers`(各层(名称:各时间点数值,\| 分隔,2–6 层))、`unit`(单位)、`focus`(主流层名(空 = 占比涨得最多的))、`times`(卡点秒:河水涌入 \| 主流鼓起) |
| `bubble-pack` | half 人下沉 | 气泡体量 · 一组泡泡从中心往外一圈圈弹出来挤在一起(面积 = 数值),一直轻轻浮动;最大那个开场先缩着、看着不起眼,到卡点先往里一收再猛地撑到真实大小,周围泡泡被一圈圈顶开、沿受力方向压扁再回弹;最后最大泡亮环发光写出占比,其余压暗 | 「这几块放在一起,谁的体量最大一眼看出来」;「最大的这一块,一个顶别人好几个」；面积按数值(半径开方)、挤压布局是确定性的,最大泡开场缩着、卡点撑开挤走别的,2–12 个;要看层层切分的构成→`treemap-cut` | `kickerEn`(眉题英文)、`kickerZh`(眉题中文)、`title`(标题(*词* 强调))、`items`(泡泡(名称:数值,\| 分隔,2–12 个))、`unit`(单位)、`times`(卡点秒:泡泡冒出 \| 最大泡泡撑开) |
| `table-sort` | half 人下沉 | 数据表 · 表头先亮,一道亮刷子逐行刷过去把每行写出来、数字滚到位;卡点前光标滑到排序列表头,卡点一按 —— 表头一沉一弹、箭头转进来、整列亮起光带,各行按这一列重新排位:往上走的行抬起带投影从前面越过,往下走的从后面让开,左边名次槽不动;最后目标行(指定或第一名)亮底色、侧边条弹出、排序值一跳,其余压暗 | 「换个指标一排,名次全变了」;「按这一列排下来,第一名是它」；表头加多行多列真实数据(最多 5 列、2–8 行),可指定排序列、方向和高亮行,数字带单位符号也能排;只有一列数据讲名次→`rank-bars` | `kickerEn`(眉题英文)、`kickerZh`(眉题中文)、`title`(标题(*词* 强调))、`header`(表头(\| 分隔,第一列是名称,最多 5 列))、`rows`(数据行(名称:各列值,\| 分隔,2–8 行))、`sortCol`(排序列(列名,或第几列数字))、`sortDir`(排序方向)、`highlight`(高亮行名(空 = 排完后的第一名))、`times`(卡点秒:逐行刷入 \| 点表头排序 \| 高亮目标行) |
| `growth-bars` | half 人下沉 | 前后两柱 + 涨幅 · 一根灰柱「之前」、一根强调色柱「之后」长上去,数字跟着滚;两柱之间虚线弧箭头 + 贴纸「翻了一倍多」;右边一列要点胶囊依次亮起,最后一颗用强调色 —— 讲一个比例前后变了多少、多出来的花在哪 | 「从 10% 涨到了 22%,翻了一倍多」;「多出来的时间都花在了管 AI、搭工具、做判断上」；两柱前后对比 + 涨幅贴纸,可带一列要点讲多出来的花在哪,times 踩两个数字、pointTimes 踩每个要点;多个类别排名→`rank-bars` | `title`(标题(*词* 强调色))、`note`(标题下小字(空 = 不要))、`aLabel`(前柱名)、`aValue`(前柱数值)、`bLabel`(后柱名)、`bValue`(后柱数值)、`unit`(数字后缀)、`sticker`(涨幅贴纸(空 = 不要))、`pointsTitle`(要点小标题(空 = 不要))、`points`(要点(\| 分隔,最多 5 条,写成「主字:补一句」;空 = 只要柱子))、`times`(卡点秒:前柱\|后柱\|贴纸)、`pointTimes`(要点亮起秒(\| 分隔)) |

### 对比取舍(两个东西对撞/否定一个立一个)
| kind | 用途 | 触发条件 | 关键 params |
|---|---|---|---|
| `compare-split` | still 不让 | 双条对比 | 「原来是30,现在是3」;「这项是另一项的两倍」；双条对比同口径值,彩色强调项对灰色参照项 | `title`、`aLabel`/`aValue`(强调)、`bLabel`/`bValue`(对照)、`suffix`、`side`、`note`(说明小字(精修版))、`ratioTag`(倍数标记(精修版)) |
| `compare-bars` | half 人下沉 | 派与不派 · 反例/正例徽标卡 + 一长一短量级条 | 「同样的任务,派人和不派人差多少」;「换一种做法,工作量就少一大截」；两侧说明加量级条,数据口径一致 | `theme`(底色(此卡独立生效))、`position`(落位)、`kicker`(眉题(EN 等宽))、`title`(标题(\\n 分行,*星号*=强调色))、`cardBad`(反例卡(徽标~标题~正文))、`cardGood`(正例卡(徽标~标题~正文))、`barALabel`(条A名目(红长条))、`barAVal`(条A数值)、`barAPct`(条A长度(%))、`barBLabel`(条B名目(绿短条))、`barBVal`(条B数值)、`barBPct`(条B长度(%))、`barNote`(条B结论(绿))、`times`(5 拍秒数(标题\|反例\|正例\|条A\|条B))、`accent`(强调色(眉题/标题))、`barHead`(量级条表头(精修版,可空))、`barUnit`(量级条单位(精修版,可空)) |
| `compare-wipe` | half 人下沉 | 前后对比滑块 · 分割线扫过揭开「之后」,停在中间对照 | 「修图前是这样,修完是这样」;「同一张图,左边是原图右边是 AI 出的」;「改版前后放一起看」；两张真素材(图或视频)叠在同一个画框里,分割线从右扫到左揭开「之后」,再回停中间对照,扫的时刻卡在「之后/现在」开口处;比数值→`compare-split`,两个概念二选一→`versus-card`,旧说法划掉→`strike-flip` | `theme`(底色(此卡独立生效))、`side`(落位)、`beforeSrc`(「之前」图片/视频)、`afterSrc`(「之后」图片/视频)、`beforeLabel`(「之前」标签)、`afterLabel`(「之后」标签)、`showLabels`(显示标签)、`aspect`(画框比例)、`width`(画框宽度)、`holdAt`(最后停在)、`delayMs`(开始扫的时间)、`sweepMs`(扫描时长)、`accent`(占位色(没填「之后」素材时)) |
| `versus-card` | still 不让 | VS 对比卡 | 「主动做还是被动等」;「这两个方案到底选哪个」；二选一对照,可标赢家,不伪造比例 | `aKicker`/`aTitle`/`aSub`、`bKicker`/`bTitle`/`bSub`、`winner`(a/b/none) |
| `win-lose` | still 不让 | 胜负对比,层级即观点 | 「我最后选了A,放弃B」;「这次留下质量,舍掉速度」；大小层级表现取舍,别冒充数值比较 | `winName`/`winNote`/`winTag`、`loseName`/`loseNote`/`loseTag`、`position` |
| `fit-split` | full 人缩小窗 | 各擅所长 · 左右两栏各演自己擅长的:左边情绪/抽象(脸变笑·心跳·色团),右边逻辑/准确(流程图·对比柱·准星锁定) | 「A 适合讲情绪和抽象,B 讲逻辑更准确」;「各有各擅长的,别混着用」；左右两栏各演自己擅长的东西(左:脸变笑·心跳·色团绕转;右:流程图连线·对比柱·准星锁定),times 5 拍对台词;只比两个数值→`compare-split`,二选一→`versus-card`,独占两侧不叠其他卡 | `theme`(底色(此卡独立生效))、`leftName`(左栏标题)、`leftTag1`(左标签 1(配心跳/表情))、`leftTag2`(左标签 2(配抽象色团))、`rightName`(右栏标题)、`rightTag1`(右标签 1(配流程图))、`rightTag2`(右标签 2(配对比柱))、`rightTag3`(右标签 3(实心))、`rightGoal`(准星锁定时的结论)、`times`(卡点秒:左标题\|左演示\|右标题+演示\|右标签3\|准星锁定)、`accent`(强调色)、`leftMotif`/`rightMotif`(左/右卡示意图(新动效):wave 波浪 / flowbars 流程+柱子 / flow 流程 / bars 柱子 / grid 格子 / none 不画)、`eyebrow`(顶部眉题(新动效,空=不显示))、`kicker`(卡角小字(新动效,空=不显示)) |
| `triple-verdict` | still 不让 | 三项对比 · 速度赛跑 / 成本堆币 / 能力对齐,念到才亮,倍数差距看得见 | 「快10到50倍,便宜100多倍,能力接近」;「速度、成本、效果三样一起比」；三行各演一种对比,times 六拍踩「快」「50」「便宜」「100」「能力」「接近」;只比一个数→`cost-cut`/`drop-arrow` | `theme`(底色(此卡独立生效))、`position`(落位)、`kicker`(来源行(EN))、`kickerZh`(来源行中文小注)、`aName`(主角名)、`bName`(对照名)、`speedLo`(速度倍数 · 下限)、`speedHi`(速度倍数 · 上限)、`costHi`(成本倍数)、`times`(卡点秒:开跑\|下限倍数\|滚到上限\|成本\|成本滚满\|能力\|≈ 砸下(\| 分隔))、`accent`(强调色)、`rowNames`(精修版 · 三行行名(\| 分隔,某段留空就不显示那一行))、`rowSuffix`(精修版 · 数字后的小字(第1行\|第2行\|第3行,留空不显示))、`rowNotes`(精修版 · 第1、2行色条旁的小注(\| 分隔,留空不显示))、`nearRatio`(精修版 · 第3行主角条停在几成(越接近 1 差距越小)) |
| `cost-cut` | half 人下沉 | 成本压缩条 · 两条对比压到最短 + 结论巨字 | 「原来三天,现在三分钟」;「同样的活,耗时压到了十分之一」；旧条→新短条→结论,分别卡点 | `theme`(底色(此卡独立生效))、`kicker`(眉题(EN))、`kickerZh`(眉题中文)、`oldZh`(旧做法·中文)、`oldEn`(旧做法·EN)、`oldPct`(旧做法·条长)、`oldNote`(旧做法·条尾小注)、`newZh`(新做法·中文)、`newEn`(新做法·EN)、`newPct`(新做法·条长)、`newNote`(新做法·条尾小注)、`newIcon`(新做法·图标(矢量名))、`punch`(结论巨字)、`punchEn`(结论 EN 小字)、`oldAt`(旧条画出(s))、`newAt`(新条画出(s))、`punchAt`(巨字砸下(s))、`arrow`(两条之间的压缩箭头)、`accent`(强调色) |
| `cost-collapse` | half 人下沉 | 成本坍缩 · 一堆表盘缩掉 + 一柱币矮下去,卡点一起塌 | 「时间和成本一下子掉下来」;「原来要跑十趟,现在一趟」；表盘缩掉+币柱矮下,靠数量和高度演量级下降,不写百分数;两个具名值对比→`cost-cut`,单值降幅→`drop-arrow` | `theme`(底色(此卡独立生效))、`position`(落位)、`kicker`(眉题(英文等宽))、`kickerZh`(眉题中文小注)、`aZh`(左组(表盘)名目)、`aEn`(左组 EN 小字)、`bZh`(右组(币柱)名目)、`bEn`(右组 EN 小字)、`count`(每组几件)、`keepPct`(塌完还剩)、`dropAt`(一起塌下去的秒(卡点))、`punch`(结论巨字(可空))、`punchEn`(结论 EN 小字)、`punchAt`(巨字砸下的秒(卡点))、`accent`(强调色)、`aShape`(左组图形(精修版))、`bShape`(右组图形(精修版)) |
| `before-after-lanes` | full 人缩小窗 | 双轨对照 · 上轨一个人扛整条、下轨拆段分工,同一根胶片条演问题和解法 | 「以前是一个人从头扛到尾」;「现在拆成几段分工去做」；同一件事的旧做法 vs 新做法,两条时间轴上下并排逐段推进,重点在"同一根条子被拆开";纯左右两块对撞→`compare-split`,一句话被推翻→`flip-reel` | `theme`(底色(此卡独立生效))、`position`(落位)、`beforeEn`(上轨 EN 小标)、`beforeZh`(上轨中文小标)、`afterEn`(下轨 EN 小标)、`afterZh`(下轨中文小标)、`beforeTags`(上轨四个问题(\| 分隔))、`afterTags`(下轨四个解法(\| 分隔))、`stampBefore`(上轨盖章(整条重来那拍))、`stampAfter`(下轨盖章(只重做那拍))、`segments`(下轨拆成几段)、`redoIndex`(只重做第几段)、`beforeX`(上轨横移(也可直接在画布上拖上轨))、`beforeY`(上轨纵移)、`afterX`(下轨横移(也可直接在画布上拖下轨))、`afterY`(下轨纵移)、`times`(15 拍卡点(\| 分隔):上轨 扛整条/时长靠猜/弹对不上/起雾/闪红/清零重画 · 下轨 出场/切段/工人领段/吸附刻度/弹卡点/上下文框/弹上下文/某段闪红/只重画那段)、`accent`(强调色(下轨)) |
| `rule-card` | half 人下沉 | 大绿勾主张 + 划掉的红禁区 | 「我只坚持这一件事」;「这几种做法绝对不碰」；一项主张加禁止项,不是完成清单 | `text`(2-6字)、`subEn`、`bans`(`\|`分隔)、`stepMs`(卡点)、`position`、`demos`(禁区小样本(\| 分隔:blob 蓝紫渐变 / text 渐变字 / cards 卡片堆;精修版下也可填图标名/emoji/图片地址;空=不放)) |
| `aim-hit` | half 人下沉 | 指哪打哪 · 准星逐个命中候选项,命中即点亮,末尾砸结论 | 「你指哪它改哪」;「想换颜色换颜色,想换字体换字体」；准星滑过候选逐个命中点亮,末尾砸结论,演「你是指挥者」;并列列举→`chip-cluster`,二选一→`versus-card` | `theme`(底色(此卡独立生效))、`position`(落位)、`kicker`(眉题(英文等宽))、`kickerZh`(眉题中文小注)、`items`(候选项(一行一条:文字\|图标名))、`hitAt`(第一击命中秒(卡点))、`stepMs`(每一击的间隔)、`punch`(结论巨字(可空))、`punchEn`(结论 EN 小字)、`punchAt`(巨字砸下秒(卡点))、`accent`(强调色)、`punchHi`(结论里标强调色的字(精修版,空=标前一半))、`showNums`(行尾编号和扫描读数(精修版))、`boardW`(卡片宽度(精修版,0=自动)) |

### 反转·痛点
| kind | 用途 | 触发条件 | 关键 params |
|---|---|---|---|
| `strike-flip` | half 人下沉 | 反转打脸卡 | 「你以为是A,其实是B」;「不是这个,也不是那个,而是它」；最多划掉3条,否定时刻对台词 | `aText`/`aText2`/`aText3`(被划掉的常识,2/3 可空)、`bText`(砸出的真相)、`strikeAtMs`(第 1 条划线时刻)、`strikeStepMs`(逐条划线间隔,按 SRT 推算)、`position`、`motion`(动法:line 红线划掉·默认 / scribble 乱涂抹掉 / push 真相顶上来 / slam 真相砸下来) |
| `flip-reel` | half 人下沉 | 翻牌老虎机 · 常识在转轮窗里被盖 ✗ 滚走,最后猛转两圈砸停在真相上(和 strike-flip 同参数,改 kind 可互换) | 「你以为是A,其实是B」;「不是这个,也不是那个,而是它」；strike-flip 换形版(同参数改 kind 即换):常识在转轮窗里盖 ✗ 滚走,真相那拍猛转两圈砸停,像开奖;最多 3 句,bAt 踩真相开口;连着几期用过 strike-flip 时换它 | `theme`(底色(此卡独立生效))、`position`(落位)、`aText`(被否定的话 1(常识))、`aText2`(被否定的话 2(可空))、`aText3`(被否定的话 3(可空))、`bText`(停在的真相)、`bImg`(真相放图(如自家 logo;填了就用图))、`bImgW`(图宽)、`times`(每句出现秒(\| 分隔,踩台词开口;空 = 依次冒出))、`strikeTimes`(每句盖 ✗ 的秒(\| 分隔;空 = 按下面两个均匀推))、`bAt`(停上真相的秒(0 = 最后一句盖章 0.62s 后;提前约 0.5s 起转))、`strikeAtMs`(第 1 句何时盖章(没填 strikeTimes 时用))、`strikeStepMs`(逐句盖章间隔(没填 strikeTimes 时用))、`accent`(真相颜色)、`midLabel`(中间小标签(醒目精修版用;空 = 不显示))、`bKey`(真相里标色的词(多个用 \| 分隔,如 动效\|语义呈现;空 = 自动挑;醒目精修版用)) |
| `flip-knock` | half 人下沉 | 撞飞卡 · 常识被否定后泄气耷拉,真相拖着速度线从右侧撞进来把它们撞飞(和 strike-flip 同参数,改 kind 可互换) | 「大家都以为是A——错,是B」;「真正决定的不是这个,是它」；strike-flip 换形版(同参数改 kind 即换):常识泄气耷拉,真相拖速度线从右侧撞飞它们,冲击感最强,适合情绪重锤;bAt 踩重音 | `theme`(底色(此卡独立生效))、`position`(落位)、`aText`(被撞飞的话 1(常识))、`aText2`(被撞飞的话 2(可空))、`aText3`(被撞飞的话 3(可空))、`bText`(撞进来的真相)、`bImg`(真相放图(如自家 logo;填了就用图))、`bImgW`(图宽)、`times`(每句出现秒(\| 分隔,踩台词开口;空 = 依次冒出))、`strikeTimes`(每句泄气打 ✗ 的秒(\| 分隔;空 = 按下面两个均匀推))、`bAt`(撞上的秒(0 = 最后一句打 ✗ 0.62s 后))、`strikeAtMs`(第 1 句何时打 ✗(没填 strikeTimes 时用))、`strikeStepMs`(逐句打 ✗ 间隔(没填 strikeTimes 时用))、`accent`(真相颜色)、`eyebrow`(眉题小字(醒目精修版用;空 = 不显示))、`tag`(否定小章(醒目精修版用;空 = 不盖章)) |
| `icon-veto` | half 人下沉 | 图标打叉:图标徽章+概念文字先立起来,红✗划过整体(末班车?✗式图形化否定) | 「并不存在所谓的末班车」;「这不是让模型突然变聪明」;「听不懂也没关系,先点运行试试」；veto 先立图标概念再打叉,否定时刻卡点;try-first 有疑问的小人点击开始 | `mode`(动作模式:veto 概念打叉 / **try-first 有疑问也能开始**)、`pressAt`(点击开始秒,try-first)、`icon`(矢量图标名:train/rocket/clock…)、`text`(概念文字)、`vetoAt`(打叉时刻=否定句开口那一刻,卡点)、`accent`(徽章色,✗固定红)、`position`、`motion`(打叉动法,只对概念打叉模式:draw 描出✗·默认 / shake 摇头驳回 / stamp 盖章 / collapse 泄气塌下)、`vetoTag`(打叉时的红角标字(精修版用,留空不显示)) |
| `pain-cross` | half 人下沉 | 痛点打叉 · 痛点逐条立起来,大红 ✗ 一笔勾销,下方长出方案 | 「又慢又贵还老出错,所以我做了这个」;「这三个问题一次解决」；痛点逐条立起→出齐后红✗勾销→方案从下长出,三拍分别卡点;只列痛点→`pain-points`,只否定一个概念→`icon-veto` | `theme`(底色(此卡独立生效))、`position`(落位)、`kicker`(眉题(英文等宽))、`kickerZh`(眉题中文小注)、`pains`(痛点(一行一条:文字\|图标名))、`times`(每条出现秒(\| 分隔,踩台词开口))、`crossAt`(大红 ✗ 划下的秒(等痛点出齐))、`solveZh`(方案中文(空 = 不要方案条))、`solveEn`(方案 EN 小字)、`solveIcon`(方案图标(矢量名))、`solveAt`(方案长出来的秒(卡点))、`accent`(强调色(方案条;✗ 固定红)) |
| `pain-shatter` | half 人下沉 | 痛点碎裂 · 痛点一块块砸下来越摞越抖,一刀劈开碎落,方案砸进空位(和 pain-cross 同参数,改 kind 可互换) | 「又慢又贵还老出错,所以我做了这个」;「这几个坑一刀全解决」；pain-cross 换形版(同参数改 kind 即换):痛点一块块砸下越摞越抖→一刀劈碎→方案砸进空位,力量感强;3-5 条 | `theme`(底色(此卡独立生效))、`position`(落位)、`kicker`(眉题(英文等宽))、`kickerZh`(眉题中文小注)、`pains`(痛点(一行一条:文字\|图标名))、`times`(每块砸下的秒(\| 分隔,踩台词开口))、`crossAt`(一刀劈开的秒(等痛点出齐))、`solveZh`(方案中文(空 = 不要方案条))、`solveEn`(方案 EN 小字)、`solveIcon`(方案图标(矢量名))、`solveAt`(方案砸进来的秒(卡点))、`accent`(强调色(方案条;刀光和痛点固定红))、`painNum`(痛点编号 01/02(精修版)) |
| `pain-vortex` | half 人下沉 | 痛点漩涡 · 痛点绕着核心越转越急,一口吸进去炸开,方案化成安静公转的徽章(和 pain-cross 同参数,改 kind 可互换) | 「问题缠成一团乱麻,直到用了它」;「这几件事搅在一起,一次收住」；pain-cross 换形版(同参数改 kind 即换):痛点绕红核越转越急→吸入炸开→方案化成有序公转的徽章,演「乱→有序」;3-4 条、每条 ≤6 字最好看 | `theme`(底色(此卡独立生效))、`position`(落位)、`kicker`(眉题(英文等宽,空 = 不显示))、`kickerZh`(眉题中文小注(空 = 不显示))、`pains`(痛点(一行一条:文字\|图标名))、`times`(每条飞进轨道的秒(\| 分隔,踩台词开口))、`crossAt`(开始吸入核心的秒(等痛点出齐;吸完 0.7s 炸开))、`solveZh`(方案中文(空 = 不要方案))、`solveEn`(方案 EN 小字)、`solveIcon`(方案图标(矢量名))、`solveAt`(方案徽章长出的秒(卡点))、`vortexColor`(漩涡颜色(痛点/轨道/核心/炸开))、`accent`(强调色(方案徽章)) |
| `pain-points` | half 人下沉 | 痛点清单卡 | 「又慢,又贵,还经常出错」;「这些问题叠起来就很难继续了」；问题逐条累积加后果 | `kicker`(设问)、`pains`(`\|`分隔)、`result`(后果)、`stepMs`(每条间隔,按SRT算)、`mark`/`resAccent`(alert/lav/pink)、`position`(left/right) |
| `audience-stay` | full 人缩小窗 | 留住观众 · 只有干货观众一个个划走,加料滑进来观众蹦回来,料一抽走全走光、红章砸下 | 「光有干货不够,还得有 B-roll 留住观众」;「内容再好,没人看完也白搭」；画框里只有干货时观众一个个划走,加料(可填真 B-roll 视频)滑进来观众蹦回来,料抽走全走光+红章,times 三拍;讲具体留存数字→`stat-proof`/`growth-curve` | `theme`(底色(此卡独立生效))、`position`(落位)、`base`(画框里原本的内容)、`add`(加进来的那层)、`addSrc`(加料画面(图/视频路径))、`stayZh`(留住时亮出的一句)、`failZh`(抽走后的红章)、`viewers`(观众人数)、`times`(卡点秒:观众划走\|加料回来\|抽走全走)、`accent`(强调色)、`figure`(示意图(新动效):people 观众 / dot 圆点 / grid 方格)、`topZh`(顶栏小标题(新动效,空=不显示))、`countZh`(计数前的字(新动效))、`leaveZh`(流失时的说明(新动效))、`askZh`(流失时的问句(新动效,默认跟着内容走)) |

### 步骤流程(有先后顺序的过程)
| kind | 用途 | 触发条件 | 关键 params |
|---|---|---|---|
| `step-timeline` | half 人下沉 | 竖排章节卡 | 「整个教程分成这几个部分」;「我们现在讲到第三步了」；章节大纲与当前进度,不是物料移动 | `title`(`*关键词*`)、`steps`(`\|`分隔)、`revealed`(讲到第几章)、`position`(left/right)、`tagZh`(眉标小字(新动效,空=不显示))、`nowZh`(当前章标签(新动效,空=不显示)) |
| `stepper-flow` | still 不让 | 步骤指示 | 「先准备,再执行,最后验证」;「现在进入下一步」；编号节点与注水线推进,不是分工或物料处理 | `steps`(`\|`分隔)、`stepMs`、`loop`、`position`(center/top/bottom) |
| `checklist` | half 人下沉 | 步骤打勾 | 「先检查有没有交付,再检查规格」;「这几项都完成就可以继续了」；逐项打勾,核对固定间隔能否跟口播 | `title`、`items`(`\|`分隔)、`checked`(已完成数)、`stepMs`(每项间隔,按SRT算)、`position`(left/right)、`kicker`(左上小标签(精修版用,空=不显示)) |
| `action-band` | half 人下沉 | 动作卡组 · 编号白卡×N + 红绿灯分级色带 | 「这几件事按优先级依次做」;「风险高的先停,安全的继续」；2-4动作配分级色带 | `theme`(底色(此卡独立生效))、`position`(落位)、`kicker`(眉题(EN 等宽))、`title`(标题(\\n 分行,*星号*=强调色))、`badge`(徽标前缀(自动编号))、`cards`(动作卡(标题~正文,\| 分隔,*星号*=加粗))、`band`(色带(文字 宽度 颜色,\| 分隔,可用 var(--hud-*)))、`bandCaption`(色带说明)、`foot`(底注(*星号*=加粗))、`times`(5 拍秒数(标题\|卡组\|色带\|说明\|底注))、`accent`(强调色(眉题/徽标)) |
| `step-climb` | full 人缩小窗 | 拆开爬上去 · 一整条被刀光劈成台阶,小白一级级蹦上顶欢呼,结论印章砸下 | 「我把过程拆给你看」;「新手也能快速上手」;「拆成几步,一步步就上去了」；整条被刀光劈成 2-6 级台阶,小人一级级蹦上顶欢呼、结论印章砸下,两拍 times(劈开/开始爬);要列出每一步具体内容→`timeline-h`/`stepper-flow` | `theme`(底色(此卡独立生效))、`position`(落位)、`whole`(整条上的字(被拆的那件事))、`kicker`(眉题(劈开时亮出,可空))、`steps`(拆成几级)、`who`(小人头顶标签)、`goal`(登顶结论)、`goalEn`(结论 EN 小字)、`times`(卡点秒:横条出现并劈开\|小人开始爬)、`accent`(强调色)、`kickerEn`(眉题下英文小字(新动效,空=不显示)) |
| `timeline-h` | still 不让 | 时间线(横/竖两种方向) | 「周一开始做,周三上线,周五复盘」;「这件事前后经历了三个节点」；日期事件时间线,不是操作流程。**竖排**(`dir:"v"` + `position` left/right):人在画面中间、要靠一侧长时间陪跑,或节点多于 4 个 / 每个节点副标较长、横排挤不下时用;竖版画幅也优先竖排 | `kicker`、`stops`(`日期,标题,副标`用`\|`分隔)、`dir`(h 横 / v 竖)、`position`(横排 top/bottom,竖排 left/right)、`times` |
| `flow-chart` | full 人缩小窗 | 自绘流程图 | 「需求先经过规划,再交给执行」;「做完还要走验证这一步」；节点连接说明步骤关系,不声称能演真实拆分分发 | `title`、`nodes`(`\|`分隔)、`stepMs`(每节点间隔,按SRT算)、`position`(left/right/center) |
| `clip-flow` | still 不让 | 素材流水线 · 传送带进机器/拖拽入库/扫描选中,全程连续动画 | 「素材进来,处理完变成片子」;「只重跑第三段,别的一个像素不动」;「每句字幕对应哪个镜头」；conveyor/drop/pick/rerun/paired/sameout 分别演处理/入库/挑选/局部重做回位/字幕镜头双轨/不同的料出同一张卡;sameout 配「不管丢进去什么,出来都是同一个效果」「换什么素材都是这个味」,stampAt 踩结论词;抽象步骤用 `flow-chart` 或 `stepper-flow` | `mode`(模式:conveyor 传送带/drop 拖拽入库/pick 扫描选中/**rerun 局部重做后原位替换**/**paired 字幕与镜头双轨**/**sameout 同款出厂:不同的料进机器,出来同一张卡 + 结论章**)、`items`(素材块(emoji 或「emoji 标签」,\| 分隔))、`label`(机器 / 落袋区 / 素材库名)、`inLabel`(入料小标(conveyor))、`outLabel`(产出小标(conveyor/pick))、`times`(卡点秒(drop=落袋 / pick=扫描\|飞出 / rerun=选中\|重做\|回位完成))、`periodSec`(节奏周期)、`picks`(选中的格序号(pick,\| 分隔))、`rerunIndex`(重做第几段(rerun,从 1 开始))、`trackDurations`(双轨各段秒数(\|分隔))、`zoneIcon`(落袋区 App 图标(drop,图路径,空=虚线袋))、`hubX`(图标中枢距离(feed 版,越小越近))、`theme`(底色)、`position`(落位)、`accent`(强调色)、`countLabel`(计数前缀(精修版·双轨,空=只显示数字))、`barStyle`(产出条样式(精修版·双轨))、`outSrc`(出货卡画面(sameout,图/视频))、`stampText`(结论章(sameout,空=不盖))、`stampAt`(结论章盖下(sameout,卡点))、`flowX`/`flowY`(传送带位移(sameout))、`trayX`/`trayY`(出货台位移(sameout)) |

### 机制演示
| kind | 用途 | 触发条件 | 关键 params |
|---|---|---|---|
| `hand-off` | half 人下沉 | 交给它 · 一张卡沿弧线飞进接手方,接手方亮一圈冒出「✓ 做好了」 | 「交给AI来做」;「这件事丢给它就行」;一张卡沿弧线飞进接手方,冒出一句结果,讲交接;times 踩「交给」和「做」 | `theme`(底色(此卡独立生效))、`position`(落位)、`item`(交出去的卡上写什么)、`itemIcon`(卡上图标(矢量名,空=无))、`target`(接手方)、`targetIcon`(接手方图标(矢量名))、`done`(做完冒出的一句)、`times`(卡点秒:起飞\|做好(\| 分隔))、`accent`(强调色)、`waitText`(接手方等着时的小字(精修版,空=不显示))、`gotText`(接住后翻成的小字(精修版,空=不显示)) |
| `reuse-slots` | half 人下沉 | 拖上去就用 · 一张卡盖章后复制飞进一格格视频,每格亮起打勾 | 「做一次,以后每条拖上去就用」;「下一条下下条直接用」;一张卡盖章后复制飞进一格格视频,讲复用;times 踩「你的」和每个「下一条」 | `theme`(底色(此卡独立生效))、`position`(落位)、`item`(卡上写什么)、`itemIcon`(卡上图标(矢量名,空=无))、`badge`(盖在卡上的章(空=不盖))、`slots`(视频格子标签(\| 分隔))、`times`(卡点秒:盖章\|第1格\|第2格\|…(\| 分隔))、`accent`(强调色)、`kicker`(标题上方的小字(精修版,空=不显示))、`verdict`(结论大章(精修版,格子下方盖章,空=不盖))、`verdictAt`(结论章盖下(精修版,卡点))、`slotIcons`(格子图标(精修版,| 分隔,和格子一一对应;填图片路径,空=播放三角)) |
| `library-fill` | half 人下沉 | 攒成库 · 空格子库里卡片一张张飞进来越攒越快,计数跳满后整库亮起 | 「一张一张攒成你自己的库」;「越攒越多」;卡片一张张飞进空格越攒越快,计数跳满,讲积累;times 踩第一张和「库」 | `theme`(底色(此卡独立生效))、`position`(落位)、`title`(库的名字)、`items`(卡片(「图标名 标签」,\| 分隔))、`cols`(每行几格)、`times`(卡点秒:第一张\|最后一张(\| 分隔))、`accent`(强调色) |
| `track-collapse` | half 人下沉 | 轨道坍缩 · 剪辑轨道和关键帧忙成一团,被挤扁迸飞,啪地收成一张发光的动效卡 | 「那一大堆操作,说到底就是一个X」;「你以为要做很多步,其实就一件事」;轨道和关键帧被挤扁收成一张卡,讲化繁为简;times 踩「说到底」和结论词 | `theme`(底色(此卡独立生效))、`position`(落位)、`tracks`(轨道名(\| 分隔))、`core`(收成的卡上写什么)、`coreIcon`(卡上图标(矢量名,空=无))、`coreTag`(卡下小标)、`line`(落定金句(*关键词* 高亮))、`times`(卡点秒:挤压开始\|收成卡\|金句出现(\| 分隔))、`accent`(强调色) |
| `task-router` | still 不让 | 任务分流 · 快判断小任务一串串飞进左格,生成类大任务慢慢飘进右格,各归其位 | 「大量快速判断交给它,写文案想创意交给大模型」;「什么活交给谁」；小任务连发飞左格、大任务逐张飘右格,两格念到时亮起;只交出一件事→`hand-off` | `theme`(底色(此卡独立生效))、`position`(落位)、`title`(任务口的一句)、`quick`(快判断小任务(\| 分隔,循环飞进左格))、`gen`(生成类大任务(\| 分隔,逐张飘进右格))、`aName`(左格名字)、`aSub`(左格小注)、`aIcon`(左格图标(矢量名))、`bName`(右格名字)、`bSub`(右格小注)、`bIcon`(右格图标(矢量名))、`times`(卡点秒:小任务开飞\|左格亮\|大任务1\|大任务2\|…\|右格亮(\| 分隔))、`accent`(强调色)、`aTag`(左格计数上的小字(精修版,空=只显示数字))、`bTag`(右格计数上的小字(精修版,空=只显示数字))、`bProgress`(右格进度字:进行中\|完成(精修版,空=不显示)) |
| `replicate-loop` | half 人下沉 | 复刻入库 · 看到→扔给大模型→复刻出来,飞进素材库,库亮一格 +1 | 「看到好的就复刻,做完存进自己的库」;「每做一次,素材库就多一格」；参考→制作→入库加一的闭环 | `theme`(底色(此卡独立生效))、`position`(落位)、`kicker`(眉题(EN · 中文))、`stops`(传送带三站(中文\|图标名,一行一站))、`stopsAt`(每站点亮秒(\| 分隔,对着台词填))、`libZh`(库标题(中文))、`libEn`(库标题(EN))、`cells`(库的格子总数)、`filled`(起手已有几格(= 现在的库))、`intoAt`(飞进库的秒(库 +1 就在这一刻))、`note`(底部小注(可空))、`noteAt`(小注出现秒)、`accent`(强调色)、`cellIcon`(库里格子的图标(精修版;图标名或 emoji,空=抽象小图形)) |
| `studio-build` | half 人下沉 | 基建三拍 · 动效库铺开→收进编辑台→以后每条几分钟 | 「先把库搭起来,以后每次都快」;「前面花一次功夫,后面反复复用」；库→编辑台→收益三阶段,逐阶段卡点 | `theme`(底色(此卡独立生效))、`position`(落位)、`kicker`(眉题(EN · 中文))、`libEn`(① EN 标签)、`libZh`(① 中文说明)、`deckEn`(② EN 标签)、`deckZh`(② 中文说明)、`payEn`(③ EN 标签)、`payZh`(③ 中文(药丸))、`chips`(库里铺几张小卡)、`chipStepMs`(小卡逐张间隔)、`libAt`(① 第一张小卡出现秒(卡点))、`deckAt`(② 编辑台出现秒(卡点))、`payAt`(③ 收益出现秒(卡点))、`accent`(强调色) |
| `style-sediment` | half 人下沉 | 风格沉淀 · 偏好一片片掉下来压实成地层,整摞越堆越厚 | 「越用越懂你」;「这些习惯一层层沉下来」；一片片盖上去压成地层,盖住的不消失,演沉淀动作;并列图标→`chip-cluster`,每次加得更多→`compound-bars` | `theme`(底色(此卡独立生效))、`position`(落位)、`kicker`(眉题(英文))、`kickerZh`(眉题中文小注)、`layers`(沉淀物(图标,文字 用 \| 分隔;下面的先落))、`startAt`(第一片落下的秒)、`stepMs`(每片间隔)、`totalLabel`(累计数名目)、`unit`(累计数单位)、`punch`(结论巨字(可空))、`punchEn`(巨字英文小注)、`punchAt`(巨字砸下的秒)、`accent`(强调色) |
| `preset-motion-board` | full 人缩小窗 | 外观 × 动法信息板 · logo 扫光、两块数字滚动 + 色板/动法小格弹出,最后翻成只剩文字、盖章冒问号 | 「自带十几套外观预设和几种动法」;「一共多少种风格、多少种动效可选」；品牌 logo 扫光闪一下 → 左块数字滚到 N、色板小格回弹落位 → 右块数字滚到 M、小格各演一种动法 → 「只剩文字」时全部翻成灰色小字名 + 盖章 + 冒问号,演「光看名字不知道长什么样」;5 拍 times 踩台词;只要一个大数字→`stat-proof`,两个数量对比→`compare-split` | `theme`(底色(此卡独立生效))、`position`(落位)、`logoImg`(品牌 logo 图(方形))、`icon`(logo 旁小图标(矢量名))、`brand`(品牌名)、`kicker`(品牌名下 mono 小标)、`presetCount`(左块数量)、`presetZh`(左块中文名目)、`presetEn`(左块 EN 名目)、`presets`(左块小格(一行一个:名字\|底色\|强调色))、`motionCount`(右块数量)、`motionZh`(右块中文名目)、`motionEn`(右块 EN 名目)、`motions`(右块小格(一行一个名字,每格自动演一种动法))、`stampEn`(翻成文字时的章(EN))、`stampZh`(翻成文字时的章(中文))、`times`(5 拍卡点(\| 分隔):logo 闪 / 左块弹出 / 右块弹出 / 翻成文字 / 冒问号)、`accent`(强调色) |
| `chat-volley` | half 人下沉 | 对话往返 · 气泡在两端头徽间穿梭,落成记录,绿戳收尾(卡点) | 「我提要求,它回方案,又改了几轮」;「来回沟通之后终于确认了」；演往返和达成,单句引用用 `quote-cite` | `leftLabel`(左端头徽(文字))、`leftImg`(左端头像图(填了就用图))、`rightLabel`(右端头徽(文字))、`rightImg`(右端图标(填了就用图))、`stampIcon`(收尾戳小图标(空=用✓))、`msgs`(消息(一行一条:L\|文字 左发出,R\|文字 右发回))、`times`(卡点秒:每条发出时刻,末尾可多给一位=收尾戳)、`counter`(顶部计数标签(空=不显示))、`stampText`(收尾戳文字(绿,空=不显示))、`theme`(底色)、`position`(落位)、`accent`(强调色)、`motion`(动法:arc 弧线穿梭·默认 / zip 直线快递 / toss 高抛 / chat 聊天记录先打字再冒泡)、`stampLabel`(结论卡小标签(精修版用,空=不显示)) |
| `team-up` | half 人下沉 | 一人变团队 · 一个人推不动整块活,炸成 N 份,包工头+工人逐个上场各接一份,再拼回一条 | 「一个人干不完,拆给一群人」;「组长先拆任务,每人领一块,最后合起来」；单干→拆分→分发→检查→合并的连续场景,`sceneTimes` 11 拍逐拍对台词,`overview` 只立概念不演过程;只演一人情绪→`stick-fall`,物料流动→`clip-flow` | `overview`(概念总览(三拍改为单人/箭头/团队))、`overviewOutAt`(总览退场秒(相对卡片起点))、`sceneTimes`(连续场景11拍:团队\|负责人\|拆分\|分发\|上下文\|历史\|隔离\|交付\|检查\|规格\|合并(空=旧版))、`sceneCamera`(连续场景轻推近(负责人/独立上下文))、`times`(三拍卡点(\| 分隔):一个人出场 \| 整块活压过来 \| 团队成形)、`joinAt`(碎块拼回一条的秒(0 = 成形后 2.4s))、`workers`(工人数(活拆成几份))、`soloLabel`(一个人阶段小注)、`blockLabel`(整块活上的字)、`teamLabel`(团队成形后小注)、`leadLabel`(包工头名牌)、`stepMs`(工人逐个弹入间隔)、`theme`(底色)、`position`(落位)、`accent`(强调色)、`figure`(角色画法(概念总览·精修版)) |

### 信息结构
| kind | 用途 | 触发条件 | 关键 params |
|---|---|---|---|
| `outline-tree` | still 不让 | 结构树 | 「为什么会这样,有三个原因」;「这个大类下面还能分几支」；总分树,分支不等于时间顺序 | `root`(父级)、`kids`(`\|`分隔,`*关键词*`)、`stepMs`、`position`(left/right)、`eyebrow`(父卡小标题(精修版用,可空)) |
| `feature-tree` | full 人缩小窗 | 功能树 · 产品升级 → 母功能 → 子功能逐个接上(图标会动)→ 输入到产出,一个画面讲完 | 「新版本出了一个功能,它能做这几件事」;「这个功能下面有三个子功能」;「什么都不懂也能做出来」；产品升级(logo+上冲箭头+版本号)→母功能→子功能逐个接上(图标会动:cut/nodes/wand/sparkle)→输入到产出真素材,一个画面讲完层级;子功能之间没有从属时用 `chip-cluster`/`glow-badges` | `theme`(底色(此卡独立生效))、`position`(落位)、`logo`(产品 logo(图路径,可空))、`version`(升级版本号(空 = 不画上冲箭头))、`parent`(母功能名)、`parentEn`(母功能小标(mono))、`kids`(子功能(一行一个:中文/图标 cut·nodes·wand·sparkle))、`input`(产出行的输入(空 = 不画产出行))、`outSrc`(产出素材(图/视频路径))、`outLabel`(产出标注)、`times`(卡点秒:升级\|母功能\|子1\|子2\|…\|输入\|产出)、`accent`(强调色)、`verCap`(版本号旁小字(新动效,空=不画))、`badge`(母功能角标(新动效,空=不画))、`kidIcon`(子功能图标(新动效):each 按每行写的 / check 统一勾 / dot 统一圆点 / sparkle 统一星芒)、`kidsX`/`kidsY`(子功能块位置) |
| `ecosystem-hub` | full 人缩小窗 | 生态连接图 | 「它可以连接这几个外部工具」;「这些能力都围着一个核心工作」；中心向外连接,不是先后步骤 | `hub`(中心名)、`icons`(`图标,名称`用`\|`分隔)、`position`(center/left/right)、`hubSub`(中心小字(新动效))、`nodeMark`(节点标记(新动效):icon 图标 / num 序号 / dot 圆点) |
| `magic-bento` | half 人下沉 | 便当格卡片墙 | 「这些就是它的全部主要功能」;「从这张全景图看各个模块」；格子功能概览,高亮巡游 | `cells`(`标签,标题,描述`用`\|`分隔)、`spotMs`、`position`、`eyebrow`(眉题(精修版,可空))、`icons`(格子图标(精修版,\| 分隔按格轮用:star/bolt/layers/target/chart/check/clock/heart/grid/spark/none))、`bigArt`(大格示意图(精修版)) |
| `quad-map` | half 人下沉 | 四象限认知图 | 「按重要和紧急分成四种情况」;「先看左上这一类,再看另外三类」；真实2×2框架整段一张,不再叠小卡 | `cells`(textarea,一行一格`EN标题\|EN斜体小注\|中文名\|中文一句话`)、`times`(每格开画秒数距卡片start,`\|`分隔,**必须按 SRT 卡点填,支持不均匀间隔**)、`dockTimes`(每格缩左开讲秒数,`\|`分隔,空=不运镜)、`notes`(讲解条目,一行一格、格内`\|`分隔)、`noteStepMs`、`accent`(瞳孔/问号点缀色)、`position`(center/left/right)。讲四象限的整段只用这一张,不再叠小卡 |
| `map-territory` | half 人下沉 | 地图与疆域 | 「计划画得很直,实际走起来全是弯路」;「模型和现实之间还有未知的部分」；两种路径对照,可留空标题走纯图形 | `times`(6 时刻`图题\|图条目\|域题\|域条目\|箭头\|gap填色`,按 SRT 卡点)、`itemStepMs`、`mapEn`/`mapZh`/`mapItems`(图标,文字`\|`分隔)、`terrEn`/`terrZh`/`terrItems`、`gapZh`、`position`、`obstacles`(障碍块(醒目精修版用:需求\|人手\|预算 或数字;空=不画))、`gapTag`(落差标签(醒目精修版用;空=不显示)) |
| `card-swap` | half 人下沉 | 卡片轮换 | 「接下来依次看看这几个功能」;「先放一边,再看下一个方案」；卡片轮流到前台,不是局部更新同一对象 | `cards`(`标签,标题,描述`用`\|`分隔)、`swapMs`、`position` |
| `chip-cluster` | still 不让 | 发光圆徽组 | 「支付、高考、政务都能用」;「主要覆盖这几个场景」；并列图标圆徽,不是因果连接 | `title`、`chips`(`图标,文字`用`\|`分隔)、`stepMs`(每个间隔,按SRT算)、`position`(left/right) |
| `glow-badges` | half 人下沉 | 发光圆徽版式 | 「这个概念由三个部分组成」;「提示词、技能和上下文一起起作用」；一题多点的完整圆徽版式 | `kicker`、`bg`(dark黑玻璃/light白玻璃底板,默认dark)、`tPre`/`tZh`/`tEn`、`badges`(`标签,图标,名字,小注`用`\|`分隔)、`badgesAt`(第一个圆徽秒数,按 SRT 卡点)、`stepMs`、`position` |
| `icon-swarm` | still 不让 | 图标群 · 无底板 icon 词条分列点亮 | 「这里有写作、剪辑、检索这些能力」;「这几类工具都用得上」；4-8并列图标词条,无底板 | `theme`(底色(此卡独立生效))、`head`(大标题(中文))、`headEn`(标题 EN 灰字)、`items`(词条(一行一条:文字\|图标名))、`startAt`(起始时刻(s))、`stepMs`(逐条间隔)、`layout`(排布)、`foot`(底部结论行)、`accent`(强调色) |
| `info-board` | full 人缩小窗 | 累积信息板(论点板):一块板陪跑整个论点 15~30s,大标题/红框标签/数据条/大数字/引语/前后对比/红章 按卡点逐行点亮,讲过的行压暗 | 「这件事有三条依据」;「把前面的数据放一起看」；同一论点逐行累积,收尾可落红章,优先图形行 | `rows`(一行一条:`head\|主行\|强调行\|EN`,`tag\|文字`,`bar\|名目\|0-100\|数值`,`kv\|名目\|大数字\|小注`,`quote\|引语\|署名`,`shift\|名目\|之前\|之后`,`stat\|EN标签\|中文\|图标名`(**状态行**:带框 mono EN+中文+右侧⚠,"STALLED 转圈慢"式故障/状态列表),`formula\|图标名\|A = B → C`(**公式行**:因果链自动配色),`img\|图或视频路径\|标注`(**证据图行**:截图/视频占满板宽,空路径=占位),`count\|前缀\|数字\|单位`(**滚动计数行**,行点亮时滚上去),`mult\|名目\|主值\|×N`(**倍数徽章行**,红×N 量级差),`chip\|文字\|图标名`(**中性胶囊行**,产品/版本名),`note\|mono小字`(**小注行**,来源/口径),`icons\|图标或图路径逗号分隔\|小注`(**横排logo行**),`spark\|名目\|up或down\|幅度注`(**迷你趋势线行**,小曲线画出升绿降红),`ring\|名目\|百分比\|数值文字`(**圆环占比行**,环注水),`dots\|名目\|总数\|点亮数`(**点阵比例行**,"10 个里 8 个"点逐个亮),`strike\|旧认知\|真相`(**反转行**,旧划红线真相砸出,strike-flip 板内版),`check\|文字\|空或x`(**打勾行**,绿勾/红叉弹出,一项一行按卡点亮,checklist 板内版),`compare\|强调项 数值\|对照项 数值\|名目`(**双条对比行**,彩条vs灰条,compare-split 板内版),`term\|EN\|术语\|定义`(**术语行**,term-card 板内版),`stamp\|中文\|EN`)、`times`(每行点亮秒数(距卡片开始,\| 分隔,卡点用))、`bg`(dark黑玻璃/**light白玻璃**/none,黑白按当期画面逐卡选)、`rowFx`(行强调方式:lit 点亮(默认)/zoom 稍微放大/both 点亮+放大)、`bgAlpha`(底板透明度 0.2-1,越小越透,默认 0.6)、`accent`、`position` `ent|头像图|名字|身份`(实体名牌行,人物/机构混排进脊柱) 新增行:`vs|左值|右值|名目`(比分,大绿小红) `line|标签 ✗/✓ 说明;标签 ✗/✓ 说明`(时间线,✗红✓绿)、`motion`(行进场动法:rise 上浮·默认 / focus 虚焦浮现 / wipe 刷出 / flip 翻牌)、`bold`(醒目版面:实心深底、字大一档)、`viz`(数字配图:大数字数上去配小格、前后对比先划掉再弹出)、`turnAt`(转折行,从第几行起换转折色,0=不用)、`turnAccent`(转折色)、`live`(单卡开全套活力;整片开「呼吸感」时自动带上) |
| `steer-hint` | half 人下沉 | 引导提示卡 | 「操作时记得打开这个选项」;「有两个设置需要留意」；提示标题和要点,不冒充已完成状态 | `head`(标题条)、`lead`、`points`(`\|`分隔)、`position`(left/right)、`tagZh`(眉标小字(新动效,空=不显示)) |

### 讲解标注
| kind | 用途 | 触发条件 | 关键 params |
|---|---|---|---|
| `term-card` | half 人下沉 | 术语解释卡 | 「这里的MVP指最小可行产品」;「先解释一下什么叫上下文」；术语加短定义,机制复杂时另补图形 | `en`(英文)、`term`、`def`(一句话定义)、`position`(left/right) |
| `ui-callout` | still 不让 | 界面标注 | 「入口就在这里」;「注意右上角这个按钮」；圈注真实界面位置,随素材校准 | `label`、`ringW`/`ringH`(圈大小)、`side`、`offsetX`/`offsetY`(挪到目标位置)、`stepTag`(步骤眉标(新动效):auto 标签以①/1. 开头时显示编号徽章 / off 不显示)、`hlWords`(高亮词(新动效,`\|`分隔,空=自动高亮英文和数字)) |
| `icon-pop` | still 不让 | App 图标弹出:大圆角图标在人物头旁"啵"地弹出+轻漂 | 「我用的是Claude Code」;「这一步打开Obsidian」；点名产品时短暂出图标,缺图列素材清单 | `img1`(方形图标图)、`position`(left/right 头旁)、`size`、`bob`(漂浮幅度) |
| `marker-highlight` | still 不让 | 关键词圈注 | 「重点是这两个字」;「这句话要特别注意」；短句局部圈注,不是全段字幕 | `text`(`*关键词*`圈注,`\|` 手动换行)、`style`(marker/underline)、`position`(top/bottom/left/right) |
| `entity-chips` | still 不让 | 实体名牌:白牌(机构)+黑牌(人物·头衔)依次滑入后常驻,可带侧注(股票代码/身份) | 「先说这家公司和它的创始人」;「接下来一直讨论这个产品」；名牌常驻锚定对象,最多3块;可配 `ambient-wash` | `chips`(一行一块:`light/dark\|名称\|身份或EN`,最多3块)、`note`(侧注 上行`\|`下行)、`stepMs`、`accent`(黑牌身份行颜色)、`position`、`vsText`(两块之间的圆徽章字(精修版,留空不显示)) |
| `hand-lift` | still 不让 | 手托展示 · 左右手各托起一个图标+名字 | 「这个工具和那个工具配合用」;「把这两个方案一起拿出来看」；左右各托一个对象,不是数量比较 | `theme`(底色(此卡独立生效))、`leftIcon`(左·图标(矢量名或 /logos/x.svg))、`leftName`(左·名字)、`leftNote`(左·小注)、`leftAt`(左·托起时刻(s))、`rightIcon`(右·图标(矢量名或 /logos/x.svg))、`rightName`(右·名字)、`rightNote`(右·小注)、`rightAt`(右·托起时刻(s))、`swap`(交换左右两块)、`leftX`(左·横向(px))、`leftY`(左·纵向(px))、`rightX`(右·横向(px))、`rightY`(右·纵向(px))、`glow`(掌心光晕)、`float`(悬浮幅度(px))、`accent`(强调色) |

### 截图·文档·界面
| kind | 用途 | 触发条件 | 关键 params |
|---|---|---|---|
| `proof-shot` | half 人下沉 | 截图实证 + 认证章 | 「这是后台的实际数据」;「注意截图里的这一行」；用真素材并圈重点,填出处 | `img1`-`img3`(多图按 `stepMs` 依次翻页,最后一张定格)、`tag`(默认 REAL·数据自查)、`caption`(来源归因)、`captionEn`、`marks`(**红笔标注**,一行一条「图序\|line\|左%\|上%\|宽%」或「图序\|box\|左%\|上%\|宽%\|高%」,翻到该页才画——截图从"贴上来"变"被讲解")、`position` img 槽可填 `/demo/xxx.mp4` 视频片段(小窗循环播放,证据会动)、`nativeAspect`(保留素材原画幅,竖片不加黑边)、`maxH`(原画幅最高高度)、`clipTimes`(切片时刻(相对起点,如 0\|1.2\|1.8;空=等间隔)) |
| `proof-wall` | still 不让 | 截图墙 · 网友截图一张张弹出来,越堆越多,拼满半边屏 | 「评论区好多人都做出来了」;「收到的反馈已经堆满了」；多图演数量;1-2张或需细读用 `proof-shot` | `theme`(底色(此卡独立生效))、`side`(贴哪半边)、`img1`…`img10`(截图 1…10,**最多 10 张**,填几张就自动换几张的布局)、`times`(每张弹出秒(\| 分隔;留空 = 匀速))、`firstAt`(第一张晚多久弹)、`stepMs`(弹出间隔(times 填了就无效))、`width`(墙占屏宽)、`tilt`(歪斜幅度)、`fit`(截图怎么塞进格子:cover 填满 / contain 完整显示,**横竖混排的截图用 contain**)、`tag`(角标(空 = 不显示))、`countZh`(计数后缀(空 = 不显示 +N))、`safeBottom`(底部字幕安全区)、`bg`(暗底)、`accent`(强调色)、`scale`(整墙大小)、`offsetX`/`offsetY`(位置微调) |
| `phone-shot` | half 人下沉 | 手机壳证据:截图/视频装进手机+发光+分类标签 | 「有位观众私信问我」;「手机里这段聊天很典型」；真实手机内容放入壳内,附来源 | `tag`(分类标签如"评论区·真实提问")、`img1`-`img3`(循环翻页)、`videoSrc`、`stepMs`、`glow`、`position`、`fit`(素材显示(精修版)) |
| `doc-scroll` | half 人下沉 | 文档滚动:长截图在窗口里缓缓滚过+高亮条 | 「原文是这样写的」;「合同往下还有这一条」；长截图滚动并高亮,填出处 | `title`(来源归因)、`img1`(整页长截图)、`scrollMs`(≈卡片时长)、`highlight`、`position`、`kicker`(标题栏小字(精修版,空 = 不显示))、`hlAt`(重点刷亮时机(精修版,滚动进度 %,逗号分隔,空 = 不刷))、`hlH`(重点条高度(精修版,对齐一行字)) |
| `shot-pop` | full 人缩小窗 | 截图弹显 · 由小到大弹出,到点再由大到小收回 | 「你看这个页面」;「结果就是这样」；截图说到弹出、下一句收回,`inAt`/`outAt` 各踩开口秒;陪跑整段配步骤→`demo-rail`,要圈重点→`proof-shot` | `theme`(底色(此卡独立生效))、`position`(落位)、`img1`(截图 / 录屏路径)、`w`(宽度)、`aspect`(画幅(和素材对齐))、`fit`(画面怎么塞进框)、`inAt`(弹出秒(卡点:说到它那一刻))、`outAt`(收回秒(卡点:下一句开口;0 = 不收))、`tilt`(3D 倾斜)、`caption`(底部来源小注(可空))、`accent`(强调色(描边/光晕)) |
| `project-window` | full 人缩小窗 | 项目窗口 | 「这里新建了三个文件」;「这些文件分别被修改和整理了」；文件动作列表,不是运行日志 | `title`、`files`(`文件名,动作`用`\|`分隔;动作:新建/修改/整理/删除)、`position`、`notes`(每行说明小字(精修版,\| 分隔按行对应,可空))、`path`(路径行(精修版,可空))、`doneText`(完成提示(精修版,可空)) |
| `terminal-3d` | full 人缩小窗 | 3D 终端打字机 | 「执行命令后看日志」;「我说改一下,它又报错,只好再改」;「AI 是用代码把图画出来的」；终端逐行打字(`lineTimes` 逐行卡点)或 code-draw 代码绘图,模拟过程标明示意;叠人物时提醒抠像 | `mode`(演示模式:terminal 终端打字 / **code-draw 代码画画**)、`drawAt`(开始画图秒,code-draw)、`drawMs`(画图时长)、`toolImg1`/`toolImg2`(工具图标图路径,code-draw)、`file`(标题栏)、`lines`(`\|`分隔;`$`提示符/用户`-`参数 `"字符串"` `#`注释 `❯`执行 `✓`成功 `✗`失败红)、`cps`(按卡片时长算:总字数÷时长)、`position`、`lineTimes`(逐行开打秒(\|分隔,数量须与行数相同;空=连续打字))、`drawImg`(画出来的图(代码画画·精修版;空=默认太阳和山)) |

### 视频·作品集
| kind | 用途 | 触发条件 | 关键 params |
|---|---|---|---|
| `ghost-video` | still 不让 | 幽灵参考视频 · 半透明+四边羽化融进画面,展示素材不压人脸 | 「这是我之前拍过的那段」;「你看这个参考片段」；素材半透明露面,非逐点细读 | `theme`(底色(此卡独立生效))、`src`(素材路径(视频/图))、`side`(落位)、`top`(距顶)、`w`(宽度)、`opacity`(透明度)、`feather`(边缘羽化)、`tilt`(3D 倾斜)、`title`(相框标题(精修版,空 = 不显示))、`note`(底部说明(精修版,空 = 不显示))、`frame`(画面比例(精修版)) |
| `cover-stack` | still 不让 | 封面叠放 | 「上期视频里我讲过这个」;「这篇文章可以一起参考」；1-2封面顺带展示,保持人物全屏 | `position`(left/right)、`cap1`/`cap2`(标注文字)、`img1`/`img2`(留空,用户在 Studio 里传图)、`stepMs`(每张间隔)、`playBtn`(封面播放键(精修版)) |
| `cover-flow` | half 人下沉 | 封面流 · 3D 卡片横向轮播,居中一张正对镜头,两侧侧倾退后 | 「这几份作品我们逐个看」;「每个案例都有不同细节」；3-5素材轮播且看清;量感用 `proof-wall`,带过用 `cover-stack` | `theme`(底色(此卡独立生效))、`position`(落位)、`img1`(图/视频 1)、`cap1`(标题 1)、`img2`(图/视频 2)、`cap2`(标题 2)、`img3`(图/视频 3(可空))、`cap3`(标题 3(可空))、`img4`(图/视频 4(可空))、`cap4`(标题 4(可空))、`img5`(图/视频 5(可空))、`cap5`(标题 5(可空))、`showTitle`(显示标题)、`holdMs`(每张停留)、`cardW`(卡片宽)、`cardH`(卡片高)、`gap`(间距)、`tilt`(侧转角)、`sideTilt`(侧倾角)、`dim`(两侧压暗)、`depth`(纵深(两侧后退))、`radius`(圆角)、`accent`(强调色) |
| `video-showcase` | still 不让 | 双屏展台 · 两条往期视频并排微倾同时放 | 「这两条就是最终成片」;「两个案例放一起看」；两视频同时并排播放 | `theme`(底色(此卡独立生效))、`clips`(素材(一行一块:路径\|起始秒\|标签,最多 6 块))、`kicker`(左上角标(EN))、`kickerZh`(角标中文小字)、`startAt`(升起时刻(s))、`stepMs`(两块进场间隔)、`tilt`(向内倾斜(度))、`float`(呼吸幅度(px))、`safeBottom`(底部字幕安全区(%))、`bg`(全屏底)、`accent`(强调色) |
| `clip-parade` | still 不让 | 素材墙收队 · 视频铺开 → 依次排队进侧栏 | 「先把这些素材摊开看看」;「看完先收在旁边,继续讲结论」；素材铺开再收侧栏,两阶段卡点 | `theme`(底色(此卡独立生效))、`layout`(排布)、`img1`(① 视频/图)、`label1`(① 标签)、`clip1`(① 从第几秒开始播)、`w1`(① 大小(宽 px))、`x1`(① 横向(px))、`y1`(① 纵向(px))、`img2`(② 视频/图)、`label2`(② 标签)、`clip2`(② 从第几秒开始播)、`w2`(② 大小(宽 px))、`x2`(② 横向(px))、`y2`(② 纵向(px))、`img3`(③ 视频/图)、`label3`(③ 标签)、`clip3`(③ 从第几秒开始播)、`w3`(③ 大小(宽 px))、`x3`(③ 横向(px))、`y3`(③ 纵向(px))、`tileTilt`(随手歪斜(度))、`tiles`(整墙模式的素材(一行一块:路径\|起始秒\|标签))、`cols`(整墙列数)、`kicker`(左上角标(EN))、`kickerZh`(角标中文小字)、`buildAt`(开始进场(s))、`buildStepMs`(逐块进场间隔)、`paradeAt`(开始收队(s))、`paradeStepMs`(逐块收队间隔)、`listSide`(收队到哪一侧)、`titleEn`(收队后·EN 小字)、`title`(收队后·大标题)、`titleZh`(收队后·中文小字)、`safeTop`(顶部安全区(避开章节条 px))、`safeBottom`(底部字幕安全区(%))、`bg`(底幕颜色)、`bgAlpha`(底幕透明度)、`bgFeather`(底幕边缘羽化(px))、`bgInsetX`(底幕左右内缩(px))、`accent`(强调色) |
| `photo-halo` | still 不让 | 照片环绕:最多 6 张圆角照片**绕人物椭圆公转**(下近上远、近大远小)+轻微摆动 | 「这些都是我做过的作品」;「先让这一组成果一起亮相」；最多6图环绕,可能遮人,提醒抠像 | `img1`-`img6`(空槽不显示)、`stepMs`(逐张弹入)、`orbitSec`(公转一圈秒数,0=不转,默认36)、`bob`(摆动幅度,0=不摆)、`title`(眉题(精修版,空 = 不显示)) |
| `clip-ring` | still 不让 | 素材环带 · 一圈作品沿圆角方环匀速走过,中间留洞给人 | 「这些全是它做的」;「一年下来交付了这么多份」；一圈素材绕方环走不完,中间留人,配抠像;只求堆量→`proof-wall`,逐张看清→`cover-flow` | `tiles`(素材(一行一块,不够就从头循环))、`slots`(环上摆几格)、`loopSec`(转一圈的秒数(越大越慢))、`dir`(转向)、`ringW`(轨道宽)、`ringH`(轨道高)、`round`(轨道圆角(0 = 方框走位))、`cardW`(单块宽)、`cardAspect`(单块 高/宽(1 = 正方))、`cardRound`(单块圆角)、`inAt`(开始铺出来的秒(卡点))、`stepMs`(逐块弹入间隔) |

### 运镜·版式
| kind | 用途 | 触发条件 | 关键 params |
|---|---|---|---|
| `screen-demo` | still 不让 | 录屏演示运镜 | 「我直接操作给你看」;「看这一整段软件演示」；大录屏加口播角窗,独占全屏,时长跟演示段 | `corner`(br右下/bl左下)、`title`(窗口标题)、`videoSrc`(留空,用户在 Studio 里填 `/demo/xxx.mp4`)、`showRing`(口播落位框,默认true)、`camSrc`(留空;用户在 Studio 传口播 H264 后,缩角运镜直接烤进导出,成片免对位)。**独占全屏,勿与其他卡同屏;时长跟整个演示段落走(常 15s+)**、`camSize`(口播小窗大小(精修版生效)) |
| `demo-tour` | still 不让 | demo 巡览运镜 · 黑底浮屏 3D 倾斜,镜头逐站推近讲解焦点 | 「先看这里,然后注意那一块」;「同一个界面里有几个地方要讲」；同一素材逐站推近,默认独占全屏;`stageBg:"none"` 舞台变透明,可叠在背景卡上面,这时不算独占 | `vidRate`(录屏播放倍速)、`theme`(底色(此卡独立生效))、`videoSrc`(录屏路径(/demo/xxx.mp4))、`imgSrc`(截图路径(填了优先用图))、`stops`(巡览路线(每行:横偏%,纵偏%,放大))、`tourSec`(巡览总时长)、`tilt`(3D 倾斜幅度)、`panX`(焦点横移(推近各站整体))、`panY`(焦点纵移(推近各站整体))、`camSrc`(口播圆窗(留空导出用全局口播))、`accent`(强调色(圆窗描边))、`stopNames`(每站站名(精修版):一行一站「站名\|一句说明」,留空只显示编号)、`tourTitle`(左上角提示语(精修版,留空不显示))、`camSize`(口播圆窗大小(精修版生效))、`faceZoom`(圆窗里画面放大(精修版))、`clipStart`/`clipEnd`(录屏起止秒,clipEnd 0=播到结尾)、`camX`/`camY`(圆窗位移)、`stageBg`(舞台底:solid 有底盖住下面的卡 / none 透明透出背景卡)、`winX`/`winY`(展示窗位移 px,画布里也能直接拖)、`winSize`(展示窗大小 50–140%,100=原尺寸;精修版约 140、原版约 120 接近全屏);stops 也可在编辑台右侧点缩略图选点,写回同一格式 |
| `cam-pan` | still 不让 | 全屏录屏运镜 | 「我们把这个页面放大看」;「代码里的细节在这一侧」；录屏全屏慢推漂移,独占全屏 | `motion`(in推近/out拉远/drift-l左漂/drift-r右漂/tilt斜切环绕)、`zoom`(运镜幅度 1.05-1.6,默认1.18)、`moveSec`(运镜时长s,≈卡时长)、`videoSrc`(留空,Studio 里选文件)。**独占全屏,勿与其他卡同屏**、`winSize`(录屏窗大小(精修版生效)) |
| `demo-rail` | still 不让 | 演示轨 · 录屏靠右微倾 + 左侧编号步骤链逐步点亮 | 「第一步点这里,第二步填这里」;「左边步骤会跟着操作推进」；录屏配同步步骤链,独占全屏 | `theme`(底色(此卡独立生效))、`scene`(场号(SCENE 01))、`sceneZh`(场号中文小字)、`steps`(步骤(一行一步:中文\|EN\|图标名))、`times`(每步点亮秒(\| 分隔))、`videoSrc`(录屏路径(/demo/xxx.mp4))、`clipStart`(素材起始秒)、`videoSrc2`(第 2 段录屏(可空))、`clipStart2`(第 2 段从第几秒开始播)、`videoSrc3`(第 3 段录屏(可空))、`clipStart3`(第 3 段从第几秒开始播)、`segSecs`(每段各播几秒(逗号分隔,如 3,4,3;留空=素材播完就换下一段))、`vidRate`(录屏播放倍速)、`tilt`(录屏窗倾斜(度))、`winW`(录屏窗放大(宽度 px))、`winAspect`(录屏画幅(和你的录屏对齐))、`fit`(画面怎么塞进窗口)、`winX`(录屏窗横移(px))、`winY`(录屏窗纵移(px))、`bullet`(步骤编号样式)、`safeBottom`(底部字幕安全区(%))、`bg`(全屏底)、`accent`(强调色)、`spots`(每步高亮框位置(一行一步:左X%\|上Y%\|宽%\|高%;留空=均匀分布;off=不画)(精修版)) |
| `space-tour` | full 人缩小窗 | 空间巡游 · 三张卡散在 3D 空间里,镜头逐站飞过去对齐,末站拉远看全貌 | 「分三步走,先看第一步」;「三个阶段各是什么样,最后整体看」；三张卡散在 3D 空间,镜头逐站飞过、末站拉远,独占全屏;平面推进→`stepper-flow`,一排横滑→`cover-flow` | `theme`(底色(此卡独立生效))、`label`(站号前缀)、`t1`(第一站 · 标题)、`d1`(第一站 · 一句话(可空))、`t2`(第二站 · 标题)、`d2`(第二站 · 一句话(可空))、`t3`(第三站 · 标题(要短))、`d3`(第三站 · 一句话(可空))、`t4`(总览 · 标题)、`d4`(总览 · 一句话(可空))、`holdMs`(每站停留)、`flyMs`(飞行时长)、`swing`(第二站侧转角)、`spin`(第三站画框立起来)、`zoomOut`(总览拉远倍数)、`cardW`(卡片宽)、`loop`(循环(总览后飞回第一站))、`accent`(第一站颜色) |
| `pip-shrink` | full 人缩小窗 | 画中画缩窗运镜 · 满屏口播缩成侧边竖长圆角窗,另一侧留白叠内容 | 「这期视频我会从安装开始讲」;「接下来我们看一下」;人物从满屏缩成侧边竖长圆角窗,另一侧留白给其他内容卡;结尾可放大回满屏;要一分二/二变三、或几个版式连着变,改用 layout-shot | `side`(left/right;口播缩到哪侧,另一侧留白可叠内容卡)、`bg`(theme跟随主题色/cream米色/mist雾白/dark暗色)、`shrinkMs`(缩窗用时,默认650)、`expandOut`(结尾放大回满屏,默认true)、`camW`/`camH`/`camX`/`camY`/`radius`(小窗尺寸位置圆角)、`focusX`(人物水平取景%)、`showRing`(默认true)、`camSrc`(留空;传口播后运镜烤进导出)。**独占全屏(留白侧可叠内容卡),常 5-15s** |
| `layout-shot` | full 人缩小窗 | 版式运镜 · 口播窗在一分二 / 二变三 / 大板 + 圆头像 / 人物居中 + 两侧框之间连续变形,空出来的框放截图或要点;可接下一张直接变版式 | 「先看这张截图」;「从这本书引出两套系统」;「接下来这一整段讲流程」;一段讲解要**一分二 / 二变三 / 大板+圆头像**,或几个版式要**连着变、中间不回满屏**时用这张(单次缩框讲完就回满屏的,用 pip-shrink / focus-card / screen-demo);同一段讲解只用一种版式,换段才换;**框里要放别的动效卡**(打勾清单、柱状图……),给那张卡加 `inSlot:"a"`/`"b"` 并让时间段落在版式卡里面,它会自动缩进框、跟着框走(可调 `slotZoom` 放大%、`slotFx`/`slotFy` 取景%);被借用的框不再画版式卡自己的字 | `layout`(版式)、`chainNext`(接下一张版式(不回满屏,紧接着的版式卡直接变过去))、`aStyle`(A 框排版)、`aMedia`(A 框截图/录屏(不选「图 + 说明」时填了就整框放图))、`aKicker`(A 框小标)、`aTitle`(A 框标题)、`aLines`(A 框要点(一行一条))、`bStyle`(B 框排版(二变三、人物居中两侧各两框才有 B 框))、`bMedia`(B 框截图/录屏)、`bKicker`(B 框小标)、`bTitle`(B 框标题)、`bLines`(B 框要点(一行一条))、`cStyle`(C 框排版(人物居中版式才有,在人物右边))、`cMedia`(C 框截图/录屏)、`cKicker`(C 框小标)、`cTitle`(C 框标题)、`cLines`(C 框要点(一行一条))、`dStyle`(D 框排版(两侧各两框才有,在 C 下面))、`dMedia`(D 框截图/录屏)、`dKicker`(D 框小标)、`dTitle`(D 框标题)、`dLines`(D 框要点(一行一条))、`theme`(底色(此卡独立生效))、`bg`(底色)、`bgLightness`(主题背景深浅(0 深 / 100 浅))、`accent`(强调色)、`camSrc`(口播视频(烤进导出))、`moveMs`(版式切换快慢)、`camZoom`(人物放大)、`focusX`(人物水平取景)、`focusY`(人物垂直取景(脸的高度))、`showRing`(显示口播落位框) |
| `cam-frame` | still 不让 | 人物取景框 · A-Roll 收成圆/3:4竖框/圆角方并挪到一侧,另一半留给内容 | 「我放在旁边,你看这一块内容」;「这一段主要看演示」；人物整段收框给内容让位 | `shape`(取景形状)、`side`(落位)、`size`(框宽)、`camDX`(横向微调)、`camDY`(纵向微调)、`ring`(描边)、`accent`(强调色)、`camSrc`(口播视频(烤进导出)) |
| `focus-card` | still 不让 | 人物聚焦运镜 | 「这一段有两个重点」;「先把这几个问题放在一起」；人物收框,另一侧逐条要点;独占场景,留白侧可叠内容;要连着换版式改用 layout-shot | `bg`(cream米色/mist雾白/dark暗色)、`side`(left/right;right=口播缩右、左侧留白可叠动效卡)、`items`(`\|`分隔,每条≤8字;空=留白)、`stepMs`(每条间隔,按SRT算)、`showRing`(默认true)、`camSrc`(留空;传口播后运镜烤进导出)。**独占全屏(留白侧可叠内容卡),常 8-15s**、`bgLightness`(主题背景深浅 0 深/100 浅,浅底配深字)、`camSize`(口播框大小(精修版生效))、`eyebrow`(眉题(精修版,留空不显示))、`chainNext`(接下一张画中画缩窗:紧接着一张画中画缩窗卡时不回满屏、直接变成竖窗;仅精修版有效,非精修样式下照旧回满屏再缩) |
| `focus-takeover` | still 不让 | 黑屏聚焦仪表盘:全屏压黑只留黄色准星圆窗露脸,右侧菜单逐项点亮(自动编号),下方砸两行大标题 | 「接下来要解决这几件事」;「现在揭晓我们要做什么」；4-8秒章节总起,独占全屏,圆窗需对人 | `items`(菜单`\|`分隔)、`title`(上行`\|`下行,`*词*`变黄)、`num`(左侧大编号)、`en`(右下竖排英文)、`ring`/`ringX`/`ringY`(圆窗大小与位置)、`stepMs`(菜单逐项,卡点用)。**独占全屏,勿与其他卡同屏**、`accent`(强调色(精修版))、`numLabel`(编号下方小字(精修版,空 = 不要))、`deco`(取景装饰 REC/时码/LOCKED ON(精修版)) |
| `punch-zoom` | still 不让 | 镜头推近:金句时刻快推定住(camSrc 烤进导出) | 「结果真的做出来了」;「反转就在这一刻」；爆点短推镜1.5-3秒,需口播素材 | `amount`(1.05-1.35)、`focus`(center/left/right)、`pushMs`、`camSrc`(用户补 H264) |

### 情绪·综艺
| kind | 用途 | 触发条件 | 关键 params |
|---|---|---|---|
| `burst-halo` | half 人下沉 | 爆点光环:光环+放射线锚定人物 + 仪表小卡 | 「终于成功了」;「这效果真的把我惊到了」；2-3秒情绪爆点,光环位置对人物 | `text`(爆点大字如"哈哈哈哈!")、`showMeter`、`meterEn`/`meterZh`、`pct`、`accent`(默认orange) |
| `confetti-pop` | still 不让 | 撒花 · 彩色纸片炸开旋转落下,开心时刻的情绪件 | 「终于发布了」;「今天正式上线」；开心收尾撒花,纯情绪不承载信息,`burstAt` 踩开口;光环锚人物→`burst-halo` | `theme`(底色(此卡独立生效))、`origin`(从哪儿炸)、`burstAt`(炸开的秒(卡点))、`encoreAt`(隔多久再炸一轮(0 = 只炸一次))、`count`(纸片数量)、`power`(撒开力度)、`gravity`(落下来的快慢)、`palette`(配色)、`accent`(强调色(配色选「跟强调色」时生效)) |
| `stick-fall` | still 不让 | 火柴人小剧场 · 28 个动作任意串成一段戏,配道具和场景(卡点) | 「一直干到累趴了」;「我真的想直接躺平」；按动作表编 `acts`,演人的行为与情绪,数字趋势另选 | `acts`(剧本:一行一拍「秒\|动作[+道具]」)、`scene`(背景:素材堆/赛道/无)、`label`(背景标签)、`pileMax`(堆几块)、`theme`(底色)、`position`(落位)、`accent`(强调色)、`plateKicker`(眉题(精修版,空 = 不要))、`plateTitle`(主字(精修版))、`plateEnd`(结论字(精修版,最后一拍砸下替换主字;空 = 不换))、`plateMeter`(能量条名字(精修版,随剧本掉光;空 = 不要)) |

### 常驻层(每期必配,画面没有一帧「没人管」)
| kind | 用途 | 触发条件 | 关键 params |
|---|---|---|---|
| `chapter-bar` | still 不让 | 章节导航条,贴顶全宽全程在场 | 「这次分三部分讲」;「接下来进入第二部分」；按常驻层偏好启用,启用时每期一张从0到片尾 | `chapters`(「章名 起始秒」`\|`分隔)、`accent`、`showProgress` |
| `pin-board` | half 人下沉 | 要点钉板 · 讲过的要点逐条钉在角落,全程不消失 | 「先记住这三个要点」;「前面说过的这点先留着」；短要点累积钉住,不承担数据图 | `theme`(底色(此卡独立生效))、`position`(落位)、`title`(章节标题(可空))、`subtitle`(强调副题(可空))、`items`(要点(\| 分隔,逐条落钉))、`stepMs`(每条落钉间隔(卡点用))、`accent`(强调色(副题)) |
| `caption-track` | still 不让 | 双语字幕层,底部居中全程在场 | 「我把整个过程讲给你听」;「接着看下一步」；辅助跟读,不是语义主卡;按偏好启用,全程一张,已有烧录字幕不叠 | `lines`(一行一条`起始\|结束\|中文\|英文`,中文夹`*关键词*`)、`accent`、`showEn`、`plateColor`(底板颜色)、`plateOpacity`(底板不透明度) |
| `caption-stream` | still 不让 | 字幕层 · 底部居中大字幕,遮罩上推入场、念到哪个字亮到哪个字,关键词变色弹一下,金句放大冲击带扫底条 | 「我把整个过程讲给你听」;「接着看下一步」；底部全程字幕层,逐字高亮、*关键词*到点变色、行首 ! 为金句加强;一张从 0 拉到片尾,换成金句卡的句子要从 lines 里删掉 | `lines`(字幕(一行一条 起始秒\|结束秒\|文本))、`charTimes`(逐字时间(可选,一行对应一条字幕))、`size`(字号)、`y`(底边距)、`plate`(深色底托) |

### 背景·衬底
| kind | 用途 | 触发条件 | 关键 params |
|---|---|---|---|
| `brand-backdrop` | still 不让 | 品牌底板 · 3D 网格 + 点阵 + 暖光的全屏背景板,垫在缩小的人物下面 | 「接下来我演示一下」;「我们把这块拆开看」；讲解/demo 段人物缩成小窗后,剩下的大片画面需要一层底,卡片和小窗都压在它上面;只要情绪色晕→`ambient-wash`,要飘光尘→`dust-field`,要压暗半边读字→`glass-pane` | `theme`(底色(此卡独立生效))、`accent`(网格 / 点阵 / 光团颜色)、`base`(底色)、`grid`(3D 网格浓度)、`gridSpeed`(网格推进速度)、`dots`(点阵浓度)、`glow`(暖光团)、`vignette`(四角压暗)、`dim`(整体浓度)、`pattern`(图案)、`density`(点阵密度) |
| `ambient-wash` | still 不让 | 氛围色洗:画面边缘泛语义色 | 「这一段说说遇到的问题」;「接下来终于有了转机」；仅辅助情绪,按偏好启用,每章一层,不计信息动作 | `style`(edges/left/right/top)、`strength`(0.2-0.35)、`accent`(=本章语义色) |
| `dust-field` | still 不让 | 尘埃流场 · 光尘缓缓上浮的全屏氛围底,分层做远近感 | 「回头看这段经历」;「最后让我们停一会儿」；安静氛围不承载信息,章节语义色用 `ambient-wash` | `theme`(底色(此卡独立生效))、`accent`(光尘颜色)、`count`(数量)、`rise`(上浮速度)、`drift`(横向漂移)、`size`(颗粒大小)、`glow`(发光)、`dim`(整体浓度) |
| `letter-glitch` | still 不让 | 字母矩阵背景 | 「背后是这套技术系统」;「进入程序运行的世界」；纯科技背景,仅B-roll,独占全屏 | `theme`(底色(此卡独立生效))、`flipMs`(翻动速度)、`density`(翻动密度)、`dim`(整体透明度) |
| `glass-pane` | still 不让 | 玻璃底幕 · 一侧黑玻璃渐变垫底,亮视频上给特效区压出暗底 | 「看这一侧的数据」;「重点是旁边这几项」；仅亮或花背景下垫底,一段一层,不是信息动作 | `theme`(底色(此卡独立生效))、`layer`(叠放层级)、`side`(落位)、`width`(宽度)、`strength`(浓度)、`blur`(背景虚化) |
| `frost-screen` | still 不让 | 全屏毛玻璃 · 整块画面虚化+黑/白玻璃底,让开顶部进度条 | 「先把注意力放在这个结论上」;「这里有个概念要说明」；原片压成全屏背景,避开章节条和字幕 | `tone`(玻璃底色)、`blur`(虚化程度)、`alpha`(玻璃底浓度)、`topSafe`(顶部让开(章节条 48px))、`bottomSafe`(底部让开(字幕)) |

### 技法 · 开源版
| kind | 用途 | 触发条件 | 关键 params |
|---|---|---|---|
| `pop-in` | still 不让 | 弹出 · 光环先荡开、词带着过冲弹到定稿位、小字随后浮上来 —— 需要「这个词自己蹦出来」的那一下,单个关键词、片头标题、口播里的重点词 | 口播说到这一段时配这张卡(pop-in):需要「这个词自己蹦出来」的那一下,单个关键词、片头标题、口播里的重点词 | `word`(弹出来的词)、`sub`(词下面那行小字)、`times`(弹起的秒) |
| `burst` | still 不让 | 爆发 · 一圈射线从词后面炸开、越过边缘淡掉,词自己再往前顶一点 —— 讲「突然炸了」「一下子爆了」那一下,数据暴涨、情绪爆发、结论砸下来 | 口播说到这一段时配这张卡(burst):讲「突然炸了」「一下子爆了」那一下,数据暴涨、情绪爆发、结论砸下来 | `word`(爆开的词)、`sub`(下面那行小字)、`period`(每隔几秒炸一次) |
| `line-draw` | still 不让 | 描线 · 外框自己一笔描出来、词浮进来、下划线从左划到右再点一个收笔点 —— 需要「划重点」「圈出来」那一下,讲一个词、一个结论、一条术语时最自然 | 口播说到这一段时配这张卡(line-draw):需要「划重点」「圈出来」那一下,讲一个词、一个结论、一条术语时最自然 | `word`(框里的词)、`sub`(框下面那行小字)、`times`(开始画的秒) |
| `mask-reveal` | still 不让 | 遮罩揭示 · 一道亮边从左边推过去,词跟着它的尾迹一点点露出来,推完亮边自己消失 —— 讲「真相慢慢露出来」「把话说开」,比整块弹出更有悬念 | 口播说到这一段时配这张卡(mask-reveal):讲「真相慢慢露出来」「把话说开」,比整块弹出更有悬念 | `word`(被揭示的词)、`sub`(词下面那行小字)、`times`(开始揭示的秒) |
| `squash-stretch` | still 不让 | 挤压拉伸 · 球被重力拽下来、落地压扁、再弹回原来的样子,带一点衰减晃动 —— 讲「砸下来」「扛住了」「有惊无险」,想给数字或结论一点物理重量时用 | 口播说到这一段时配这张卡(squash-stretch):讲「砸下来」「扛住了」「有惊无险」,想给数字或结论一点物理重量时用 | `word`(落地后出现的词)、`sub`(下面那行小字)、`times`(开始下落的秒) |
| `impact-shake` | still 不让 | 撞击抖动 · 一句话先砸到位,然后每隔几秒被撞一次,画面跟着晃、冲击环往外荡一下就散 —— 讲「这一下很重」「被砸醒了」「别当没看见」,适合强结论和坏消息 | 口播说到这一段时配这张卡(impact-shake):讲「这一下很重」「被砸醒了」「别当没看见」,适合强结论和坏消息 | `word`(被砸中的短句)、`sub`(舞台下那行小字)、`period`(每隔几秒砸一次) |
| `bounce` | still 不让 | 弹跳 · 球一次次落回地面,落地瞬间压扁、离地时拉回原形,影子跟着缩放 —— 讲「反复」「起起落落」「又回到原点」,也可以单纯用来撑住「一直在动」的段落 | 口播说到这一段时配这张卡(bounce):讲「反复」「起起落落」「又回到原点」,也可以单纯用来撑住「一直在动」的段落 | `word`(球上那行字)、`sub`(舞台下那行小字)、`period`(跳一次几秒) |
| `pulse` | still 不让 | 脉动 · 圆心紧一下就松,外圈一波波荡出去、越远越淡 —— 讲「还在跳」「活着」「一直在发生」,常用来给一句短结论添呼吸 | 口播说到这一段时配这张卡(pulse):讲「还在跳」「活着」「一直在发生」,常用来给一句短结论添呼吸 | `word`(圆心那个词)、`sub`(舞台下那行小字)、`period`(一拍几秒) |
| `typewriter` | still 不让 | 打字机 · 一行行自己敲出来,敲到哪光标跟到哪,打完停一下再敲下一行 —— 讲「照着念一遍」「把这句话原样摆出来」,口播里的原话、引用、命令行都用得上 | 口播说到这一段时配这张卡(typewriter):讲「照着念一遍」「把这句话原样摆出来」,口播里的原话、引用、命令行都用得上 | `text`(要打的字(换行 = 多行))、`sub`(下面那行小字)、`cps`(每秒打几个字)、`times`(开打的秒) |
| `kinetic-type` | still 不让 | 动态字体 · 几个词大小不一,一个个砸进来停在自己那一拍,当前那个亮、前一个压暗 —— 讲「三个词拍死一件事」「口号一句句顶上来」,节奏感强的结论页 | 口播说到这一段时配这张卡(kinetic-type):讲「三个词拍死一件事」「口号一句句顶上来」,节奏感强的结论页 | `words`(一排词(\| 分隔,最多 4 个))、`sub`(下面那行小字)、`times`(每个词砸进来的秒(\| 分隔)) |
| `wave-text` | still 不让 | 波浪字 · 一句话的每个字按延迟相位各自上下起伏,像水波一样从左边传过来 —— 讲「情绪起伏」「一直在动」「松弛感」,适合轻松、口语化的段落 | 口播说到这一段时配这张卡(wave-text):讲「情绪起伏」「一直在动」「松弛感」,适合轻松、口语化的段落 | `word`(起伏的那句话)、`sub`(舞台下那行小字)、`amp`(波有多高) |
| `text-on-path` | still 不让 | 路径文字 · 一句话沿着一条弧线排开,弧线先自己画出来,字再顺着它露出来 —— 讲「顺着这个思路」「一路下来」「不是直的」,给流程和趋势一点方向感 | 口播说到这一段时配这张卡(text-on-path):讲「顺着这个思路」「一路下来」「不是直的」,给流程和趋势一点方向感 | `word`(沿弧线走的那句话)、`sub`(舞台下那行小字)、`size`(文字字号) |
| `variable-font` | still 不让 | 可变字重 · 同一句话在字重、字宽、字距上连续变化,读数条跟着走 —— 讲「从轻到重」「强调的力度」「一点点加上去」,比换字体的硬切更顺 | 口播说到这一段时配这张卡(variable-font):讲「从轻到重」「强调的力度」「一点点加上去」,比换字体的硬切更顺 | `word`(被调的词)、`sub`(舞台下那行小字)、`speed`(变化快慢) |
| `text-mask` | still 不让 | 文字遮罩 · 字被挖空,后面的渐变在里面慢慢流动,像字里装了光 —— 讲「这里面有东西」「看不见但一直在流」,给抽象、质感、品牌感段落用 | 口播说到这一段时配这张卡(text-mask):讲「这里面有东西」「看不见但一直在流」,给抽象、质感、品牌感段落用 | `word`(用来当遮罩的字)、`sub`(舞台下那行小字)、`period`(扫过几秒一轮) |
| `text-scramble` | still 不让 | 乱码定格 · 一堆乱码字符从左往右一个字一个字定成正文,定住那一下闪个强调色 —— 讲「解密」「猜到了」「从一堆噪音里找出那句话」,猜谜式的揭秘很抓人 | 口播说到这一段时配这张卡(text-scramble):讲「解密」「猜到了」「从一堆噪音里找出那句话」,猜谜式的揭秘很抓人 | `word`(最终收敛出来的词)、`sub`(舞台下那行小字)、`rate`(乱码每秒跳几次) |
| `glitch-text` | still 不让 | 故障字 · 词被横向撕成几片、红蓝色差偶尔错开,一秒只抖几次,其余时间是干净的 —— 讲「系统出错了」「别信这个数字」「这里不对劲」,给反差和质疑一个画面 | 口播说到这一段时配这张卡(glitch-text):讲「系统出错了」「别信这个数字」「这里不对劲」,给反差和质疑一个画面 | `word`(被抖的词)、`sub`(舞台下那行小字)、`rate`(一秒抖几次) |
| `light-sweep-move` | still 不让 | 光扫 · 一道斜光从字上掠过去,被扫到的那几笔才亮,过去又暗回来 —— 讲「被点亮」「一下子看清楚」「重点就在这几个字上」 | 口播说到这一段时配这张卡(light-sweep-move):讲「被点亮」「一下子看清楚」「重点就在这几个字上」 | `word`(被扫亮的词)、`sub`(舞台下那行小字)、`period`(扫一趟几秒) |
| `shape-morph` | still 不让 | 形状变形 · 同一个形状在方、星、圆之间一点点长成另一个样子,中间那个词始终在 —— 讲「换个角度就是另一回事」「形式变了内核没变」「同一个东西的三种解法」 | 口播说到这一段时配这张卡(shape-morph):讲「换个角度就是另一回事」「形式变了内核没变」「同一个东西的三种解法」 | `word`(形状中间的词)、`sub`(舞台下那行小字)、`period`(形变一轮几秒) |
| `liquid-motion` | still 不让 | 液态流动 · 一块液体自己在变形,角一直换位置,旁边两滴跟着晃 —— 讲「正在变化中」「说不清但确实在动」,给抽象趋势、情绪、不确定性一个形状 | 口播说到这一段时配这张卡(liquid-motion):讲「正在变化中」「说不清但确实在动」,给抽象趋势、情绪、不确定性一个形状 | `word`(液体里那行字)、`sub`(舞台下那行小字)、`speed`(流动快慢) |
| `particles` | still 不让 | 粒子场 · 一片细小的光点各自缓慢漂移、明暗不同,中间浮着一句话 —— 讲「趋势在酝酿」「细节很多但方向一致」「还没成形的机会」 | 口播说到这一段时配这张卡(particles):讲「趋势在酝酿」「细节很多但方向一致」「还没成形的机会」 | `word`(粒子中央那句)、`sub`(舞台下那行小字)、`count`(粒子数量) |
| `parallax` | still 不让 | 视差 · 后面三层按不同速度横向移动,越靠前动的越多,画面立刻有了纵深 —— 讲「一层套一层」「背后还有别的东西」「从表面看到深处」 | 口播说到这一段时配这张卡(parallax):讲「一层套一层」「背后还有别的东西」「从表面看到深处」 | `word`(最前面那层大字)、`sub`(舞台下那行小字)、`depth`(三层各差多少) |
| `wiggle` | still 不让 | 摇摆 · 一块牌子挂在钉子上,一直轻轻晃,幅度不大但永远不停,像被风吹着 —— 讲「还不稳」「悬着」「随时会变」,也可以让静态画面别太死 | 口播说到这一段时配这张卡(wiggle):讲「还不稳」「悬着」「随时会变」,也可以让静态画面别太死 | `word`(挂着摆的那个词)、`sub`(舞台下那行小字)、`deg`(摆在几度以内) |
| `repeater` | still 不让 | 阵列复制 · 一个格子按顺序复制成整片阵列,一格接一格冒出来,最后一起轻轻呼吸 —— 讲「规模」「批量」「一个人变成了很多人」,数字很小时用它能先把体量感做出来 | 口播说到这一段时配这张卡(repeater):讲「规模」「批量」「一个人变成了很多人」,数字很小时用它能先把体量感做出来 | `word`(阵列上方那句话)、`sub`(舞台下那行小字)、`stagger`(每格差几秒) |
| `kaleidoscope` | still 不让 | 万花筒 · 同一组碎片镜像复制成八条臂,整体慢慢转,中心一句话 —— 讲「同一件事的很多面」「怎么看都对」「思路在打转」,抽象、重复、循环的段落用 | 口播说到这一段时配这张卡(kaleidoscope):讲「同一件事的很多面」「怎么看都对」「思路在打转」,抽象、重复、循环的段落用 | `word`(万花筒中间那句话)、`sub`(舞台下那行小字)、`speed`(转得多快) |
| `line-boil` | still 不让 | 线条沸腾 · 手画的框一秒重画 12 次,每一格轮廓都差一点点,像手绘动画在呼吸 —— 讲「不是精修的」「带点手作感」「活的」,给严肃内容加一点人味 | 口播说到这一段时配这张卡(line-boil):讲「不是精修的」「带点手作感」「活的」,给严肃内容加一点人味 | `word`(框里的词)、`sub`(舞台下那行小字)、`boil`(抖多厉害) |
| `pixelate` | still 不让 | 像素化收敛 · 每个格子把字放大好几倍、各露出一小块,格子一路收到 1 倍,碎块就拼回完整句子,过一会再散开 —— 讲「终于看清了」「打了码」「从模糊到清晰」 | 口播说到这一段时配这张卡(pixelate):讲「终于看清了」「打了码」「从模糊到清晰」 | `word`(从马赛克里浮出来的词)、`sub`(舞台下那行小字)、`period`(一轮几秒) |
| `motion-trail` | still 不让 | 运动拖尾 · 一句话带着四层逐渐变淡的残影横向掠过,跑得越快拖尾越长,停下就收没 —— 讲「一路冲过去」「速度感」「这几年怎么过来的」 | 口播说到这一段时配这张卡(motion-trail):讲「一路冲过去」「速度感」「这几年怎么过来的」 | `word`(带着拖尾跑的短句)、`sub`(舞台下那行小字)、`period`(一趟来回几秒) |
| `flip-card` | still 不让 | 翻牌 · 一张牌绕竖轴翻过去,背面写着另一句话,停一下再翻回来 —— 讲「另一面」「换个说法」「同一件事的两个角度」,前后两句要短且对照 | 口播说到这一段时配这张卡(flip-card):讲「另一面」「换个说法」「同一件事的两个角度」,前后两句要短且对照 | `front`(正面那句)、`back`(反面那句)、`period`(一次翻面几秒) |
| `motion-path` | still 不让 | 运动路径 · 曲线先自己画出来,一个点沿着它走、尾巴跟着收,到终点停住 —— 讲「顺着这条路走」「路径本身比终点重要」「过程是这样的」 | 口播说到这一段时配这张卡(motion-path):讲「顺着这条路走」「路径本身比终点重要」「过程是这样的」 | `word`(路上那句话)、`sub`(舞台下那行小字)、`period`(走完一趟几秒) |
| `ping-pong` | still 不让 | 来回 · 一块牌子在两端之间来回走,每到一个端点都停一下再折回 —— 讲「反复拉扯」「你推我挡」「一直在这个区间」,很适合讲争论、拉扯、内耗 | 口播说到这一段时配这张卡(ping-pong):讲「反复拉扯」「你推我挡」「一直在这个区间」,很适合讲争论、拉扯、内耗 | `word`(来回的那个词)、`sub`(舞台下那行小字)、`period`(一个来回几秒) |
| `stop-motion` | still 不让 | 定格 · 东西一格一格地挪过去,每格之间还差一点点位置,像手工摆拍出来的 —— 讲「一点点磨出来的」「笨办法但有手感」,也适合做复古、手作、慢工出细活的段落 | 口播说到这一段时配这张卡(stop-motion):讲「一点点磨出来的」「笨办法但有手感」,也适合做复古、手作、慢工出细活的段落 | `word`(一格一格挪的那个词)、`sub`(舞台下那行小字)、`fps`(一秒几格) |
| `shatter` | still 不让 | 碎裂 · 一句话沿竖缝被切成几片,片各飞一段、歪一下,又自己合回来 —— 讲「碎了」「撑不住了」「这些是拼起来的」,情绪冲击强的段落用 | 口播说到这一段时配这张卡(shatter):讲「碎了」「撑不住了」「这些是拼起来的」,情绪冲击强的段落用 | `word`(碎开又合上的词)、`sub`(舞台下那行小字)、`period`(一轮几秒) |
| `exploded-view` | still 不让 | 爆炸图 · 三层叠在一起的东西沿竖轴拆开,层与层之间露出缝、标上层名,再合回去 —— 讲「拆开看」「里面有三层」「结构是这样的」,讲架构、产品、方案最直观 | 口播说到这一段时配这张卡(exploded-view):讲「拆开看」「里面有三层」「结构是这样的」,讲架构、产品、方案最直观 | `word`(拆开后中间那行字)、`sub`(舞台下那行小字)、`period`(一轮几秒) |
| `split-screen` | still 不让 | 分屏 · 画面中间裂开一条缝,左右两半各退一步,一边一件事并排摆着 —— 讲「两边」「同时发生」「同一个问题的两套说法」,比并排卡片更有对抗感 | 口播说到这一段时配这张卡(split-screen):讲「两边」「同时发生」「同一个问题的两套说法」,比并排卡片更有对抗感 | `left`(左半边)、`right`(右半边)、`sub`(舞台下那行小字) |

### 叙事技法 · 开源版
| kind | 用途 | 触发条件 | 关键 params |
|---|---|---|---|
| `agent-timeline` | still 不让 | 执行进度 · 一列步骤逐条落位,已完成打勾并扩一圈光、进行中带低频呼吸环、未到的不剧透;圆点之间用短连线串起来,线跟着下一步一起亮 —— 讲「这套流程跑起来长什么样」「AI 刚才做了哪几步」,比章节大纲式的 step-timeline 更强调「正在跑」 | 口播说到这一段时配这张卡(agent-timeline):讲「这套流程跑起来长什么样」「AI 刚才做了哪几步」,比章节大纲式的 step-timeline 更强调「正在跑」 | `title`(标题(*词* 强调色))、`note`(标题下小字(空 = 不要))、`steps`(步骤:每行一条,行首 ✓ / ▶ / - 定状态;可用 \| 分出行名与补一句(最多 5 步))、`times`(每步落位秒(\| 分隔))、`footer`(收尾小字(空 = 不要)) |
| `bar-line-combo` | still 不让 | 柱线复合图 · 柱子一根根长起来,折线随后从左往右描过去、圆点一个个点上去 —— 讲「量和率的对比」:播放量在涨、转化率却没跟上,两个量纲不同也能放一张图 | 口播说到这一段时配这张卡(bar-line-combo):讲「量和率的对比」:播放量在涨、转化率却没跟上,两个量纲不同也能放一张图 | `title`(标题(*词* 强调色))、`note`(标题下小字(空 = 不要))、`items`(每行「标签\|柱值\|线值」(最多 6 行))、`barLabel`(柱子说法(图例))、`lineLabel`(折线说法(图例))、`times`(每根柱子长起的秒(\| 分隔)) |
| `bubble-cloud` | still 不让 | 气泡图 · 一堆大小不一的泡错落冒出来,面积按数值定,还各自轻轻浮着 —— 讲「这几个东西的量级差多少」「一堆话题谁更热」,不需要坐标轴也能看出轻重 | 口播说到这一段时配这张卡(bubble-cloud):讲「这几个东西的量级差多少」「一堆话题谁更热」,不需要坐标轴也能看出轻重 | `title`(标题(*词* 强调色))、`note`(标题下小字(空 = 不要))、`items`(每行「名称\|数值」(最多 7 个))、`times`(每个泡起来的秒(\| 分隔)) |
| `callout-stream` | still 不让 | 流式输出 · 一个终端窗口,内容按每秒字数逐字打出来,现行行带提示符与闪烁光标 —— 讲「AI 在做什么」「命令行跑了什么」「日志怎么一行行长出来」,是平面版的过程演示,不占全屏 | 口播说到这一段时配这张卡(callout-stream):讲「AI 在做什么」「命令行跑了什么」「日志怎么一行行长出来」,是平面版的过程演示,不占全屏 | `title`(窗体顶栏标题(空 = 不要))、`prompt`(提示符(只出现在正在输出的那行))、`lines`(输出的每一行(换行分隔,最多 6 行))、`times`(每行开始打字的秒(\| 分隔))、`cps`(每秒打几个字)、`note`(窗体下小字(空 = 不要)) |
| `causal-chain` | still 不让 | 因果链 · 环节框带过冲落位,文字晚半拍跟上,前一个落定箭头才长向后一个,箭头到位才轮到下一格 —— 讲「为什么会这样」「一件事怎么带出下一件」,强调的是一条链而不是并列的步骤 | 口播说到这一段时配这张卡(causal-chain):讲「为什么会这样」「一件事怎么带出下一件」,强调的是一条链而不是并列的步骤 | `title`(标题(*词* 强调色))、`note`(标题下小字(空 = 不要))、`links`(环节:每行「环节名\|一句说明」(最多 4 个))、`times`(每个环节亮起的秒(\| 分隔)) |
| `check-matrix` | still 不让 | 对比矩阵 · 几行对比项 × 几列方案,行名从左边滑入、值列逐格晚半拍跟上,✓ 弹出时底色亮一下再退,可整列高亮 —— 讲「三个方案怎么选」「这几家差在哪」,比两方对撞的 versus-card 多一路 | 口播说到这一段时配这张卡(check-matrix):讲「三个方案怎么选」「这几家差在哪」,比两方对撞的 versus-card 多一路 | `title`(标题(*词* 强调色))、`note`(标题下小字(空 = 不要))、`cols`(列名(方案,\| 分隔,最多 4 列))、`rows`(行:每行「行名\|值\|值…」,换行分隔(最多 7 行;✓ / — 会自动变色))、`times`(每行亮起秒(\| 分隔))、`hotCol`(高亮第几列(0 = 不高亮)) |
| `concentric-rings` | still 不让 | 同心圆 · 由外向内一环环画出来,右侧同步挂上每条的说法,已画完的外圈自动退到背景 —— 讲「从大盘到核心」「影响圈层」「越往里越具体」,比金字塔更适合讲「包围关系」 | 口播说到这一段时配这张卡(concentric-rings):讲「从大盘到核心」「影响圈层」「越往里越具体」,比金字塔更适合讲「包围关系」 | `title`(标题(*词* 强调色))、`note`(标题下小字(空 = 不要))、`items`(每行「环名\|说明」,第一行 = 最外圈(最多 5 环))、`times`(每环画出的秒(\| 分隔)) |
| `cycle-loop` | still 不让 | 循环图 · 阶段一个个落在环上,顺时针的箭头随后把环接起来 —— 讲「这套流程是转圈的」「什么时候回到起点」「飞轮怎么越转越快」,不是一条直线,而是闭合的一件事 | 口播说到这一段时配这张卡(cycle-loop):讲「这套流程是转圈的」「什么时候回到起点」「飞轮怎么越转越快」,不是一条直线,而是闭合的一件事 | `title`(标题(*词* 强调色))、`note`(标题下小字(空 = 不要))、`items`(阶段(\| 分隔,3-6 个,每个 2-4 字))、`center`(中心那句)、`times`(每个阶段亮起的秒(\| 分隔)) |
| `fishbone` | still 不让 | 鱼骨图 · 一根主脊横向长出来,鱼骨上下交替斜插上去、骨头上挂原因 —— 讲「这事为什么不顺」「问题出在哪几块」,归因类内容用这张比列表更狠 | 口播说到这一段时配这张卡(fishbone):讲「这事为什么不顺」「问题出在哪几块」,归因类内容用这张比列表更狠 | `title`(标题(= 鱼头的问题,*词* 强调色))、`note`(标题下小字(空 = 不要))、`bones`(每行「类别>细节1\|细节2」(最多 4 根,自动分上下))、`times`(每根鱼骨长出的秒(\| 分隔)) |
| `funnel-steps` | still 不让 | 漏斗图 · 一层层从上往下收窄,每层落定时亮一下,右侧带占首层百分比 —— 讲「从看到到做完,人是怎么一层层漏掉的」,转化、留存、筛选流程都适用 | 口播说到这一段时配这张卡(funnel-steps):讲「从看到到做完,人是怎么一层层漏掉的」,转化、留存、筛选流程都适用 | `title`(标题(*词* 强调色))、`note`(标题下小字(空 = 不要))、`items`(每行「阶段\|数值」,从上往下(最多 5 层))、`times`(每层落定的秒(\| 分隔)) |
| `gantt-track` | still 不让 | 甘特图 · 每行任务的条从起点往右长出来,轴上有刻度,直接看出谁先谁后、哪几段并行 —— 讲「这事要多久」「哪几步能同时做」「排期卡在谁身上」,做计划类内容的主力卡 | 口播说到这一段时配这张卡(gantt-track):讲「这事要多久」「哪几步能同时做」「排期卡在谁身上」,做计划类内容的主力卡 | `title`(标题(*词* 强调色))、`note`(标题下小字(空 = 不要))、`items`(每行「任务\|开始\|时长」(最多 6 行))、`unit`(时间单位(轴尾小字))、`times`(每根条长出的秒(\| 分隔)) |
| `heat-grid` | still 不让 | 热力图 · 一格一格缩着冒出来、热度随后补上颜色,数值越高那块越亮 —— 讲「哪个时段最忙」「哪几天最热」「哪一类最多」,一堆数字看趋势最省事的一张 | 口播说到这一段时配这张卡(heat-grid):讲「哪个时段最忙」「哪几天最热」「哪一类最多」,一堆数字看趋势最省事的一张 | `title`(标题(*词* 强调色))、`note`(标题下小字(空 = 不要))、`cols`(列名(\| 分隔,最多 6 列))、`rows`(每行「行名\|数\|数…」(最多 6 行))、`times`(每行亮起的秒(\| 分隔))、`showValue`(格子里写数字) |
| `journey-map` | still 不让 | 旅程图 · 阶段依次落在横轴上,情绪曲线把点连起来,高低直接写成「爽点 / 卡 / 崩点」 —— 讲「用户一路走下来什么时候卡住」「体验在哪一步掉下去」,复盘流程最直观的一张 | 口播说到这一段时配这张卡(journey-map):讲「用户一路走下来什么时候卡住」「体验在哪一步掉下去」,复盘流程最直观的一张 | `title`(标题(*词* 强调色))、`note`(标题下小字(空 = 不要))、`items`(每行「阶段\|情绪」,情绪 -2 到 2(最多 6 段))、`times`(每段点亮的秒(\| 分隔)) |
| `logic-tree` | still 不让 | 逻辑树 · 一句结论挂在顶上,横杆铺开、竖杆落下来,每个分支名弹出后再一条条长出叶子 —— 讲「为什么」「拆成几个原因」「这事分哪几块」,把并列关系摆成一棵树 | 口播说到这一段时配这张卡(logic-tree):讲「为什么」「拆成几个原因」「这事分哪几块」,把并列关系摆成一棵树 | `title`(标题(*词* 强调色))、`note`(标题下小字(空 = 不要))、`root`(顶部结论)、`branches`(每行「分支名>叶1\|叶2」(最多 4 行))、`times`(每个分支亮起的秒(\| 分隔)) |
| `mind-map` | still 不让 | 思维导图 · 中心词先亮,曲线一条条甩向左右两侧,分支节点弹出来、小字随后补上 —— 讲「围绕一个概念发散」「一张图看懂涉及哪些方面」,比 logic-tree 更自由、不是严格层级 | 口播说到这一段时配这张卡(mind-map):讲「围绕一个概念发散」「一张图看懂涉及哪些方面」,比 logic-tree 更自由、不是严格层级 | `title`(标题(*词* 强调色))、`note`(标题下小字(空 = 不要))、`center`(中心词)、`items`(每行「分支>子1\|子2」(最多 5 行,左右交替))、`times`(每个分支伸出的秒(\| 分隔)) |
| `pyramid-stack` | still 不让 | 金字塔 · 底座先垒上去、一层层往上收窄,塔尖压轴落定,每层落地时亮一下 —— 讲「由下往上的层级」「从基础到结论」「优先级从高到低」,一眼看出哪层是根 | 口播说到这一段时配这张卡(pyramid-stack):讲「由下往上的层级」「从基础到结论」「优先级从高到低」,一眼看出哪层是根 | `title`(标题(*词* 强调色))、`note`(标题下小字(空 = 不要))、`layers`(每行「层名\|小字」,第一行 = 塔尖(最多 5 层))、`times`(每层亮起的秒(\| 分隔,按塔尖往下)) |
| `quadrant-map` | still 不让 | 象限定位 · 坐标系先画出来(框轻放大、十字从中间长出去),点再弹簧落位、标签晚半拍推开,我方点带呼吸光环 —— 讲「谁在哪一格」「我们凭什么站这个位置」,比两方对撞的 versus-card 更适合多对象定位 | 口播说到这一段时配这张卡(quadrant-map):讲「谁在哪一格」「我们凭什么站这个位置」,比两方对撞的 versus-card 更适合多对象定位 | `title`(标题(*词* 强调色))、`note`(标题下小字(空 = 不要))、`xLabel`(横轴名(右下))、`yLabel`(纵轴名(左侧竖排))、`cornerLabels`(四角标签:左上\|右上\|左下\|右下(留空 = 不要))、`points`(每个点一行:名称\|横 0-100\|纵 0-100\|1 = 我方(最多 6 个))、`times`(每个点弹进来的秒(\| 分隔)) |
| `stat-duo` | still 不让 | 双数字对照 · 两个数字并排滚上去,标签在下面,可指定哪一边赢(数字与底线换成强调色) —— 讲「我们 vs 他们」「上个月 vs 这个月」这类只有两个数的对照,比大字号单值的 stat-proof 省一半画面 | 口播说到这一段时配这张卡(stat-duo):讲「我们 vs 他们」「上个月 vs 这个月」这类只有两个数的对照,比大字号单值的 stat-proof 省一半画面 | `title`(标题(*词* 强调色))、`note`(标题下小字(空 = 不要))、`aLabel`(左列说明)、`aValue`(左列数值)、`aUnit`(左列单位(可空))、`bLabel`(右列说明)、`bValue`(右列数值)、`bUnit`(右列单位(可空))、`winner`(高亮哪一边)、`times`(卡点秒:左起\|右起\|判定) |
| `swim-lanes` | still 不让 | 泳道图 · 几条泳道先挂上名字,每行的步骤一个个往右落、箭头随后接上 —— 讲「谁负责哪几步」「多方怎么交接」「一条流程横跨几个角色」,分工和协作最清楚的一张 | 口播说到这一段时配这张卡(swim-lanes):讲「谁负责哪几步」「多方怎么交接」「一条流程横跨几个角色」,分工和协作最清楚的一张 | `title`(标题(*词* 强调色))、`note`(标题下小字(空 = 不要))、`lanes`(每行「泳道名>步骤1\|步骤2\|步骤3」(最多 4 条))、`times`(每条泳道亮起的秒(\| 分隔)) |
| `timeline-rail` | still 不让 | 横向时间轴 · 横轨先长出来,节点带过冲钉上去并扩一圈光,标签晚半拍滑入、上下交错,走过的轨段平滑滑到当前节点 —— 讲「发展历程」「接下来的几个节点」这类有先后又有时间刻度的事 | 口播说到这一段时配这张卡(timeline-rail):讲「发展历程」「接下来的几个节点」这类有先后又有时间刻度的事 | `title`(标题(*词* 强调色))、`note`(标题下小字(空 = 不要))、`nodes`(节点:每行「时间标签\|标题」(最多 4 个))、`times`(每个节点亮起的秒(\| 分隔)) |
| `treemap-tiles` | still 不让 | 矩形树图 · 一整块按占比切成大小不一的瓷砖,一块块弹着落定,大块标名字和小字占比 —— 讲「这几块凑成一个整体,谁占的地盘最大」,比饼图更适合块多、还要读名字的场合 | 口播说到这一段时配这张卡(treemap-tiles):讲「这几块凑成一个整体,谁占的地盘最大」,比饼图更适合块多、还要读名字的场合 | `title`(标题(*词* 强调色))、`note`(标题下小字(空 = 不要))、`items`(每行「名称\|数值」(最多 8 块))、`times`(每块落位的秒(\| 分隔)) |
| `venn-set` | still 不让 | 韦恩图 · 两三个集合各画一个圈,边界自己描出来、名字随后浮上,交集用强调色椭圆点出来 —— 讲「这两件事的共同点」「三方需求重叠在哪」,一句话说清「又有又」的关系 | 口播说到这一段时配这张卡(venn-set):讲「这两件事的共同点」「三方需求重叠在哪」,一句话说清「又有又」的关系 | `title`(标题(*词* 强调色))、`note`(标题下小字(空 = 不要))、`sets`(集合名(\| 分隔,2 个=双圆 / 3 个=三圆))、`core`(交集里的话)、`times`(每圆画出的秒(\| 分隔)) |
<!-- CARDS:AUTO-END -->

## 火柴人动作表(`stick-fall` 专用)

<!-- STICK:AUTO-BEGIN 由 `npm run sync:cards` 从 stickPoses.ts 生成,别手改。 -->

`stick-fall` 不是固定的一出戏,是把下面的动作按时间串起来。
剧本写在 `acts` 参数里,**一行一拍**:

```
0|举相机拍
3|跪
4.4|趴
```

格式 `秒|动作`,秒是相对这张卡 start 的时间。要带道具写 `秒|动作+道具`,
举相机拍、坐、扛、推这四个不写也会自动配上道具,写 `+无` 可以去掉。
背景由 `scene` 定:素材堆(越堆越高)/ 赛道(地面往后滚)/ 无。

**选动作看「口播说法」那一列** —— 用户原话里出现类似的意思就用对应动作。
标了「循环」的会自己来回演(跑、走、鼓掌这些),适合放在一段话的持续状态上。

| 动作 | 中文名 | 口播说法 | |
|---|---|---|---|
| `stand` | 站 | 待机 |  |
| `walk` | 走 | 日常 | 循环 |
| `run` | 跑 | 连轴转 | 循环 |
| `sprint` | 冲刺 | 赶死线 | 循环 |
| `squat` | 蹲 | 蹲下看 |  |
| `kneel` | 跪 | 跪了 |  |
| `lie` | 趴 | 累趴了 |  |
| `sit` | 坐 | 坐下来 |  |
| `bend` | 弯腰 | 翻找 |  |
| `raise` | 举手 | 我来 |  |
| `cheer` | 欢呼 | 爽了 | 循环 |
| `shrug` | 摊手 | 我能怎么办 |  |
| `scratch` | 挠头 | 想不通 | 循环 |
| `push` | 推 | 推不动 | 循环 |
| `carry` | 扛 | 扛着干 |  |
| `jump` | 跳 | 上头了 | 循环 |
| `fall` | 摔 | 翻车 |  |
| `shoot` | 举相机拍 | 一直拍 |  |
| `facepalm` | 扶额 | 无语 / 醉了 / 服了 |  |
| `coverface` | 捂脸 | 社死 / 尴尬到抠地 |  |
| `flop` | 躺平 | 躺平 / 摆烂 |  |
| `curl` | 抱头蹲 | 破防 / emo 了 |  |
| `surrender` | 投降 | 我不干了 / 认输 |  |
| `beg` | 跪求 | 求求了 / 卑微 |  |
| `clap` | 鼓掌 | 牛 / 鼓掌 | 循环 |
| `wave` | 摆手 | 算了 / 不要 | 循环 |
| `akimbo` | 叉腰 | 理直气壮 / 得意 |  |
| `foldarms` | 抱臂 | 看戏 / 我不信 |  |

### 道具

同样**看「口播说法」选**。道具挂在身上跟着动作走,挂点是自动的。

| 道具 | 中文名 | 口播说法 | 挂在哪 |
|---|---|---|---|
| `camera` | 相机 | 拍视频 / 一直拍 / 录素材 | 双手中间 |
| `phone` | 手机 | 刷手机 / 看消息 / 盯着屏幕 | 手上 |
| `laptop` | 电脑 | 干活 / 写东西 / 剪片子 / 敲代码 | 双手中间 |
| `coffee` | 咖啡 | 提神 / 熬夜 / 续命 / 歇一下 | 手上 |
| `book` | 书 | 读书 / 学东西 / 查资料 | 手上 |
| `mic` | 麦克风 | 口播 / 开麦 / 录音 / 讲给你听 | 手上 |
| `paper` | 稿纸 | 写稿 / 改稿 / 列清单 | 手上 |
| `bulb` | 灯泡 | 想通了 / 有灵感 / 开窍 / 原来如此 | 头顶 |
| `money` | 钱 | 赚钱 / 花钱 / 成本 / 变现 | 手上 |
| `clock` | 闹钟 | 赶时间 / deadline / 又熬到几点 | 头顶 |
| `trophy` | 奖杯 | 拿到结果 / 成了 / 拿奖 | 手上 |
| `bag` | 购物袋 | 买买买 / 剁手 / 下单了 | 手上 |
| `box` | 箱子 | 搬东西 / 扛着干 / 一堆活 | 手上 |
| `cone` | 冰淇淋 | 犒劳自己 / 爽 / 奖励一下 | 手上 |
| `chair` | 椅子 | 坐下来 / 歇着 | 地面 |
| `rock` | 大石头 | 推不动 / 太沉了 / 卡在这 | 地面 |

编剧本的三个例子:

```
素材越堆越高最后累趴   scene=素材堆   0|举相机拍 / 3|跪 / 4.4|趴
让大模型无限跑到跑不动   scene=赛道     0|跑 / 4|走 / 5.6|趴
无语到直接躺平          scene=无       0|扶额 / 1.8|投降 / 3.4|躺平
```

<!-- STICK:AUTO-END -->

## 示例(输入 → 输出)

输入 SRT 片段:
```
1
00:00:00,500 --> 00:00:03,800
你有没有这样的感觉,明明每天都在学习

2
00:00:03,800 --> 00:00:07,200
总依旧觉得一无所获

3
00:00:07,200 --> 00:00:12,000
收藏了,不等于学习了。摄取了,不等于内化了
```

输出 JSON 片段(完整交付还须附上节拍表、素材清单和校验说明):
```json
{
  "version": 1,
  "theme": "dark",
  "emph": "plate",
  "breath": true,
  "cards": [
    {
      "id": "card-1",
      "kind": "kinetic-words",
      "start": 0.5,
      "end": 7.2,
      "params": {
        "chunks": "明明每天|都在学习|却依旧觉得|*一无所获*",
        "holdMs": 800,
        "accent": "pink",
        "position": "center"
      }
    },
    {
      "id": "card-2",
      "kind": "strike-flip",
      "start": 7.2,
      "end": 12.0,
      "params": {
        "aText": "收藏了 = 学习了",
        "bText": "收藏 ≠ 内化",
        "strikeAtMs": 1600,
        "accent": "pink",
        "position": "center"
      }
    }
  ]
}
```

## 指定卡片(用户点单,优先级最高)

用户可以在给 SRT 的同时**指定某段话用某张卡**,支持三种写法(可混用、可一次点多单):

- **按原话**:「"收藏了不等于学习了"这句用 strike-flip」→ 在 SRT 里全文检索这句话(允许近似匹配),用它所在字幕条的真实起止时间。
- **按时间**:「2:10-2:25 用 versus-card」→ 直接用给定区间(换算成秒)。
- **按内容描述**:「讲三个痛点那段用 pain-points」「演示 Obsidian 那段用 cam-pan」→ 先在 SRT 里定位该语义段,再套卡。

处理规则:
1. **点单必须服从**:指定的段落用指定的 kind,即使【图形优先】会选别的卡;其余没点单的段落照常自动编排。
2. 内容仍要按该卡的形态**重新提炼**(词块/条目/节奏参数照【卡内节奏必须卡点】用 SRT 推算),不是把原话搬上去。
3. 点单的卡与自动编排的卡冲突时(同屏同落位/与独占全屏卡重叠),**挪自动卡,不动点单卡**。
4. 指定的 kind 不在卡片库里时,不要硬造:回复一句说明,并推荐 1-2 个最接近的卡让用户选。
5. 找不到指定的那句话/那个时间段时,先问,不要猜。

## 加密(只增不改)

当用户给出**已调好的 overlay JSON + SRT** 并要求「加密/再丰盛一点/多出些卡」时:

1. **已有的卡一张不动**(id/时间/参数原样保留)——那是用户手调过的。
2. 只在**空隙和薄弱段**插入新卡:先扫出 >3s 没有新动作的时间段,按【编排规则】的密度和多样性往里补。
3. 新卡 id 从现有最大编号继续递增,不与旧卡同落位同时刻;同 kind 的连续解释按【选卡核对】记录理由。
4. 输出整份 JSON(旧卡 + 新卡,按 start 排序),并附一句:新增了几张、集中在哪些时间段。

## 单卡重写(换卡)

当用户给出**已有的 overlay JSON** 并要求「把 card-X 换成 <kind>」时:

1. 只动那一张卡:`id`、`start`、`end` 原样保留;`theme`/`accent`/`offsetX`/`offsetY`/`scale`/`speed` 尽量沿用。
2. **内容必须重写,不是搬字**:回到 SRT 里该卡时间段(start–end)的原话,按新 kind 的形态重新组织(条目数、格式、节奏参数都按新卡该有的样子来,节奏仍按【卡内节奏必须卡点】规则用 SRT 推算)。
3. 其他卡一律不动,输出**整份 JSON**。
4. 没给 SRT 时先要 SRT;实在没有,就基于旧卡文字改写,但要说明是降级处理。

## 学一下(从用户的修改沉淀个人偏好)

**不自动跑**。用户在 Studio 导出或点「完成本期」后说「学一下」才执行。
**这是用户长出自己风格的唯一通道** —— 出厂的 `我的偏好.default.md` 是中性的,
不跑这一步,他每期都在用别人的取值。用户第一次导出时 Studio 会提示他这件事,
但如果他问起「怎么让它更像我的风格」,答案就是这一节。

**学到的东西分三层放,不许一股脑写进偏好表**(2026-09-17 定:偏好表只放通用偏好,每期都往里写会变四不像):

| 层 | 放什么 | 写到哪 |
|---|---|---|
| **通用偏好** | 换一类视频还成立的口味:落位、颜色、文字量、卡片时长、卡型升降权… | `我的偏好.md` |
| **模板 / 段型偏好** | 只在这类视频、或只在某种段型里成立的打法:密度、段头配不配、底板怎么垫、全屏动画怎么排… | [编排模板.md](编排模板.md) 对应的期模板或段型 |
| **定性规则 / 技术教训** | 一句话说清的「为什么这么改」、踩过的坑 | `经验规则.md` |

执行步骤:

1. **拿素材**:读 `motion-playground/exports/review-logs/` 里**最新**的 `*-review-log.json`——Studio 每次导出 JSON/MOV 时自动落盘,含 `origin`(AI 初选编排)和 `final`(用户调完的终选,包括没点同步的手调)。点「完成本期」时编辑台也会写一份(`*-finish-review-log.json`,`origin` 取自 `INI.json`,比导出时那份更准);两种都在时,同一期优先用它。用户也可以直接丢两份 JSON。
2. **确认本期模板**:看 STATUS.md「本期决定」;没写就跑 `scripts/recommend-template.py` + 看 final 的形态,问用户这期算哪个模板,再逐段标段型。
3. **逐卡 diff**,归类:被删的卡 / 新增的卡 / 换了 kind 的卡 / 挪了时间的卡 / 改了参数的卡(位置/大小/节奏/文字/颜色)。
4. **抽象倾向,不记流水账**:同类修改出现 ≥2 次才算倾向;只出现一次的,先问是不是巧合。对比「AI 为何这么编 vs 用户为何这么改」。
5. **给每条倾向判层**:跑 `python3 <本 skill 目录>/scripts/模板台/analyze_episodes.py <out.json>`,看往期**别的模板**的终版里有没有同样的改法 ——
   - 在 **≥2 个不同模板**里都出现 → **通用候选**
   - 只在本模板(或只在某种段型的段落里)出现 → **模板 / 段型候选**,写明是哪个段型
   - 跟这期素材强相关 → **例外候选**
6. **按三组一次列给用户确认**(通用候选 / 本模板候选 / 例外候选),每条附证据(哪几期、哪张卡、改前改后)。用户可以把任何一条改判到别的层。**只写已确认的。**
7. **写入**,每条带出处 `(学于 <视频名> YYYY-MM-DD;已确认)`:
   - 通用 → `我的偏好.md` 对应分区;**不要改 `我的偏好.default.md`**(升级会覆盖)
   - 模板 / 段型 → `编排模板.md` 对应段型或期模板;本期的逐段数字补进该模板的骨架表当新实例
   - 定性 / 技术 → `经验规则.md`
   - 与既有条目冲突时提醒用户二选一,别两条都留着
   - 机器可判的**通用**阈值顺手同步到 `motion-playground/lint-rules.local.json`;**只属于某模板的阈值不写进全局 lint**(否则别的期型会被误报)
8. **升格与覆盖**:
   - 某条模板 / 段型偏好在 **3 个不同模板**里都被确认过 → 提议升格为通用,从模板里挪进偏好表
   - 通用偏好在某个模板里被推翻 → **不删通用那条**,在该模板里写一条覆盖并注明原因
   - 写之前自问一句:**这条换一类视频还成立吗?**
9. 字幕推荐判错过的,顺手把字幕加进 `recommend-template.py` 的验证样本并校阈值。
10. 写完跑 `npm run sync:cards` 同步各 Agent 入口,并在 STATUS.md 记一笔学到了什么、分别写进了哪层。

## 素材清单(交付时必附)

凡编排里用了带图位的卡(`proof-shot`/`cover-stack`/`quote-cite` 等),交付 JSON 时**必须附一份素材清单**:每张卡一行,写「卡 id · 时间 · 需要用户补什么截图/图片(具体到'B站后台涨粉曲线'这种程度)」。没有素材清单的编排,证据卡会空着上片。

## 交付方式:写进固定位置,不要让用户搬文件

编辑台和本 skill 通过 `motion-playground/exports/` 下的固定文件交接,**不再来回导出导入**:

| 文件 | 谁写 | 规矩 |
| --- | --- | --- |
| `当前字幕.srt` | 用户点「⇄ 同步给 AI」写 | **本期字幕稿,你的输入**。可能是编辑台自动转写出来的 —— 那种情况下原始 SRT 文件根本不存在,这一份就是唯一的一份。只读 |
| `当前编排.json` | 用户点「⇄ 同步给 AI」写;你也写这一份 | 工作文件,来回覆盖 |
| `INI.json` | 编辑台在首次读写含卡片的编排时自动留存(空工程不占位) | **本期初版,只读。任何情况下都不许写、不许删、不许改名** —— 它是复盘「AI 初排 vs 用户终选」的唯一基准,覆盖了就再也回不来 |
| `归档/<日期>-<名字>/` | 用户点「✓ 完成本期,开新一期」时搬过去 | 上一期的存档,同样只读 |

**改一段/换一张卡时,先读 `当前编排.json`,在它的基础上改。** 那份是用户调过参数的最新版;你自己上一轮生成的那份已经过期了。用过期版本改完写回去,等于把用户的手工调整全部抹掉 —— 而他不会立刻发现。

读之前先确认它比你上一轮的产出新:文件不存在,或用户说「我刚改完还没同步」,就让他先点一次「⇄ 同步给 AI」,别猜。

改完写回 `当前编排.json`,然后**每次都**告诉用户:「改好了,在编辑台点『↓ 取回』」(编辑台上的「取回」也会自己闪起来)。

跟用户说话时不提 `INI.json`、「初版」这些词 —— 那是给你和复盘用的,用户只需要知道「同步给 AI / 取回 / 完成本期」三件事。用户说「这期做完了」「换下一期」,就提醒他在编辑台点「完成本期,开新一期」。

**首次生成**:读 `当前字幕.srt` 当输入,结果直接写 `当前编排.json`(用户点一次取回即可预览)。用户明确要一份单独文件时,再另存 `<视频名>-overlay.json`。

用户说「字幕已经同步了」而 `当前字幕.srt` 不在,多半是他还没点那个按钮 —— 让他点一次「⇄ 同步给 AI」,别自己去别处找 SRT。
