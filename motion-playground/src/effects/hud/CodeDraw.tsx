import { useCardElapsed } from './useTimelineTime';
import { codeDrawState } from './codeDrawState';
import { ACCENT_VAR, offsetVars } from './accent';
import type { Terminal3DParams } from './Terminal3D';

/** The source and its SVG result share one clock. Source is displayed, never evaluated. */
export function CodeDraw({params,playToken}: {params:Terminal3DParams;playToken:number}) {
  const t=useCardElapsed(params as Terminal3DParams & {__t?:number;__start?:number},playToken);
  const s=codeDrawState(t,params.drawAt,params.drawMs);
  const lines=['<svg viewBox="0 0 220 180">','  <circle cx="160" cy="45"','          r="22" />','  <path d="M12 160 L78 68','           L144 160 Z" />','</svg>'];
  const active=s.progress===0?0:s.mountain===0?2:s.fill===0?4:5;
  return <div className={`hud cdraw hud-anchor hud-anchor--${params.position} is-in`} data-code-progress={s.progress.toFixed(3)}
    style={{...offsetVars(params),['--hud-acc' as string]:ACCENT_VAR[params.accent??'orange']}}>
    <div style={{opacity:s.enter,transform:`translateY(${(1-s.enter)*12}px)`}}>
      <div className="cdraw-tools">
        {[[params.toolImg1,'Hyperframes'],[params.toolImg2,'Remotion']].map(([src,label])=>
          <div className="cdraw-tool" key={label}>{src&&<img src={src} alt={label}/>}<b>{label}</b></div>)}
      </div>
      <div className="cdraw-stage">
        <div className="cdraw-source">
          <div className="cdraw-bar"><i/><i/><i/><span>{params.file}</span></div>
          <div className="cdraw-code">{lines.map((line,i)=><div key={i} style={{opacity:i>active?.15:i===active?1:.55}}>
            <span className="cdraw-ln">{i+1}</span><code>{i===0?line:line.slice(0,Math.ceil(line.length*(i<=2?s.sun:i<=4?s.mountain:s.fill)))}</code>{i===active&&s.progress<1&&<b className="cdraw-cursor"/>}
          </div>)}</div>
        </div>
        <div className="cdraw-arrow" aria-hidden>→</div>
        <div className="cdraw-result"><span className="cdraw-result-label">SVG</span>
          <svg viewBox="0 0 220 180" role="img" aria-label="代码正在画出太阳和山形">
            <circle cx="160" cy="45" r="22" pathLength="1" stroke="var(--hud-acc)" strokeWidth="4" strokeDasharray="1" strokeDashoffset={1-s.sun} fill="var(--hud-acc)" fillOpacity={s.fill}/>
            <path d="M12 160 L78 68 L144 160 Z" pathLength="1" stroke="var(--hud-acc)" strokeWidth="4" strokeLinejoin="round" strokeDasharray="1" strokeDashoffset={1-s.mountain} fill="var(--hud-acc)" fillOpacity={s.fill*.9}/>
          </svg><div className="cdraw-progress"><i style={{width:`${s.progress*100}%`}}/></div>
        </div>
      </div>
    </div>
  </div>;
}
