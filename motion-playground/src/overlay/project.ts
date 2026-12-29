import { EFFECTS } from '../effects/registry';
import { cameraSource } from '../effects/cameraSource';
import { isCaptionCardKind, parseCaptionCues } from '../captions/timing.mjs';
import { apiUrl } from '../apiBase';
import type { OverlayDoc, OverlayCard } from './types';
import type { SrtLine } from './srt';

export function newProject(): OverlayDoc {
  return { version: 1, projectId: crypto.randomUUID(), cards: [] };
}

/** 保存/导入弹窗用的文件夹选择:POST 带 dir 表示保存到该目录,browse 表示弹系统目录选择框 */
export async function projectFolder(body?: { dir: string; browse?: boolean }): Promise<string | null> {
  // 本地服务卡死时,这个请求也会一直挂着 —— 给个上限,别让保存弹窗一直空着文件夹
  const signal = AbortSignal.timeout(body?.browse ? 150_000 : 10_000);
  const response = await fetch(
    apiUrl('/api/project-folder'),
    body
      ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal }
      : { signal },
  ).catch((error: unknown) => {
    if (error instanceof DOMException && error.name === 'TimeoutError')
      throw new Error('本地服务没有响应,请重启本地服务后重试');
    throw error;
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || '无法访问保存文件夹');
  return result.cancelled ? null : result.dir;
}
export const SRT_CAPTION_CARD_ID = '__srt-caption-track';
export const isCaption = (c: Pick<OverlayCard, 'kind'>) => c.kind === 'caption-track' || isCaptionCardKind(c.kind);
/** 「字幕关闭」要关掉的卡:除了字幕轨和老字幕卡,还有各套风格里 fn=caption 的字幕卡 */
export const isCaptionLayer = (c: Pick<OverlayCard, 'kind'>) => isCaption(c) || EFFECTS.find(e => e.id === c.kind)?.fn === 'caption';
export const visibleCards = (doc: OverlayDoc) => doc.cards.filter(c => doc.captionsVisible !== false || !isCaptionLayer(c));
export function projectDocument(doc: OverlayDoc, srt: SrtLine[] | null, previewVideo?: string | null, origin?: OverlayDoc | null): OverlayDoc {
    return { ...doc, captionsVisible: doc.captionsVisible !== false, autoSrt: doc.autoSrt !== false, layerOrder: "manual", reviewOrigin: origin ? {...origin, reviewOrigin: undefined} : doc.reviewOrigin, projectId: doc.projectId || crypto.randomUUID(), projectName: doc.projectName || '未命名工程',
        srt: srt ?? [], previewVideo: previewVideo === undefined ? doc.previewVideo : previewVideo?.startsWith('/') ? previewVideo : undefined };
}
/** One document supplies both the editor and export, preserving layer order and SRT line breaks. */
export function withSrtCaptionTrack(doc: OverlayDoc, srt: SrtLine[] | null): OverlayDoc {
    if (doc.captionsVisible === false || doc.autoSrt === false || !srt?.length)
        return doc;
    const exclusions = doc.cards.filter(isCaptionLayer).flatMap(c => c.kind === 'caption-track'
        ? parseCaptionCues(c.params.lines as string).map(q => [Math.max(c.start, q.start), Math.min(c.end, q.end)])
        : [[c.start, c.end]]).filter(([a, b]) => b > a);
    const def = EFFECTS.find(e => e.id === 'caption-track')!;
    return { ...doc, cards: [...doc.cards, { id: SRT_CAPTION_CARD_ID, kind: 'caption-track', start: 0,
                end: Math.max(...srt.map(l => l.end)), params: { ...def.defaults, surface: !doc.canvasTransparent,
                    __srtCues: srt.map(l => ({ start: l.start, end: l.end, zh: l.text, en: '' })),
                    __excludeIntervals: exclusions, lineStyles: srt.map(l => l.style ?? {}), lines: '', captionSound: 'none' } }] };
}
export function buildExportJob(input: {
    doc: OverlayDoc | null;
    srt: SrtLine[] | null;
    library: boolean;
    effectId: string;
    params: Record<string, unknown>;
    seconds: number;
    speed: number;
    videoScale?: number;
    /** 特效整体大小(左栏滑杆),导出和预览同一个倍数 */
    scale?: number;
    /** 编辑台「只导出选中的卡」:只留这一张,挪到 0 秒开始,时长 = 卡长 */
    onlyCardId?: string;
}) {
    let doc: OverlayDoc;
    if (input.library) {
        doc = { ...(input.doc ?? { version: 1 as const }), captionsVisible: true, srt: [], cards: [{ id: 'single', kind: input.effectId,
                    start: 0, end: input.seconds, params: { ...input.params } }] };
    }
    else if (input.onlyCardId) {
        const card = input.doc?.cards.find(c => c.id === input.onlyCardId);
        if (!card)
            throw new Error('没找到选中的卡,请在时间轴上重新点选一张');
        // 口播画面按时间轴对位:卡挪到 0 秒后,口播也跟着往后对 card.start 秒,口型才对得上
        const usesCam = !!cameraSource(EFFECTS.find(e => e.id === card.kind), card.params, input.doc?.cam) || (input.doc?.ratio === 'v' && !!input.doc.cam);
        doc = { ...input.doc!, captionsVisible: true, srt: [], camShift: usesCam && card.start > 0 ? card.start : undefined,
            cards: [{ ...card, start: 0, end: card.end - card.start,
                params: card.kind === 'caption-track' ? { ...card.params, __captionOrigin: card.start } : card.params }] };
    }
    else {
        if (!input.doc)
            throw new Error('请先添加卡片或导入字幕');
        doc = withSrtCaptionTrack(input.doc, input.srt);
    }
    doc = { ...doc, videoScale: input.videoScale ?? doc.videoScale, cards: visibleCards(doc) };
    if (!doc.cards.length)
        throw new Error('没有可导出的画面：请添加卡片、字幕或开启字幕显示');
    const tail = .5;
    return { mode: 'timeline', doc, scale: input.scale ?? 1, speed: input.speed, fps: doc.exportFps ?? 29.97,
        duration: input.library ? input.seconds : Math.min(86400, Math.max(...doc.cards.map(c => c.end)) + tail) };
}
