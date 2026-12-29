// 给 check-dead-controls 用的「冻结」开发服务 —— 不监听文件,别的对话改代码不会把页面刷掉
import base from "../vite.config";
import { mergeConfig } from "vite";
export default mergeConfig(base, { server: { watch: null, hmr: false } });
