/** 与渲染及合成说明共用的口播槽契约。没有 camSrc 控件的卡不消费全局口播。 */
export function cameraSource(
  definition: { controls: { key: string }[]; defaults: Record<string, unknown>; pipWhen?: (params: Record<string, unknown>) => boolean } | undefined,
  params: Record<string, unknown>,
  fallback?: string,
): string | undefined {
  if (!definition?.controls.some((control) => control.key === "camSrc")) return undefined;
  const merged = { ...definition.defaults, ...params };
  // 小头像开关关着:这张卡不画人,不算运镜卡
  if (merged.avatarOn === false) return undefined;
  if (definition.pipWhen && !definition.pipWhen(merged)) return undefined;
  const source = merged.camSrc || fallback;
  return typeof source === "string" && source ? source : undefined;
}
