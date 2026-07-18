---
name: bili-down
description: >
  使用 bili-down CLI 工具下载B站视频、音频、弹幕、字幕、封面。
  当用户提到"下载B站视频"、"b站下载"、"B站视频"、"bilibili下载"、"下载番剧"、"下载收藏夹"、
  "下载UP主视频"、"bili-down"、"bili down"、"批量下载B站"、"下载弹幕"、"下载字幕"、
  "b站合集下载"、"下载课程"、"搜索UP主"时触发本 skill。
  支持：BV/AV/番剧/课程/收藏夹/UP主空间/稍后再看/合集/音频/图文/UID/UP主搜索 等所有B站内容类型。
---

# bili-down / bilibili-download-cli B站视频下载 CLI 工具

基于 Java 版 BilibiliDown 重写的 Node.js CLI 工具。

## 项目路径

- **项目名称**: `bilibili-download-cli`
- **项目根目录**: 当前项目目录（运行命令前先切换到仓库根目录）
- **全局命令**: `bili-down`（构建后可通过 `npm link` 安装）
- **开发运行**: `npm run dev`
- **重新构建**: `npm run build`
- **本地数据目录**: `~/.bilibili-download/`
- **默认配置**: 项目或已安装包中的 `config/defaults.yml`
- **配置文件**: `~/.bilibili-download/config.yml`
- **下载目录**: `~/.bilibili-download/downloads`（默认，可配置）
- **Cookie**: `~/.bilibili-download/cookies.json`
- **下载记录**: `~/.bilibili-download/cache/record.json`（默认，可配置）

## 命令速查

| 命令 | 用途 | 示例 |
|------|------|------|
| `search` | 搜索UP主并下载 | `bili-down search 紫颜` |
| `down` | 下载视频/番剧/收藏夹/UP主 | `bili-down down BV1xx` / `bili-down down 35579222` |
| `batch` | 执行批量配置文件 | `bili-down batch ./tasks.yml` |
| `login` | 登录管理 | `bili-down login --qr` |
| `config` | 配置管理 | `bili-down config set defaultQn 4K` |
| `sync` | 同步下载记录（查重用） | `bili-down sync cache.json` |
| `repo` | 查看下载记录 | `bili-down repo list` |

## 1. 搜索 UP主（search）

按关键词搜索，选择后自动下载。**默认按收藏数降序，前50个，4K清晰度。**

```bash
bili-down search 紫颜
bili-down search 咬人猫 -q 1080P60 --limit 30 --order click
bili-down search 老番茄 --no-download          # 只看信息不下载
```

## 2. 下载（down）

### 2.1 快捷输入

```bash
# 纯数字 → 自动识别为UID，下载其全部视频
bili-down down 35579222 --order stow --limit 50

# BV/AV/SS/EP
bili-down down BV1DLMn6wEyn
bili-down down av170001
bili-down down ss25617 -p all
```

### 2.2 完整参数

```
bili-down down [input] [options]

Options:
  -q, --quality <qn>  清晰度，默认使用配置文件 defaultQn（当前: 4K）
  -p, --page <pages>  分P，逗号分隔或 all（默认 p1）
  默认下载目录为 ~/.bilibili-download/downloads，可通过 download.savePath 修改
  --order <order>     UP主/收藏夹 排序: pubdate|click|stow（URL中 ?order= 自动识别）
  --limit <n>         限制数量，如 --limit 50
  --audio-only        仅下载音频
  --danmu             同时下载弹幕
  --subtitle          下载字幕
  --cover             下载封面图
  --format <type>     下载格式: m4s|flv|mp4（默认 m4s）
  --no-merge          仅下载不合并
```

### 2.3 支持的URL类型

| 类型 | 示例 |
|------|------|
| BV号 | `BV1DLMn6wEyn` |
| AV号 | `av170001` |
| UID | `35579222`（自动转为UP主空间） |
| b23短链 | `https://b23.tv/xxxx` |
| 番剧SS | `ss25617` |
| 番剧EP | `ep12345` |
| 课程 | `https://www.bilibili.com/cheese/play/ss123` |
| UP主空间 | `https://space.bilibili.com/xxx/video` |
| UP主搜索 | `https://space.bilibili.com/xxx/search/video?order=stow` |
| 收藏夹 | `https://space.bilibili.com/xxx/favlist?fid=xxx` |
| 合集 | `https://space.bilibili.com/xxx/channel/collectiondetail?sid=xxx` |
| 稍后再看 | `watchlater` |
| 音频 | `au12345` / `am67890` |
| 图文专栏 | `https://www.bilibili.com/read/cv12345` |

### 2.4 使用示例

