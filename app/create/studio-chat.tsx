"use client";

import {
  Check,
  Copy,
  Download,
  FileUp,
  KeyRound,
  Palette,
  Printer,
  RotateCcw,
  Send,
  ShieldCheck,
  Sparkles,
  Target,
  Wand2,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { CREDIT_COST, creditCostLabel, type CreditBalance } from "../../lib/credits";
import { canUseModel, HOSTED_MODELS, isPromoUnlockedModel, type PlanTier } from "../../lib/models";
import {
  RESUME_PDF_ACCENTS,
  RESUME_PDF_TEMPLATES,
} from "../../lib/pdf-resume-templates.mjs";
import {
  FONT_PAIR_OPTIONS,
  HERO_STYLE_OPTIONS,
  localize,
  PROJECT_LAYOUT_OPTIONS,
  STYLE_PRESETS,
  THEMES,
  type FontPair,
  type HeroStyle,
  type Lang,
  type PortfolioProfile,
  type ProjectLayout,
  type ThemeId,
} from "../../lib/schema";
import { OutreachPanel } from "./outreach-panel";
import { PdfQrStamper } from "./pdf-qr-stamper";
import {
  STUDIO_PLUGINS,
  type ChatChoice,
  type StudioChatMessage,
  type StudioPluginId,
} from "./studio-plugins";

export interface PdfPluginState {
  plan: ReturnType<typeof import("../../lib/pdf-resume-templates.mjs").profileToDefaultResumePdfPlan>;
  autoFit: boolean;
  renderedPages: number;
  targetRole: string;
  targetJd: string;
  aiBusy: boolean;
  aiErr: string | null;
  pdfBusy: boolean;
  pdfErr: string | null;
}

interface StudioChatProps {
  lang: Lang;
  messages: StudioChatMessage[];
  activePlugin: StudioPluginId | null;
  onSelectPlugin: (plugin: StudioPluginId | null) => void;
  onChoice: (choice: ChatChoice) => void;
  onSendMessage: (text: string) => Promise<void>;
  onUploadFile: (file: File) => void;
  uploadingFile: boolean;
  uploadedFileName: string;
  scrubContacts: boolean;
  onToggleScrub: (next: boolean) => void;
  busy: boolean;
  hasGenerated: boolean;
  // Model & BYOK
  currentPlan: PlanTier;
  genMode: "hosted" | "byok";
  onChangeGenMode: (mode: "hosted" | "byok") => void;
  genModelId: string;
  onChangeGenModelId: (id: string) => void;
  genApiKey: string;
  onChangeGenApiKey: (v: string) => void;
  genBaseUrl: string;
  onChangeGenBaseUrl: (v: string) => void;
  genModel: string;
  onChangeGenModel: (v: string) => void;
  // Style plugin props
  theme: ThemeId;
  onChangeTheme: (t: ThemeId) => void;
  selectedPresetId: string;
  onApplyPreset: (presetId: string) => void;
  profile: PortfolioProfile;
  onUpdateLayout: (patch: { heroStyle?: HeroStyle; projectLayout?: ProjectLayout; fontPair?: FontPair }) => void;
  customGenLoading: boolean;
  onGenerateCustomWeb: (prompt?: string) => void;
  onSwitchBackStructured: () => void;
  // JD plugin props
  jdText: string;
  onChangeJdText: (v: string) => void;
  jdSuffix: string;
  onChangeJdSuffix: (v: string) => void;
  jdLoading: boolean;
  jdError: string | null;
  jdNote: string | null;
  onRunJdTailor: () => void;
  // PDF plugin props
  pdfState: PdfPluginState;
  onUpdatePdfPlan: (updater: (prev: PdfPluginState["plan"]) => PdfPluginState["plan"]) => void;
  onTogglePdfAutoFit: (v: boolean) => void;
  onChangePdfRole: (v: string) => void;
  onChangePdfJd: (v: string) => void;
  onRunPdfAiReflow: () => void;
  onResetPdfPlan: () => void;
  onDownloadPdf: () => void;
  onPrintPdf: () => void;
  effectiveSlug?: string;
  // Outreach & More plugin props
  isSignedIn: boolean;
  onRequireAuth: () => void;
  onCredits: (c: CreditBalance) => void;
  onCopyJson: () => void;
  copiedJson: boolean;
  onDownloadJson: () => void;
  onCloneVariant?: () => void;
  canUndo: boolean;
  onUndo: () => void;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
}

export function StudioChat({
  lang,
  messages,
  activePlugin,
  onSelectPlugin,
  onChoice,
  onSendMessage,
  onUploadFile,
  uploadingFile,
  uploadedFileName,
  scrubContacts,
  onToggleScrub,
  busy,
  hasGenerated,
  currentPlan,
  genMode,
  onChangeGenMode,
  genModelId,
  onChangeGenModelId,
  genApiKey,
  onChangeGenApiKey,
  genBaseUrl,
  onChangeGenBaseUrl,
  genModel,
  onChangeGenModel,
  theme,
  onChangeTheme,
  selectedPresetId,
  onApplyPreset,
  profile,
  onUpdateLayout,
  customGenLoading,
  onGenerateCustomWeb,
  onSwitchBackStructured,
  jdText,
  onChangeJdText,
  jdSuffix,
  onChangeJdSuffix,
  jdLoading,
  jdError,
  jdNote,
  onRunJdTailor,
  pdfState,
  onUpdatePdfPlan,
  onTogglePdfAutoFit,
  onChangePdfRole,
  onChangePdfJd,
  onRunPdfAiReflow,
  onResetPdfPlan,
  onDownloadPdf,
  onPrintPdf,
  effectiveSlug,
  isSignedIn,
  onRequireAuth,
  onCredits,
  onCopyJson,
  copiedJson,
  onDownloadJson,
  onCloneVariant,
  canUndo,
  onUndo,
  fileInputRef,
}: StudioChatProps) {
  const zh = lang === "zh";
  const [input, setInput] = useState("");
  const [dragging, setDragging] = useState(false);
  const [byokOpen, setByokOpen] = useState(false);
  const [customStyleHint, setCustomStyleHint] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length, activePlugin]);

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || busy) return;
    setInput("");
    await onSendMessage(trimmed);
  };

  return (
    <section
      className={`af-v2-chat ${dragging ? "af-v2-chat-drag" : ""}`}
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        const file = e.dataTransfer.files?.[0];
        if (file) onUploadFile(file);
      }}
    >
      {/* Hidden resume file input */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,.docx,.txt,.md,.json,image/png,image/jpeg,image/webp"
        style={{ display: "none" }}
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onUploadFile(file);
          e.currentTarget.value = "";
        }}
      />

      {/* Message stream */}
      <div className="af-v2-messages" ref={scrollRef}>
        {messages.map((msg) => (
          <div key={msg.id} className={`af-v2-msg af-v2-msg-${msg.role}`}>
            <div className="af-v2-bubble">
              <div className="af-v2-bubble-text">{msg.text}</div>
              {msg.meta && <div className="af-v2-bubble-meta">{msg.meta}</div>}
              {msg.choices && msg.choices.length > 0 && (
                <div className="af-v2-choices">
                  {msg.choices.map((ch) => (
                    <button
                      key={ch.id}
                      type="button"
                      className={`af-v2-choice-btn ${ch.primary ? "primary" : ""}`}
                      disabled={busy}
                      onClick={() => onChoice(ch)}
                    >
                      {ch.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        ))}
        {busy && (
          <div className="af-v2-msg af-v2-msg-assistant">
            <div className="af-v2-bubble af-v2-typing">
              <Sparkles size={13} />
              <span>{zh ? "AI 正在处理中…" : "AI is working…"}</span>
            </div>
          </div>
        )}
      </div>

      {/* On-demand active plugin card (only visible when user clicks a plugin chip) */}
      {activePlugin && (
        <div className="af-v2-plugin-card">
          <div className="af-v2-plugin-head">
            <span>
              {STUDIO_PLUGINS.find((p) => p.id === activePlugin)?.icon}{" "}
              {localize(STUDIO_PLUGINS.find((p) => p.id === activePlugin)!.label, lang)}
            </span>
            <button
              type="button"
              className="af-v2-plugin-close"
              onClick={() => onSelectPlugin(null)}
              aria-label="Close plugin"
            >
              <X size={13} />
            </button>
          </div>

          {activePlugin === "style" && (
            <div className="af-v2-plugin-body">
              <div className="af-v2-mini-label">{zh ? "视觉皮肤（点一下实时切换）" : "Visual skins"}</div>
              <div className="af-v2-chip-grid">
                {STYLE_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    className={`af-v2-opt ${selectedPresetId === preset.id ? "active" : ""}`}
                    onClick={() => onApplyPreset(preset.id)}
                  >
                    {localize(preset.label, lang)}
                  </button>
                ))}
              </div>
              <div className="af-v2-mini-label" style={{ marginTop: 8 }}>{zh ? "基础主题与骨架" : "Base theme & layout"}</div>
              <div className="af-v2-row-compact">
                {THEMES.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    className={`af-v2-opt ${theme === t.id ? "active" : ""}`}
                    onClick={() => onChangeTheme(t.id)}
                  >
                    <Palette size={11} /> {localize(t.label, lang)}
                  </button>
                ))}
              </div>
              <div className="af-v2-select-row">
                <select
                  value={profile.layoutPlan?.heroStyle ?? "editorial-split"}
                  onChange={(e) => onUpdateLayout({ heroStyle: e.target.value as HeroStyle })}
                  aria-label="Hero layout"
                >
                  {HERO_STYLE_OPTIONS.map((o) => (
                    <option key={o.id} value={o.id}>{localize(o.label, lang)}</option>
                  ))}
                </select>
                <select
                  value={profile.layoutPlan?.projectLayout ?? "card-grid"}
                  onChange={(e) => onUpdateLayout({ projectLayout: e.target.value as ProjectLayout })}
                  aria-label="Project layout"
                >
                  {PROJECT_LAYOUT_OPTIONS.map((o) => (
                    <option key={o.id} value={o.id}>{localize(o.label, lang)}</option>
                  ))}
                </select>
                <select
                  value={profile.layoutPlan?.fontPair ?? "sans-modern"}
                  onChange={(e) => onUpdateLayout({ fontPair: e.target.value as FontPair })}
                  aria-label="Font pair"
                >
                  {FONT_PAIR_OPTIONS.map((o) => (
                    <option key={o.id} value={o.id}>{localize(o.label, lang)}</option>
                  ))}
                </select>
              </div>
              <div className="af-v2-custom-web-row">
                <input
                  type="text"
                  value={customStyleHint}
                  onChange={(e) => setCustomStyleHint(e.target.value)}
                  placeholder={zh ? "或输入自由创意网页要求（如：赛博终端风）" : "Or describe a bespoke AI webpage…"}
                />
                <button
                  type="button"
                  className="af-btn af-btn-secondary"
                  style={{ padding: "6px 10px", fontSize: 12, whiteSpace: "nowrap" }}
                  disabled={customGenLoading}
                  onClick={() => onGenerateCustomWeb(customStyleHint)}
                >
                  <Wand2 size={12} />
                  {customGenLoading ? (zh ? "生成中…" : "Building…") : zh ? "AI 自由网页" : "Bespoke Web"}
                </button>
              </div>
              {profile.renderMode === "custom" && (
                <button type="button" className="af-inline-link" style={{ fontSize: 11.5 }} onClick={onSwitchBackStructured}>
                  {zh ? "切回标准可编辑版式" : "Switch back to structured layout"}
                </button>
              )}
            </div>
          )}

          {activePlugin === "pdf" && (
            <div className="af-v2-plugin-body">
              <div className="af-v2-chip-grid">
                {RESUME_PDF_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    className={`af-v2-opt ${pdfState.plan.template === tpl.id ? "active" : ""}`}
                    onClick={() =>
                      onUpdatePdfPlan((prev) => ({
                        ...prev,
                        template: tpl.id,
                        accentColor: tpl.defaultAccent,
                        fitScale: 1,
                      }))
                    }
                  >
                    {tpl.label[lang]}
                  </button>
                ))}
              </div>
              <div className="af-v2-row-compact" style={{ marginTop: 6 }}>
                {([1, 2] as const).map((n) => (
                  <button
                    key={n}
                    type="button"
                    className={`af-v2-opt ${pdfState.plan.targetPages === n ? "active" : ""}`}
                    onClick={() =>
                      onUpdatePdfPlan((prev) => ({
                        ...prev,
                        targetPages: n,
                        density: n === 1 ? "compact" : "balanced",
                        fitScale: 1,
                      }))
                    }
                  >
                    {n === 1 ? (zh ? "1 页精华" : "1 Page") : zh ? "2 页完整" : "2 Pages"}
                  </button>
                ))}
                {(
                  [
                    ["compact", zh ? "紧凑" : "Tight"],
                    ["balanced", zh ? "标准" : "Std"],
                    ["spacious", zh ? "舒展" : "Airy"],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    className={`af-v2-opt ${pdfState.plan.density === id ? "active" : ""}`}
                    onClick={() => onUpdatePdfPlan((prev) => ({ ...prev, density: id, fitScale: 1 }))}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="af-v2-accent-row">
                {RESUME_PDF_ACCENTS.map((c) => (
                  <button
                    key={c.hex}
                    type="button"
                    title={c.label[lang]}
                    onClick={() => onUpdatePdfPlan((prev) => ({ ...prev, accentColor: c.hex }))}
                    style={{
                      width: 20,
                      height: 20,
                      borderRadius: 999,
                      background: c.hex,
                      border: pdfState.plan.accentColor === c.hex ? "2px solid var(--ink)" : "1px solid rgba(0,0,0,0.18)",
                      cursor: "pointer",
                    }}
                  />
                ))}
                <label className="af-v2-check-inline">
                  <input
                    type="checkbox"
                    checked={pdfState.autoFit}
                    onChange={(e) => onTogglePdfAutoFit(e.target.checked)}
                  />
                  <span>{zh ? "防孤行留白" : "Auto-fit"}</span>
                </label>
                <label className="af-v2-check-inline">
                  <input
                    type="checkbox"
                    checked={pdfState.plan.showQr}
                    disabled={!effectiveSlug}
                    onChange={(e) => onUpdatePdfPlan((prev) => ({ ...prev, showQr: e.target.checked }))}
                  />
                  <span>{zh ? "带 AI 码" : "AI QR"}</span>
                </label>
              </div>
              <div className="af-v2-custom-web-row" style={{ marginTop: 6 }}>
                <input
                  type="text"
                  value={pdfState.targetRole}
                  onChange={(e) => onChangePdfRole(e.target.value)}
                  placeholder={zh ? "可选：目标岗位或粘贴 JD 关键词…" : "Optional: target role or JD…"}
                />
                <button
                  type="button"
                  className="af-btn af-btn-secondary"
                  style={{ padding: "6px 10px", fontSize: 12, whiteSpace: "nowrap" }}
                  disabled={pdfState.aiBusy}
                  onClick={onRunPdfAiReflow}
                >
                  <Sparkles size={12} />
                  {pdfState.aiBusy
                    ? zh ? "重排中…" : "Reflowing…"
                    : `${zh ? "AI 重排" : "AI Reflow"} · ${creditCostLabel(CREDIT_COST.edit, lang, genMode === "byok")}`}
                </button>
                {pdfState.plan.aiNote && (
                  <button type="button" className="af-v2-opt" onClick={onResetPdfPlan} title={zh ? "恢复原文" : "Reset"}>
                    <RotateCcw size={12} />
                  </button>
                )}
              </div>
              {pdfState.plan.aiNote && <div className="af-v2-note">✨ {pdfState.plan.aiNote}</div>}
              {pdfState.aiErr && <div className="af-v2-err">{pdfState.aiErr}</div>}
              {pdfState.pdfErr && <div className="af-v2-err">{pdfState.pdfErr}</div>}
              <div className="af-v2-row-compact" style={{ marginTop: 8 }}>
                <button
                  type="button"
                  className="af-btn af-btn-primary"
                  style={{ flex: 1, justifyContent: "center", padding: "8px 12px", fontSize: 12.5 }}
                  disabled={pdfState.pdfBusy}
                  onClick={onDownloadPdf}
                >
                  <Download size={13} />
                  {pdfState.pdfBusy ? (zh ? "正在生成 PDF…" : "Rendering…") : zh ? "一键下载高清 A4 PDF" : "Download A4 PDF"}
                </button>
                <button
                  type="button"
                  className="af-btn af-btn-secondary"
                  style={{ padding: "8px 10px", fontSize: 12 }}
                  onClick={onPrintPdf}
                  title={zh ? "浏览器打印备用" : "Browser print"}
                >
                  <Printer size={13} />
                </button>
              </div>
            </div>
          )}

          {activePlugin === "jd" && (
            <div className="af-v2-plugin-body">
              <textarea
                rows={3}
                value={jdText}
                onChange={(e) => onChangeJdText(e.target.value)}
                placeholder={zh ? "粘贴目标岗位 JD，AI 自动重排项目与技能亮点（严格不造假）…" : "Paste target JD to tailor projects & skills…"}
              />
              <div className="af-v2-custom-web-row">
                <input
                  type="text"
                  value={jdSuffix}
                  onChange={(e) => onChangeJdSuffix(e.target.value)}
                  placeholder={zh ? "可选链接后缀（如 bytedance）" : "Optional slug suffix (e.g. stripe)"}
                />
                <button
                  type="button"
                  className="af-btn af-btn-primary"
                  style={{ padding: "7px 12px", fontSize: 12, whiteSpace: "nowrap" }}
                  disabled={jdLoading || jdText.trim().length < 20}
                  onClick={onRunJdTailor}
                >
                  <Target size={12} />
                  {jdLoading ? (zh ? "定制中…" : "Tailoring…") : `${zh ? "一键定制" : "Tailor"} · ${creditCostLabel(CREDIT_COST.edit, lang, genMode === "byok")}`}
                </button>
              </div>
              {jdNote && <div className="af-v2-note">✅ {jdNote}</div>}
              {jdError && <div className="af-v2-err">{jdError}</div>}
            </div>
          )}

          {activePlugin === "outreach" && (
            <div className="af-v2-plugin-body">
              <OutreachPanel
                profile={profile}
                lang={lang}
                signedIn={isSignedIn}
                onSignIn={onRequireAuth}
                onCredits={onCredits}
                provider={{
                  providerMode: genMode,
                  hostedModelId: genModelId,
                  apiKey: genApiKey,
                  baseUrl: genBaseUrl,
                  model: genModel,
                }}
              />
            </div>
          )}

          {activePlugin === "more" && (
            <div className="af-v2-plugin-body">
              <div className="af-v2-row-compact" style={{ flexWrap: "wrap" }}>
                {effectiveSlug && <PdfQrStamper slug={effectiveSlug} lang={lang} />}
                <button type="button" className="af-v2-opt" onClick={onCopyJson}>
                  {copiedJson ? <Check size={12} /> : <Copy size={12} />}
                  {copiedJson ? (zh ? "已复制 JSON" : "Copied JSON") : zh ? "复制 JSON" : "Copy JSON"}
                </button>
                <button type="button" className="af-v2-opt" onClick={onDownloadJson}>
                  <Download size={12} />
                  {zh ? "导出 JSON" : "Export JSON"}
                </button>
                {onCloneVariant && (
                  <button type="button" className="af-v2-opt" onClick={onCloneVariant}>
                    <Copy size={12} />
                    {zh ? "克隆新岗位分身" : "Clone variant"}
                  </button>
                )}
                {canUndo && (
                  <button type="button" className="af-v2-opt" onClick={onUndo}>
                    <RotateCcw size={12} />
                    {zh ? "撤销上次修改" : "Undo last edit"}
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Plugin chip bar (5 lightweight on-demand entries) */}
      <div className="af-v2-plugin-bar" role="toolbar" aria-label={zh ? "按需插件" : "Plugins"}>
        {STUDIO_PLUGINS.map((plugin) => (
          <button
            key={plugin.id}
            type="button"
            className={`af-v2-plugin-chip ${activePlugin === plugin.id ? "active" : ""}`}
            title={localize(plugin.hint, lang)}
            onClick={() => onSelectPlugin(activePlugin === plugin.id ? null : plugin.id)}
          >
            <span>{plugin.icon}</span>
            <span>{localize(plugin.label, lang)}</span>
          </button>
        ))}
      </div>

      {/* Unified Chat Composer */}
      <form className="af-v2-composer" onSubmit={(e) => void handleSubmit(e)}>
        {uploadedFileName && (
          <div className="af-v2-attached-pill">
            <FileUp size={11} />
            <span>{uploadedFileName}</span>
          </div>
        )}
        <textarea
          rows={2}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void handleSubmit();
            }
          }}
          placeholder={
            hasGenerated
              ? zh
                ? "直接说你想怎么改（如：把项目精炼成 1 页 PDF / 换成深海蓝 / 突出 AI Agent 经验）…"
                : "Tell AI what to refine (e.g. fit into 1-page PDF, switch to navy theme, highlight metrics)…"
              : zh
                ? "拖入 PDF / Word / 截图，或直接粘贴简历文本、输入你的想法…"
                : "Drop a PDF / Word / screenshot, or paste your résumé text here…"
          }
          disabled={busy || uploadingFile}
        />

        {byokOpen && (
          <div className="af-v2-byok-box">
            <div className="af-v2-row-compact" style={{ marginBottom: 6 }}>
              <button
                type="button"
                className={`af-v2-opt ${genMode === "hosted" ? "active" : ""}`}
                onClick={() => {
                  onChangeGenMode("hosted");
                  setByokOpen(false);
                }}
              >
                {zh ? "TalkCV 托管点数" : "Hosted credits"}
              </button>
              <button
                type="button"
                className={`af-v2-opt ${genMode === "byok" ? "active" : ""}`}
                onClick={() => onChangeGenMode("byok")}
              >
                {zh ? "自带 API Key（0 点）" : "BYOK (0 credits)"}
              </button>
            </div>
            {genMode === "byok" && (
              <div className="af-input-grid">
                <input
                  type="password"
                  value={genApiKey}
                  onChange={(e) => onChangeGenApiKey(e.target.value)}
                  placeholder="API Key (sk-...)"
                  autoComplete="off"
                />
                <input
                  type="text"
                  value={genModel}
                  onChange={(e) => onChangeGenModel(e.target.value)}
                  placeholder="Model (e.g. deepseek-chat)"
                />
                <input
                  type="url"
                  value={genBaseUrl}
                  onChange={(e) => onChangeGenBaseUrl(e.target.value)}
                  placeholder="Base URL"
                />
              </div>
            )}
          </div>
        )}

        <div className="af-v2-composer-foot">
          <div className="af-v2-composer-left">
            <button
              type="button"
              className="af-v2-tool-btn"
              data-tour="upload"
              disabled={uploadingFile}
              title={zh ? "上传简历文件（PDF / Word / 图片 / TXT）" : "Upload résumé (PDF / Word / Image / TXT)"}
              onClick={() => fileInputRef.current?.click()}
            >
              <FileUp size={14} />
              <span>{uploadingFile ? (zh ? "解析中…" : "Parsing…") : zh ? "上传简历" : "Upload"}</span>
            </button>
            <label
              className="af-v2-privacy-inline"
              data-tour="privacy"
              title={zh ? "上传解析时自动抹去手机号与私人邮箱" : "Scrub phone & personal email locally before parsing"}
            >
              <input
                type="checkbox"
                checked={scrubContacts}
                onChange={(e) => onToggleScrub(e.target.checked)}
              />
              <ShieldCheck size={12} />
              <span>{zh ? "本地脱敏" : "Scrub PII"}</span>
            </label>
          </div>

          <div className="af-v2-composer-right">
            {genMode === "hosted" ? (
              <select
                className="af-v2-model-pill"
                value={genModelId}
                onChange={(e) => {
                  if (e.target.value === "__byok__") {
                    onChangeGenMode("byok");
                    setByokOpen(true);
                  } else {
                    onChangeGenModelId(e.target.value);
                  }
                }}
                aria-label={zh ? "选择 AI 模型" : "Select AI model"}
              >
                {HOSTED_MODELS.filter((m) => m.id !== "auto").map((m) => (
                  <option key={m.id} value={m.id} disabled={!canUseModel(m.id, currentPlan)}>
                    {localize(m.label, lang)}{" "}
                    {m.tier === "free"
                      ? "· Free"
                      : isPromoUnlockedModel(m)
                        ? zh ? "· 限免" : "· Promo"
                        : canUseModel(m.id, currentPlan)
                          ? `★ ${m.tier.toUpperCase()}`
                          : `🔒 ${m.tier.toUpperCase()}`}
                  </option>
                ))}
                <option value="__byok__">{zh ? "🔑 自带 API Key (BYOK)…" : "🔑 Use Own API Key (BYOK)…"}</option>
              </select>
            ) : (
              <button
                type="button"
                className="af-v2-tool-btn"
                onClick={() => setByokOpen((v) => !v)}
              >
                <KeyRound size={12} />
                <span>BYOK · {genModel || "Key"}</span>
              </button>
            )}

            <button
              type="submit"
              className="af-v2-send-btn"
              disabled={busy || uploadingFile || !input.trim()}
              aria-label={zh ? "发送" : "Send"}
            >
              <Send size={14} />
            </button>
          </div>
        </div>
      </form>
    </section>
  );
}
