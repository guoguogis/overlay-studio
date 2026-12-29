import type { EffectDef } from '../effects/types';
export function validateParams(def: EffectDef<any>, raw: unknown, label: string): Record<string, unknown> {
    if (raw == null)
        return {};
    if (typeof raw !== 'object' || Array.isArray(raw))
        throw new Error(label + ' params 必须是对象');
    let params = raw as Record<string, unknown>;
    // ShareShift 旧档把刻度文字放在共用的数字 scale 中；卡片及换卡备份都在校验前迁移。
    if (def.id === 'share-shift' && typeof params.scale === 'string') {
        params = { ...params, tickLabels: params.tickLabels === undefined ? params.scale : params.tickLabels };
        delete params.scale;
    }
    for (const control of def.controls) {
        const value = params[control.key];
        if (value === undefined)
            continue;
        const expected = control.type === 'range' ? 'number' : control.type === 'toggle' ? 'boolean' : 'string';
        const numericText = (control.type === 'text' || control.type === 'select') && typeof def.defaults[control.key] === 'number' && typeof value === 'number';
        if ((typeof value !== expected && !numericText) || (typeof value === 'number' && !Number.isFinite(value)))
            throw new Error(label + ' 的 ' + control.label + ' (' + control.key + ') 必须是 ' + expected);
    }
    for (const [key, v] of Object.entries(params)) {
        if (typeof v === 'number' && !Number.isFinite(v))
            throw new Error(label + ' 的 ' + key + ' 必须是有限数字');
        if (['offsetX', 'offsetY', 'scale', 'speed', '__textColorRev'].includes(key) && typeof v !== 'number')
            throw new Error(label + ' 的 ' + key + ' 必须是数字');
    }
    return params;
}