```bash
# 基本下载（使用默认4K清晰度）
bili-down down BV1DLMn6wEyn

# UID快捷下载：按收藏排序前50个
bili-down down 35579222 --order stow --limit 50

# URL带排序参数自动识别
bili-down down "https://space.bilibili.com/35579222/search/video?order=stow"

# 番剧全部
bili-down down ss25617 -p all

# 仅音频
bili-down down BV1DLMn6wEyn --audio-only

# 弹幕+字幕+封面
bili-down down BV1DLMn6wEyn --danmu --subtitle --cover
```

## 3. 批量下载（batch）

YAML 配置文件，支持停止条件和下载条件。

```bash
bili-down batch ./tasks.yml
bili-down batch ./tasks.yml -q 1080P --order click --limit 30
# 每个 UP 主按播放量下载前 20 个（自动使用 click 排序）
bili-down batch ./tasks.yml --top 20
```

`--top <n>` 会强制使用播放量排序（`click`），并将每个任务限制为前 N 个视频；无需再组合 `--order click --limit N`。

### 配置文件格式

```yaml
tasks:
  - url: https://space.bilibili.com/35579222/search/video?order=stow
    remark: "紫颜-按收藏"
    stop:
      - [{ left: "page", operator: ">", right: "3" }]  # 第3页后停止
      - [{ left: "_", operator: ":", right: "downloaded" }]  # 遇到已下载停止
    download:
      - [{ left: "_", operator: "!", right: "downloaded" }]  # 仅下载未下载的
    settings:
      startPage: 1

  - url: https://space.bilibili.com/8741628/favlist?fid=70263328
    remark: "收藏夹增量"
    download:
      - [{ left: "_", operator: "!", right: "downloaded" }]
      - [{ left: "cTime", operator: ">", right: "2024-01-01" }]
    settings:
      startPage: 1
```

### 条件表达式

| 条件 | 含义 | 示例 |
|------|------|------|
| `_:downloaded` | 已下载 | `_:downloaded` |
| `_!downloaded` | 未下载 | `_!downloaded` |
| `page:N` | 页码等于 | `page:1` |
| `page>N` | 页码大于 | `page>10` |
| `page<N` | 页码小于 | `page<5` |
| `bv:xxx` | BV匹配 | `bv:BV1Ra4y177SE` |
| `cTime>日期` | 发布时间之后 | `cTime>2024-01-01` |
| `cTime<日期` | 发布时间之前 | `cTime<2023-12-31` |
| `favTime>日期` | 收藏时间之后 | `favTime>2024-06-01` |
| **`duration<N`** | **时长小于（秒或mm:ss）** | **`duration<5:00`** |
| **`duration>N`** | **时长大于** | **`duration>300`** |
| **`play>N`** | **播放量大于（支持1w=10000）** | **`play>50w`** |
| **`play<N`** | **播放量小于** | **`play<1000`** |
| **`favorite>N`** | **收藏量大于** | **`favorite>1w`** |
| **`danmaku>N`** | **弹幕数大于** | **`danmaku>1000`** |
| `avTitle:正则` | 标题匹配 | `avTitle:.*教程.*` |
| `avTitle!正则` | 标题排除 | `avTitle!.*搬运.*` |
| `clipTitle:正则` | 分P标题匹配 | `clipTitle:.*正片.*` |

同一行 = AND，不同行 = OR。

## 4. 登录（login）

```bash
bili-down login --qr          # 扫码登录（推荐）
bili-down login --status      # 查看状态
bili-down login --refresh     # 刷新Cookie
bili-down login --logout      # 退出
```

Cookie 存储在 `~/.bilibili-download/cookies.json`。可手动编辑迁移旧版 Java 项目的 Cookie。

## 5. 配置（config）

```bash
bili-down config list                          # 查看全部
bili-down config get defaultQn                 # 查看单项
bili-down config set download.poolSize 5       # 修改
bili-down config set defaultQn 1080P60         # 改默认清晰度
# 默认下载目录可修改
bili-down config set download.savePath /path/to/downloads
```

### 关键默认值

| 配置项 | 默认值 | 说明 |
|--------|--------|------|
| `defaultQn` | `4K` | 省略 -q 时的清晰度 |
| `name.format` | `UpName-avTitle-(:cTime cTime-)pAv2-qn` | 文件名模板 |
| `download.poolSize` | `3` | 并发数 |
| `download.period.betweenDownload` | `3000` | 下载间隔(ms) |
| `download.period.betweenQuery` | `3000` | 翻页间隔(>0随机1~3秒，0不等待) |
| `page.size` | `10` | 列表每页条数 |
| `ffmpeg.path` | `ffmpeg` | 从系统 PATH 查找 FFmpeg |
| `videoCodecPriority` | `[7,13,12]` | AVC > AV1 > HEVC |
| `repo.enabled` | `true` | 防重复下载 |

