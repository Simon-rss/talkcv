import type { LocalizedText } from "../../lib/schema";

export type StudioPluginId = "style" | "pdf" | "jd" | "outreach" | "more";

export interface StudioPluginMeta {
  id: StudioPluginId;
  icon: string;
  label: LocalizedText;
  hint: LocalizedText;
}

export const STUDIO_PLUGINS: ReadonlyArray<StudioPluginMeta> = [
  {
    id: "style",
    icon: "🎨",
    label: { zh: "风格与版式", en: "Style" },
    hint: { zh: "切换 6 套皮肤、布局骨架或生成 AI 自由创意网页", en: "Switch skins, layout, or bespoke AI webpage" },
  },
  {
    id: "pdf",
    icon: "📄",
    label: { zh: "A4 PDF 简历", en: "A4 PDF" },
    hint: { zh: "4 套专业 A4 模板、AI 重排 STAR 亮点、一键直出高清 PDF", en: "4 A4 templates, AI STAR reflow & direct PDF download" },
  },
  {
    id: "jd",
    icon: "🎯",
    label: { zh: "按 JD 定制", en: "JD Tailor" },
    hint: { zh: "粘贴岗位 JD，自动重排项目与技能亮点", en: "Paste a JD to tailor projects & skills" },
  },
  {
    id: "outreach",
    icon: "✉️",
    label: { zh: "求职文案", en: "Outreach" },
    hint: { zh: "生成 Boss 直聘 / 邮件 / 内推自荐文案", en: "Draft outreach notes & cover letters" },
  },
  {
    id: "more",
    icon: "🔧",
    label: { zh: "更多插件", en: "More" },
    hint: { zh: "原版 PDF 盖 AI 码、JSON 导入导出、克隆岗位分身", en: "Stamp QR on PDF, JSON export, clone variant" },
  },
];

export interface ChatChoice {
  id: string;
  label: string;
  primary?: boolean;
  action:
    | "upload"
    | "sample"
    | "open-plugin"
    | "apply-preset"
    | "generate"
    | "generate-custom"
    | "open-hosting"
    | "switch-tab"
    | "pdf-pages"
    | "pdf-ai"
    | "pdf-download"
    | "undo-version";
  payload?: string;
}

export interface StudioChatMessage {
  id: string;
  role: "assistant" | "user";
  text: string;
  choices?: ChatChoice[];
  meta?: string;
}
