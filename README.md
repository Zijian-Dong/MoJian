# 墨笺 · Mojian

一款为 Windows 打造的 Typora 风格 Markdown 桌面编辑器：**所见即所得的即时排版、Typora 快捷键习惯、可导入 Typora CSS 主题**，同时保留 Markdown 原文与本地文件。

![墨笺 · 素笺主题](docs/screenshots/01-initial-light.png)

> 当前版本：**1.0.1** · Windows 10/11 x64 · Electron + React + Tiptap + CodeMirror

## 立即使用

- **安装版（推荐）**：[Mojian-1.0.1-x64.exe](release/Mojian-1.0.1-x64.exe)  
  NSIS 安装程序，按用户安装，可选择安装目录；会创建开始菜单/桌面快捷方式，并注册 `.md`、`.markdown`、`.mdown`、`.mkd`、`.mdwn` 文件关联。
- **便携版（免安装）**：[Mojian-1.0.1-portable.exe](release/Mojian-1.0.1-portable.exe)  
  双击即可运行，不写入安装目录和文件关联。
- **解包版**：[Mojian.exe](release/win-unpacked/Mojian.exe)  
  适合绿色使用或自行压缩分发。

> **关于 Windows SmartScreen**：当前构建**没有购买商业代码签名证书**。从网络传输或首次运行便携版时，Windows 可能显示“已保护你的电脑”。请点击“更多信息 → 仍要运行”。如果你只在本地使用，解包版也可以直接运行 `Mojian.exe`。

> **升级提示（1.0.0 → 1.0.1）**：如果此前是从带 **Low 完整性标签**的目录（某些沙箱/自动化工作区会给其中的文件打上该标签）运行 1.0.0 安装器，安装器会以低完整性进程运行，导致**没有创建开始菜单快捷方式、Windows“已安装的应用”里没有卸载项，或卸载器无法真正删除文件**。1.0.1 调整了发布流程：随附的安装包/便携版/解包目录已预先标记为 Medium 完整性；安装器还会在安装完成时自动把自定义安装目录提升为 Medium 完整性。  
> 如果你已经用旧版装过一次：请删除旧安装目录和可能残留的“墨笺”快捷方式（不会影响你的 Markdown 文档和 `%APPDATA%\mojian` 中的设置），再运行 1.0.1 安装器即可。卸载入口会出现在 Windows 设置 → 应用 → 已安装的应用中，也可以直接运行安装目录里的 `Uninstall Mojian.exe`。

## 功能一览

### 写作与编辑

- **即时排版（图文模式）**：标题、段落、加粗/斜体、下划线、删除线、高亮、行内代码、引用、有序/无序/任务列表、表格、代码高亮块、图片、分割线和链接都以接近成稿的样式直接编辑。
- **源码模式（`Ctrl + /`）**：切换到 CodeMirror 6 Markdown 源码编辑器，带语法高亮、搜索与替换、撤销/重做；再次切换即可回到图文模式。
- **Markdown 读写**：使用 Tiptap 的 Markdown 能力读取和保存原始 `.md` 文件；未修改的文档在图文/源码间切换时会保留原始排版，不会因往返序列化而误标为“未保存”。
- **Typora 风格快捷键**：覆盖文件、编辑、段落、格式、视图五大类常用快捷键（完整列表见下文或应用内 `F1`）。
- **查找替换**：`Ctrl + F` / `Ctrl + H`，支持大小写、全字匹配、正则表达式、逐个替换与全部替换。
- **表格与任务列表**：`Ctrl + T` 插入 3×3 表格；任务列表复选框可直接点击勾选。
- **公式（KaTeX）**：支持行内 `$...$` 与块级 `$$...$$`；双击公式或使用菜单插入/修改，带实时预览与源码模式。
- **目录 `[TOC]`**：根据标题自动生成，可点击跳转；源码模式与导出时会保留为 Markdown。
- **YAML Front Matter**：自动识别并以“文档属性”卡片显示；双击或点击“编辑”修改，保存时原样写回 Markdown 文件开头。
- **本地与网络图片**：支持 URL、本地图片选择、拖放与剪贴板图片；本地图片自动复制到文档旁的 `assets/` 文件夹，以相对路径写入 Markdown。
- **多标签与恢复**：多标签切换、未保存更改提示、`Ctrl + Shift + T` 重新打开刚关闭的标签；关闭后下次启动会恢复会话（包括未保存的草稿）。
- **自动保存**：对已经保存到磁盘的文档，可在偏好设置中开启停止输入约 1.5 秒后自动写盘。
- **大纲与文件树**：左侧边栏在大纲和当前文件夹的 Markdown 文件树之间切换；支持打开文件夹、刷新、最近打开。
- **快速打开**：`Ctrl + P` 搜索最近打开的文件以及当前文件夹里的 Markdown 文档。
- **专注模式 / 打字机模式**：`F8` 弱化当前段落以外的内容；`F9` 输入时让光标保持在视区中部附近。
- **界面缩放**：`Ctrl + Shift + =` / `-` / `0`，也可在偏好设置中调整。
- **导出**：导出为自包含的 **HTML**（主题 CSS、字体、背景图与本地图片均内嵌）或 **PDF**（A4、保留背景色、KaTeX 公式与主题样式）。

