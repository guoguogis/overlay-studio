import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'

/**
 * 库产物：把编辑台打成一个可被别的站点（Juwei）直接挂载的 ESM 包。
 *
 *   src/embed/index.tsx → dist-embed/overlay-editor.js + overlay-editor.css
 *
 * 和默认构建（整站 dist）的关系：源码只有一份，导出用的 `?export=1` 渲染页与 /api/export*
 * 仍然由默认构建的 dist + vite preview 提供；这里只负责“嵌到别人页面里”的那份。
 *
 * 三处刻意的差别：
 *   1. react / react-dom 不打 external —— 宿主是 Vue，没有 React 可用；
 *   2. CSS 里的 `:root` 改写成 `:host`，因为库模式跑在 Shadow DOM 里；
 *   3. 不加载默认构建那批 vite 中间件（工程库 / 导出 / 上传都留在 studio 服务上）。
 */

/**
 * `:root` → `:host`。
 *
 * 注意不能用 `:host[data-palette="light"]` / `:host:is(...)` 这种写法：实测（headless Chrome）
 * 二者都不生效，只有函数式 `:host(...)` 才能把参数匹配到宿主元素上。所以 `:root` 后面若紧跟
 * `[` 或 `:is(`，要把整段包进 `:host(...)`；裸 `:root` 才直接换成 `:host`。
 */
function rewriteRoot(css: string): string {
  const matchBracket = (text: string, start: number, open: string, close: string): number => {
    let depth = 0
    for (let i = start; i < text.length; i++) {
      if (text[i] === open) depth++
      else if (text[i] === close) {
        depth--
        if (depth === 0) return i
      }
    }
    return -1
  }
  let out = ''
  let cursor = 0
  while (cursor < css.length) {
    const at = css.indexOf(':root', cursor)
    if (at === -1) {
      out += css.slice(cursor)
      break
    }
    out += css.slice(cursor, at)
    const after = at + ':root'.length
    const next = css[after]
    if (next === '[') {
      const end = matchBracket(css, after, '[', ']')
      if (end === -1) {
        out += ':root'
        cursor = after
        continue
      }
      out += `:host(${css.slice(after, end + 1)})`
      cursor = end + 1
      continue
    }
    if (css.startsWith(':is(', after)) {
      const open = after + ':is'.length
      const end = matchBracket(css, open, '(', ')')
      if (end === -1) {
        out += ':root'
        cursor = after
        continue
      }
      out += `:host(${css.slice(after, end + 1)})`
      cursor = end + 1
      continue
    }
    out += ':host'
    cursor = after
  }
  return out
}

/** 顶层 `html`/`body` 选择器并到 `:host`（`.export-mode body` 这类后代选择器保持原样） */
function shadowCss(): Plugin {
  return {
    name: 'overlay-lib-shadow-css',
    enforce: 'post',
    generateBundle(_options, bundle) {
      for (const file of Object.values(bundle)) {
        if (file.type !== 'asset' || !file.fileName.endsWith('.css')) continue
        file.source = rewriteRoot(String(file.source))
          .replace(/(^|[},])\s*html(?=[\s,{:])/g, '$1:host')
          .replace(/(^|[},])\s*body(?=[\s,{:])/g, '$1:host')
      }
    },
  }
}

/** 素材（示例编排 / 音效 / demo）的根：库产物默认按 Juwei 的子路径拼，可由宿主在 mount 时覆盖 */
const mediaBase = process.env.OVERLAY_MEDIA_BASE || '/'

export default defineConfig({
  base: mediaBase,
  // 库产物不带 public/（示例、音效、_media 都还是从 studio 服务取），
  // 否则每次构建都会把用户素材复制一份到发布目录里
  publicDir: false,
  plugins: [react(), shadowCss()],
  define: {
    // 库产物里 BASE_URL 已经没有意义（页面不是自己的），统一用 mediaBase 兜底
    'import.meta.env.VITE_MEDIA_BASE': JSON.stringify(mediaBase),
    // 宿主页面没有 process：不换掉的话 React 会带着开发版分支打包，一加载就 ReferenceError
    'process.env.NODE_ENV': JSON.stringify('production'),
  },
  build: {
    outDir: 'dist-embed',
    emptyOutDir: true,
    cssCodeSplit: false,
    lib: {
      entry: fileURLToPath(new URL('./src/embed/index.tsx', import.meta.url)),
      formats: ['es'],
      fileName: () => 'overlay-editor.js',
      cssFileName: 'overlay-editor',
    },
    rollupOptions: {
      output: {
        // 动态分包（工程对话框、导出面板等）留在同目录，名字稳定，方便 nginx 只放行这一层
        chunkFileNames: 'chunks/[name]-[hash].js',
        // 样式不挂 hash：宿主要用固定地址把 CSS 注入 Shadow，缓存用 ?v=<buildId> 破
        assetFileNames: 'assets/[name][extname]',
      },
    },
  },
})
