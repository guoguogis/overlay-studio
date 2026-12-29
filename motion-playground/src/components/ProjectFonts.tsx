import { useEffect } from 'react';
export interface ProjectFont {
    family: string;
    weight?: string;
    url: string;
}
export function ProjectFonts({ assets }: {
    assets?: ProjectFont[];
}) {
    useEffect(() => { const nodes = (assets ?? []).filter(f => /^\/_projects\//.test(f.url)).map(f => { const node = document.createElement('style'); node.textContent = '@font-face{font-family:' + JSON.stringify(f.family) + ';font-weight:' + (/^[1-9]00$/.test(f.weight ?? '') ? f.weight : '400') + ';src:url(' + JSON.stringify(f.url) + ');font-display:swap;}'; document.head.appendChild(node); return node; }); return () => nodes.forEach(n => n.remove()); }, [assets]);
    return null;
}