### 界面预览

| 素笺 · 默认浅色 | 夜航 · 深色主题 |
| --- | --- |
| ![素笺主题](docs/screenshots/01-initial-light.png) | ![夜航主题](docs/screenshots/02-dark-theme.png) |

| 主题中心（含本机 Typora 主题检测） | 导入 Typora CSS 主题后 |
| --- | --- |
| ![主题中心](docs/screenshots/03-theme-center.png) | ![导入主题](docs/screenshots/04-imported-typora-theme.png) |

| 源码模式 | 查找替换 |
| --- | --- |
| ![源码模式](docs/screenshots/05-source-mode.png) | ![查找替换](docs/screenshots/06-find-replace.png) |

| 快捷键参考（F1） | 真实社区主题 Drake |
| --- | --- |
| ![快捷键参考](docs/screenshots/07-shortcuts.png) | ![Drake 主题](docs/screenshots/12-real-typora-theme-drake.png) |

| 文件树与当前文件 | 导出的自包含 HTML |
| --- | --- |
| ![文件树](docs/screenshots/08-files-sidebar.png) | ![导出的 HTML](docs/screenshots/13-exported-html.png) |

## Typora 主题兼容

「主题」菜单 →「主题中心」可以：

1. 直接选择内置的 **素笺 / 夜航 / 松烟 / GitHub** 四款主题；
2. 点击「导入 Typora 主题」选择一个或多个 `.css` 文件，或直接把主题 CSS 拖到窗口中；
3. 自动扫描 Typora 的 `themes` 目录（默认 `%APPDATA%\Typora\themes`，也可通过环境变量 `MOJIAN_TYPORA_DIR` 指定），一键导入本机已安装的 Typora 主题；
4. 移除已导入的主题（只删除墨笺内的副本，不会改动原始 Typora 主题文件）。

### 主题如何生效

编辑区挂载在一个隔离的 Shadow DOM 中，内部 DOM 结构模拟 Typora：

```text
html.theme-root > body > content > #write > .ProseMirror
```

因此主题 CSS 中常见的 `:root`、`html`、`body`、`content`、`#write`、标题、段落、引用、列表、表格、`pre.md-fences`、`a`、`img`、`hr`、`::selection` 等规则会直接作用在编辑区，而不是只改应用外壳。

同时针对 Typora 的实际 DOM 习惯做了以下兼容处理：

- **CSS 变量与明暗跟随**：`:root` 自动映射到 Shadow DOM 根元素；从主题的 `--bg-color` 等变量中推断明暗，应用外壳（标题栏、侧栏、菜单、弹窗）会自动切换深色/浅色，并尝试读取 `--primary-color` / accent 作为界面强调色。
- **代码块配色**：代码高亮使用 Typora/CodeMirror 的 `cm-keyword`、`cm-string`、`cm-comment`、`cm-def`、`cm-tag`、`cm-attribute`、`cm-property`、`cm-number`、`cm-atom`、`cm-meta` 等类名，主题里针对 `.cm-*` 的配色可生效。
- **代码块外壳**：使用 `pre.md-fences[data-language]` 结构，兼容 `.md-fences` 相关规则，并保留语言标签。
- **资源文件复制**：解析主题 CSS 中的本地 `url(...)` 与 `@import`，将引用的字体、背景图等复制到墨笺的主题目录并重写为 `mojian-theme://` 地址；导出 HTML/PDF 时会重新内嵌为 `data:` URL。
- **Web 字体**：主题中的 `@font-face` 会同时注册到文档级样式表，确保自定义字体在隔离编辑区内也能真正加载。
- **任务列表兼容**：Typora 主题常通过 `.md-task-list-item` 或隐藏原生 checkbox 的伪元素绘制勾选框；墨笺会用高优先级功能样式确保原生复选框始终可见、可点击。
- **目录布局**：即使主题完全没有定义 `.md-toc-*`，目录也会以纵向列表显示；内置主题则提供各自完整的目录样式。
- **导出样式一致**：导出 HTML/PDF 时按 `导出基础样式 → 功能样式 → 主题 CSS` 的顺序拼装，并内联主题所用的全部资源。