配置按以下优先级合并，后者覆盖前者：内置兜底值 → `config/defaults.yml` → `~/.bilibili-download/config.yml` → 环境变量。只需在用户配置中写入需要覆盖的字段；`bili-down config set` 会自动写入该用户配置文件。

### 文件名模板占位符

`UpName` `avTitle` `avId` `pAv2` `pAv3` `qn` `clipTitle` `listName` `listOwnerName` `cTime` `favTime`

条件格式：`(:listName 前缀-listName)` — 有集合名时追加，`(!condition 文本)` — 条件不成立时追加。

## 6. 同步下载记录（sync）

从旧缓存文件或本地目录同步历史下载记录，用于后续下载时自动查重。

```bash
# 设置外部 .lfile-video-mix-cache.json 的默认位置后同步
bili-down config set cache.syncSourcePath /path/to/.lfile-video-mix-cache.json
bili-down sync

# 从本地下载目录增量同步
bili-down sync
```

同步后记录默认保存在 `~/.bilibili-download/cache/record.json`。下载时自动对比这些记录 + 本地文件，多角度判断是否已下载（BV号匹配、UP名+标题相似度、同分P同QN）。

## 7. 查看记录（repo）

```bash
bili-down repo list
bili-down repo clean
bili-down repo remove <记录key>
```

## 8. 高级场景

### 搜索 + 下载UP主最热视频
```bash
bili-down search 紫颜                          # 交互选择 → 自动下载前50个(收藏排序)
bili-down down 35579222 --order stow --limit 50  # 已知UID直接下载
```

### 增量下载收藏夹
```yaml
# tasks.yml
tasks:
  - url: https://space.bilibili.com/xxx/favlist?fid=xxx
    download:
      - [{ left: "_", operator: "!", right: "downloaded" }]
      - [{ left: "favTime", operator: ">", right: "2026-06-01" }]
```

### 按播放量排序 + 时长过滤下载（batch模式）

播放量前N个，只下载短于指定时长的视频。利用 batch 模式的 `duration` 条件：

```bash
# 创建配置文件
cat > /tmp/tasks.yml << 'EOF'
tasks:
  - url: https://space.bilibili.com/632887/search/video?order=click
    remark: "UP主名-前80播放量-小于5分钟"
    download:
      - [{ left: "duration", operator: "<", right: "5:00" }]
EOF

# 执行：按播放量降序，每个任务取前80个
bili-down batch /tmp/tasks.yml --top 80
```

支持多个UP主同时下载：

```yaml
tasks:
  - url: https://space.bilibili.com/632887/search/video?order=click
    remark: "伢伢-前80播放量-小于5分钟"
    download:
      - [{ left: "duration", operator: "<", right: "5:00" }]
  - url: https://space.bilibili.com/15385187/search/video?order=click
    remark: "兔总裁-前80播放量-小于5分钟"
    download:
      - [{ left: "duration", operator: "<", right: "5:00" }]
```

### 按UP主名归文件夹

下载后的文件命名格式为 `UpName-avTitle-...-pXX-qn.mp4`。
提取第一个 `-` 之前的内容作为UP主名，自动分文件夹：

```bash
cd download/
for f in *.mp4; do
  name="${f%%-*}"; name="${name#-}"
  [ -z "$name" ] && continue
  mkdir -p "$name"
  mv "$f" "$name/"
done
```

### 仅音频
```bash
bili-down down BV1DLMn6wEyn --audio-only
```

## 9. 注意事项

- 高清（1080P60+）需登录，扫码最稳定
- 合并需 FFmpeg：`brew install ffmpeg`
- 翻页间随机等 1~3 秒防限流（设 0 关掉）
- 临时 `.m4s` 文件合并后自动清理

## 10. 已知Bug & 修复记录

### 翻页只拉取一页（30个视频）

**问题：** `bili-down down UID --limit 80` 时只拉了30个，因为 UP主空间翻页条件 `totalCount` 字段路径错误。

**根因：** `src/parsers/up.ts:123` 中 `totalCount` 从 `json?.data?.list?.count` 读取，但 B站 API 实际返回的 count 在 `json?.data?.page?.count`。

**修复：** 将 `data.list.count` 改为 `data.page.count`，修复后需 `npm run build` 重建。

### batch 模式按播放量取 Top N

使用 `bili-down batch tasks.yml --top N`。该参数会自动使用播放量排序并限制每个任务的下载数量，无需在 URL 中填写排序参数。

### 文件归档建议

下载目录文件会越来越乱，建议下载后立即按UP主分流。使用 skill 中的"按UP主名归文件夹"脚本。
