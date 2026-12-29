import { Component, type ErrorInfo, type ReactNode } from "react";
import "./CrashGate.css";

/**
 * 崩溃兜底:任何渲染错误都在这里被接住,页面不再整片黑。
 *
 * 起因:导入 JSON 后整页黑屏 —— 崩了但一个字都不说,用户只能去重装浏览器。
 * 排查成本全花在「什么线索都没有」上,所以这里至少要留一句人话 + 一个自救按钮。
 */
interface State {
  err: Error | null;
}

export class CrashGate extends Component<{ children: ReactNode }, State> {
  state: State = { err: null };

  static getDerivedStateFromError(err: Error): State {
    return { err };
  }

  componentDidCatch(err: Error, info: ErrorInfo) {
    console.error("[Overlay Studio] 渲染崩溃:", err, info.componentStack);
  }

  render() {
    const { err } = this.state;
    if (!err) return this.props.children;

    return (
      <div className="crash-gate">
        <h1>编辑台出错了</h1>
        <p>
          页面渲染中断。请先下载恢复副本，再刷新重试。下方错误信息可用于定位卡片参数或程序问题。
        </p>
        <pre>{err.message}</pre>
        <div className="crash-gate-btns">
          <button onClick={()=>{const raw=localStorage.getItem('overlayStudioAutosave')||localStorage.getItem('overlayStudioAutosaveBackup')||'{}';const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([raw],{type:'application/json'}));a.download='工程恢复副本.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);}}>下载恢复副本</button>
          <button onClick={() => location.reload()}>刷新重试</button>
          <button
            className="ghost"
            onClick={() => {
              // 存档可能是坏的:清掉再刷新。用户的 JSON 文件在本地,重新导入即可。
              if (!confirm("清空自动存档并刷新?\n\n(请先下载恢复副本。仅清除当前自动存档，保留恢复备份、收藏和设置)")) return;
              try {
                localStorage.removeItem("overlayStudioAutosave");
              } catch {
                /* 隐私模式下会抛,忽略 */
              }
              location.reload();
            }}
          >
            清空存档后刷新
          </button>
        </div>
        <p className="crash-gate-hint">
          还是不行的话,按 F12 打开控制台,把红色报错截图发给作者。
        </p>
      </div>
    );
  }
}