### 已验证的真实主题

测试套件中包含了社区主题 **Drake**（作者 [liangjingkanji](https://github.com/liangjingkanji/DrakeTyporaTheme)，MIT License）的原始 CSS 与 4 个 JetBrains Mono 字体文件。自动化测试验证了：

- `@import url(./drake/font.css)` 会被内联，`@font-face` 与字体 URL 会被复制并重写；
- 正文字体、颜色、居中的一级标题、引用背景、代码块背景与前景色均与主题声明一致；
- 4 个主题字体文件被复制到墨笺主题目录，`@font-face` 引用被重写为 `mojian-theme://`（另一个测试夹具进一步验证了 WOFF2 字体能通过该协议实际加载）；
- 任务列表在主题原本会隐藏原生复选框的情况下仍然可见。

> 说明：Drake 仅作为测试夹具放在 `tests/fixtures/real-themes/`，不随应用安装包分发，也不在默认主题列表中。

### 兼容边界（请先了解）

Typora 主题生态里有一部分样式依赖 Typora 自身的内部 DOM、编辑器组件或专有语法。墨笺尽量还原核心阅读与写作排版，但**不承诺像素级完全一致**：

- Typora 的图表（Mermaid、Flowchart 等）、HTML 嵌入块、代码折叠/行号控件、侧边栏内部结构等属于 Typora 自身功能，墨笺不渲染这些组件；相关主题规则不会生效（通常会安静地忽略）。
- 主题中针对 `.md-task-list-item`、`.md-meta-block`、`.md-image > .md-meta` 等 Typora 内部节点的精细装饰不会逐一命中；墨笺会保证任务列表、图片、Front Matter 的核心可用与可读。
- Typora 专用的 `@include-when-export` 等非标准 at-rule 会被保留但不会执行；导出 PDF 时不会运行主题中的 JavaScript 或插件。
- 主题中的远程在线字体（例如 Google Fonts）受网络与 CSP 影响可能不加载，本地字体会被复制并正常工作。
- 主题的明暗模式、界面强调色是根据 CSS 中的颜色变量**自动推断**的，偶尔可能与主题作者的意图略有出入，但不会影响编辑区。

## 快捷键

墨笺沿用 Typora 的 Windows 快捷键习惯。以下是完整实现列表（应用内按 `F1` 可随时查看）：

### 文件

| 功能 | 快捷键 |
| --- | --- |
| 新建 / 新建窗口 | `Ctrl + N` / `Ctrl + Shift + N` |
| 打开 / 打开文件夹 | `Ctrl + O` / 菜单「文件 → 打开文件夹…」 |
| 快速打开 | `Ctrl + P` |
| 重新打开关闭的标签 | `Ctrl + Shift + T` |
| 保存 / 另存为 | `Ctrl + S` / `Ctrl + Shift + S` |
| 关闭标签 / 退出 | `Ctrl + W` / `Ctrl + Q` |
| 偏好设置 | `Ctrl + ,` |
| 导出 HTML / PDF | 菜单「文件 → 导出为 HTML… / 导出为 PDF…」 |

### 编辑

| 功能 | 快捷键 |
| --- | --- |
| 撤销 / 重做 | `Ctrl + Z` / `Ctrl + Y` 或 `Ctrl + Shift + Z` |
| 剪切 / 复制 / 粘贴 / 全选 | `Ctrl + X` / `C` / `V` / `A` |
| 复制为 Markdown | `Ctrl + Shift + C` |
| 粘贴为纯文本 | `Ctrl + Shift + V` |
| 选择当前段落 | `Ctrl + L` |
| 选择单词 / 删除单词 | `Ctrl + D` / `Ctrl + Shift + D` |
| 选择同样式范围 | `Ctrl + E` |
| 跳转到光标位置 | `Ctrl + J` |
| 查找 / 替换 | `Ctrl + F` / `Ctrl + H` |
| 查找下一个 / 上一个 | `F3` / `Shift + F3` |

### 段落

| 功能 | 快捷键 |
| --- | --- |
| 一级到六级标题 | `Ctrl + 1` … `Ctrl + 6` |
| 正文 | `Ctrl + 0` |
| 提升 / 降低标题级别 | `Ctrl + =` / `Ctrl + -` |
| 插入表格 | `Ctrl + T` |
| 代码块 / 数学公式块 | `Ctrl + Shift + K` / `Ctrl + Shift + M` |
| 行内公式 | 菜单「段落 → 行内公式…」 |
| 引用 | `Ctrl + Shift + Q` |
| 有序列表 / 无序列表 / 任务列表 | `Ctrl + Shift + [` / `Ctrl + Shift + ]` / `Ctrl + Shift + X` |
| 目录 | 菜单「段落 → 目录」 |
| 增加缩进 / 减少缩进 | `Ctrl + [` / `Ctrl + ]`（或在列表中用 `Tab` / `Shift + Tab`） |

### 格式

| 功能 | 快捷键 |
| --- | --- |
| 加粗 / 斜体 / 下划线 | `Ctrl + B` / `Ctrl + I` / `Ctrl + U` |
| 删除线 | `Alt + Shift + 5` |
| 行内代码 | ``Ctrl + Shift + ` `` |
| 高亮 | 工具栏高亮按钮 |
| 超链接 / 图片 | `Ctrl + K` / `Ctrl + Shift + I` |
| 清除格式 | `Ctrl + \` |

### 视图

| 功能 | 快捷键 |
| --- | --- |
| 切换侧边栏 | `Ctrl + Shift + L` |
| 显示大纲 / 文件列表 | `Ctrl + Shift + 1` / `Ctrl + Shift + 3` |
| 源代码模式 | `Ctrl + /` |
| 专注模式 / 打字机模式 | `F8` / `F9` |
| 全屏 | `F11` |
| 放大 / 缩小 / 实际大小 | `Ctrl + Shift + =` / `Ctrl + Shift + -` / `Ctrl + Shift + 0` |
| 下一个 / 上一个标签 | `Ctrl + Tab` / `Ctrl + Shift + Tab` |
| 快捷键参考 | `F1` |

其他编辑行为：`Enter` 新建段落，`Shift + Enter` 段内换行，`Tab` / `Shift + Tab` 调整列表层级，`Ctrl + 点击` 打开链接，双击公式或 Front Matter 卡片进行编辑。

与 Typora 的细微差异：

- 「选择同样式范围」在墨笺中会优先选择当前链接/高亮/行内代码/强调标记的范围；若没有激活的行内标记，则选择当前段落。
- 表格内的「选择单元格/选择行」等 Typora 内部编辑命令未逐一实现；表格中按 `Tab` 可跳到下一单元格。
- Typora 的「文章模式」不在侧边栏快捷键内单独实现；侧边栏的显示/隐藏与大纲/文件列表快捷键均已支持。
- `Ctrl + P` 按 Typora 的「快速打开」使用，不用于打印；需要纸质版时请使用「导出为 PDF」。

## 数据与隐私

墨笺完全在本地读写文件，不会上传文档或主题。配置与会话保存在 Electron 的用户数据目录：

- 默认目录：`%APPDATA%\mojian\`（开发运行、安装版与便携版一致；具体以应用内「偏好设置 → 外观与本地数据」显示的路径为准）
- 主题副本：用户数据目录下的 `themes\`
- 会话/自动保存草稿：用户数据目录下的 `state.json`

Markdown 文档始终以普通 UTF-8 文本写回原路径；编码（UTF-8 / UTF-8 BOM）和换行风格（LF / CRLF）会按打开时的状态保留。

## 从源码运行与构建

环境要求：Windows 10/11 x64、Node.js ≥ 22.12（本项目在 Node 24 上开发验证）。

```powershell
# 安装依赖（postinstall 会确保 Electron 运行时下载到位）
npm install

# 开发模式（Vite + Electron）
npm run dev

# 类型检查 + 构建渲染进程与 Electron 主进程
npm run build

# 生成 NSIS 安装包与便携版（输出到 release\）
npm run dist
```

> `node_modules/`、`dist/`、`dist-electron/` 与 `release/` 均已写入 `.gitignore`，不纳入版本控制；仓库只跟踪源码、测试与文档，安装包可通过 `npm run dist` 重新生成。

如果网络访问 GitHub 较慢，可以在执行前设置镜像：

```powershell
$env:ELECTRON_MIRROR = 'https://npmmirror.com/mirrors/electron/'
$env:ELECTRON_BUILDER_BINARIES_MIRROR = 'https://npmmirror.com/mirrors/electron-builder-binaries/'
```

### 自动化测试

```powershell
# 端到端功能、真实进程重启恢复、真实 Typora 主题兼容性
npm run test:e2e

# 针对已打包的 release\win-unpacked\Mojian.exe 做启动验证
npm run test:packaged

# 真实安装/卸载回归（临时创建桌面/开始菜单快捷方式，测试后自动清理）
npm run test:installer
```

> `test:installer` 会真实写入临时快捷方式与卸载注册表项；如果检测到本机已经安装“墨笺”，它会拒绝执行以免影响现有安装，请先卸载后再运行。

当前测试覆盖：

- 首次启动不误标未保存、富文本编辑与 `Ctrl + B`、保存/另存为；
- 主题切换、Typora CSS 导入、`:root`/`body`/`#write`/`.md-fences`/`.cm-*` 兼容、SVG 背景与 WOFF2 字体资源复制和加载；
- 源码模式往返、查找替换、超链接、本地图片复制到 `assets/`、公式、表格；
- HTML/PDF 导出（检查自包含 CSS、KaTeX、内嵌图片与测试文档结构）；
- 目录跳转、打开文件夹与文件树、快速打开、自动保存；
- 多标签、未保存关闭确认、`Ctrl + Shift + T` 恢复、CSS 主题添加/移除；
- 关闭并重新启动后恢复会话、文件夹、主题、最近文件与自动保存设置；
- 真实社区主题 Drake 的完整导入与样式/字体验证；
- 自定义目录安装/卸载回归：在带 Low 完整性标签的父目录中验证安装文件被提升为 Medium 完整性，在普通目录中验证默认即为 Medium；两种情况都验证卸载注册表与快捷方式创建成功，并验证卸载器能完整删除自定义目录、注册表项和快捷方式。

> 测试脚本会使用 `--no-sandbox --disable-gpu` 启动 Electron，以适配无交互桌面/自动化环境；正常双击运行应用时不需要这些参数。

## 项目结构

```text
electron/          Electron 主进程、preload、主题导入与内置主题 CSS
shared/            主进程与渲染进程共享的类型
src/               React 界面、Tiptap 扩展、CodeMirror 源码编辑器、主题中心
  editor/          编辑器扩展（数学公式、目录、Front Matter、代码高亮等）
  components/      标题栏、侧栏、格式栏、查找栏、各类弹窗
  lib/             命令/快捷键注册表、导出、工具函数
  styles/          应用外壳样式、编辑器基础样式、功能样式
public/            图标等静态资源
tests/             端到端测试、真实 Typora 主题夹具、截图脚本、打包启动验证
docs/screenshots/  截图
release/           构建产物（安装包、便携版、解包目录）
```

## 已知限制与后续可做

- 暂不支持 Mermaid/流程图、脚注、定义列表、自动编号数学环境等扩展语法；这些 Markdown 在源码模式下仍可作为文本编辑，但图文模式不会渲染为富文本组件。
- 图文模式直接输入 `$...$` 不会自动变成行内公式；可以通过「段落 → 行内公式…」插入，或在源码模式输入后切回图文模式。
- 导出只提供 HTML 与 PDF；PDF 使用 A4 页面和主题打印样式，不提供可视化分页/页边距编辑器。
- 暂未实现自定义快捷键映射面板、拼写检查语言选择、版本历史/云同步和自动更新。
- 当前 Windows 安装包未进行代码签名，SmartScreen 提示属于预期现象。

## 许可与致谢

本项目采用 MIT License，详见 [LICENSE](LICENSE)。

感谢这些开源项目：

- [Electron](https://www.electronjs.org/)、[React](https://react.dev/)、[Vite](https://vite.dev/)
- [Tiptap](https://tiptap.dev/)、[ProseMirror](https://prosemirror.net/)、[CodeMirror](https://codemirror.net/)
- [KaTeX](https://katex.org/)、[lowlight](https://github.com/wooorm/lowlight)、[Lucide](https://lucide.dev/)
- [Inter](https://rsms.me/inter/)、[Newsreader](https://fonts.google.com/specimen/Newsreader)、[JetBrains Mono](https://www.jetbrains.com/lp/mono/)（通过 Fontsource 打包，遵循 SIL Open Font License）
- 社区 Typora 主题 [Drake](https://github.com/liangjingkanji/DrakeTyporaTheme)（作者 liangjingkanji，MIT License，仅用于兼容性测试）

墨笺与 Typora 官方没有任何关联，Typora 是其各自权利人的商标。
