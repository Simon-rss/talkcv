"use client";

import { Check, Copy, ExternalLink, Globe, Lock, Sparkles, Trash2, X } from "lucide-react";
import { useState } from "react";
import { createPortal } from "react-dom";
import { REFERRAL_CREDITS } from "../../lib/credits";
import type { AuthUser } from "../../lib/login";
import { canUseModel, HOSTED_MODELS, isPromoUnlockedModel, type PlanTier } from "../../lib/models";
import { AI_BRIEF_LIMITS, localize, type AiBrief, type Lang, type PortfolioProfile } from "../../lib/schema";
import { SharePoster } from "../share-poster";
import { PdfQrStamper } from "./pdf-qr-stamper";
import { SiteInsights } from "./site-insights";

interface HostingDrawerProps {
  open: boolean;
  onClose: () => void;
  lang: Lang;
  user: AuthUser | null;
  currentPlan: PlanTier;
  onOpenPricing: () => void;
  // Site management
  handle: string;
  onChangeHandle: (v: string) => void;
  publishedUrl: string | null;
  publishedProfile: PortfolioProfile | null;
  publishedExpiresAt: string | null;
  publishError: string | null;
  publishing: boolean;
  onPublish: () => void;
  selectedSite: string | null;
  externalMountOrigin: string | null;
  loadingSiteSlug: string | null;
  onLoadExistingSite: (slug: string) => void;
  onDeleteSite: (slug: string) => void;
  onCloneVariant: () => void;
  cloneNotice: string;
  siteActionError: string;
  // Visitor AI & privacy
  chatMode: "hosted" | "byok";
  onChangeChatMode: (m: "hosted" | "byok") => void;
  chatHostedModelId: string;
  onChangeChatHostedModelId: (id: string) => void;
  savedByokMask: string;
  clearByokKey: boolean;
  onClearByokKey: () => void;
  chatByokApiKey: string;
  onChangeChatByokApiKey: (v: string) => void;
  chatByokModel: string;
  onChangeChatByokModel: (v: string) => void;
  chatByokBaseUrl: string;
  onChangeChatByokBaseUrl: (v: string) => void;
  noindex: boolean | undefined;
  onChangeNoindex: (v: boolean) => void;
  protectedSite: boolean | undefined;
  passcode: string;
  onChangePasscode: (v: string) => void;
  removePasscode: boolean;
  onChangeRemovePasscode: (v: boolean) => void;
  hideBranding: boolean;
  onChangeHideBranding: (v: boolean) => void;
  aiBrief: AiBrief;
  onChangeAiBrief: (updater: (prev: AiBrief) => AiBrief) => void;
}

export function HostingDrawer({
  open,
  onClose,
  lang,
  user,
  currentPlan,
  onOpenPricing,
  handle,
  onChangeHandle,
  publishedUrl,
  publishedProfile,
  publishedExpiresAt,
  publishError,
  publishing,
  onPublish,
  selectedSite,
  externalMountOrigin,
  loadingSiteSlug,
  onLoadExistingSite,
  onDeleteSite,
  onCloneVariant,
  cloneNotice,
  siteActionError,
  chatMode,
  onChangeChatMode,
  chatHostedModelId,
  onChangeChatHostedModelId,
  savedByokMask,
  clearByokKey,
  onClearByokKey,
  chatByokApiKey,
  onChangeChatByokApiKey,
  chatByokModel,
  onChangeChatByokModel,
  chatByokBaseUrl,
  onChangeChatByokBaseUrl,
  noindex,
  onChangeNoindex,
  protectedSite,
  passcode,
  onChangePasscode,
  removePasscode,
  onChangeRemovePasscode,
  hideBranding,
  onChangeHideBranding,
  aiBrief,
  onChangeAiBrief,
}: HostingDrawerProps) {
  const zh = lang === "zh";
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [copiedRef, setCopiedRef] = useState(false);

  if (!open || typeof document === "undefined") return null;

  const publishedSlug = publishedUrl ? new URL(publishedUrl).pathname.split("/").pop() || "" : "";

  return createPortal(
    <div className="af-v2-drawer-backdrop" role="dialog" aria-modal="true" onClick={onClose}>
      <aside className="af-v2-drawer" onClick={(e) => e.stopPropagation()}>
        <div className="af-v2-drawer-head">
          <div>
            <h3>
              <Globe size={16} />
              {zh ? "发布与托管中心" : "Publishing & Hosting Center"}
            </h3>
            <p>
              {zh
                ? "管理专属链接、访客 AI 模型、口令隐私、访客洞察与约面线索"
                : "Manage live links, visitor AI, privacy, insights & recruiter leads"}
            </p>
          </div>
          <button type="button" className="af-icon-pill" onClick={onClose} aria-label="Close">
            <X size={14} />
          </button>
        </div>

        <div className="af-v2-drawer-body">
          {/* 1. Publish handle & live URL */}
          <section className="af-v2-drawer-sec">
            <h4>{zh ? "1. 上线专属链接" : "1. Publish Live Link"}</h4>
            {externalMountOrigin && (
              <div className="af-v2-note" style={{ marginBottom: 8 }}>
                🌐 {zh ? `当前为外部独立站代托管模式（源站：${externalMountOrigin}）` : `External standalone mount (${externalMountOrigin})`}
              </div>
            )}
            <div className="af-publish-row">
              <div className="af-handle-input">
                <span>/u/</span>
                <input
                  type="text"
                  value={handle}
                  onChange={(e) => onChangeHandle(e.target.value)}
                  placeholder="your-name"
                  aria-label="Custom handle"
                />
              </div>
              <button
                type="button"
                className="af-btn af-btn-primary af-publish-btn"
                disabled={publishing}
                onClick={onPublish}
              >
                <Globe size={14} />
                <span>
                  {publishing
                    ? zh ? "发布中…" : "Publishing…"
                    : publishedUrl
                      ? zh ? "更新上线" : "Update Live"
                      : zh ? "立即发布" : "Publish Now"}
                </span>
              </button>
            </div>
            {publishError && <div className="af-v2-err" style={{ marginTop: 8 }}>{publishError}</div>}

            {publishedUrl && (
              <div className="af-v2-live-card">
                <a href={publishedUrl} target="_blank" rel="noreferrer" className="af-v2-live-url">
                  🎉 {publishedUrl} <ExternalLink size={12} />
                </a>
                {publishedExpiresAt && (
                  <div className="af-v2-live-meta">
                    {zh
                      ? `托管有效期至 ${publishedExpiresAt.slice(0, 10)}（免费到期后主页仍永久可访问）`
                      : `Active through ${publishedExpiresAt.slice(0, 10)} (page stays online forever)`}
                  </div>
                )}
                <div className="af-v2-row-compact" style={{ flexWrap: "wrap", marginTop: 8 }}>
                  <button
                    type="button"
                    className="af-icon-pill"
                    onClick={() => {
                      void navigator.clipboard?.writeText(publishedUrl);
                      setCopiedUrl(true);
                      window.setTimeout(() => setCopiedUrl(false), 1800);
                    }}
                  >
                    {copiedUrl ? <Check size={12} /> : <Copy size={12} />}
                    <span>{copiedUrl ? (zh ? "已复制" : "Copied") : zh ? "复制链接" : "Copy URL"}</span>
                  </button>
                  {publishedProfile && publishedSlug && (
                    <SharePoster profile={publishedProfile} slug={publishedSlug} lang={lang} />
                  )}
                  {publishedSlug && <PdfQrStamper slug={publishedSlug} lang={lang} />}
                </div>
              </div>
            )}
          </section>

          {/* 2. My Published Sites */}
          {user && (
            <section className="af-v2-drawer-sec">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
                <h4 style={{ margin: 0 }}>
                  {zh ? "2. 我的已发布站点" : "2. My Sites"}{" "}
                  <small style={{ fontWeight: 500, color: "var(--ink-soft)" }}>
                    ({user.sites.length}/{user.maxSites})
                  </small>
                </h4>
                {user.sites.length > 0 && (
                  <button type="button" className="af-icon-pill" onClick={onCloneVariant}>
                    <Copy size={11} />
                    <span>{zh ? "克隆新岗位版本" : "Clone variant"}</span>
                  </button>
                )}
              </div>
              {user.sites.length === 0 ? (
                <p className="af-v2-muted-p">{zh ? "还没有已发布站点，点击上方「立即发布」即可上线。" : "No published sites yet."}</p>
              ) : (
                <div className="af-mysites-list">
                  {user.sites.map((slug) => (
                    <div className="af-site-entry" key={slug}>
                      <button
                        type="button"
                        className={`af-icon-pill ${publishedUrl?.endsWith(`/u/${slug}`) ? "af-site-active" : ""}`}
                        disabled={loadingSiteSlug !== null}
                        onClick={() => onLoadExistingSite(slug)}
                      >
                        /u/{slug}
                      </button>
                      <button
                        type="button"
                        className="af-site-delete"
                        disabled={loadingSiteSlug !== null}
                        title={zh ? `下线并删除 /u/${slug}` : `Delete /u/${slug}`}
                        onClick={() => onDeleteSite(slug)}
                      >
                        <X size={11} strokeWidth={2.5} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
              {cloneNotice && <div className="af-v2-note" style={{ marginTop: 6 }}>{cloneNotice}</div>}
              {siteActionError && <div className="af-v2-err" style={{ marginTop: 6 }}>{siteActionError}</div>}
            </section>
          )}

          {/* 3. Insights & Recruiter Leads */}
          {user && selectedSite && (
            <section className="af-v2-drawer-sec">
              <h4>{zh ? "3. 访客洞察与约面线索" : "3. Insights & Recruiter Leads"}</h4>
              <SiteInsights
                key={`${user.email}:${selectedSite}:${currentPlan}`}
                slug={selectedSite}
                lang={lang}
                onUpgrade={onOpenPricing}
              />
            </section>
          )}

          {/* 4. Visitor AI Model, Privacy & AI Brief */}
          <section className="af-v2-drawer-sec">
            <h4>
              <Lock size={13} style={{ verticalAlign: "-2px", marginRight: 4 }} />
              {zh ? "4. 访客 AI 与隐私控制" : "4. Visitor AI & Privacy"}
            </h4>

            <div className="af-v2-row-compact" style={{ marginBottom: 8 }}>
              <button
                type="button"
                className={`af-v2-opt ${chatMode === "hosted" ? "active" : ""}`}
                onClick={() => onChangeChatMode("hosted")}
              >
                {zh ? "TalkCV 托管对话" : "Hosted visitor AI"}
              </button>
              <button
                type="button"
                className={`af-v2-opt ${chatMode === "byok" ? "active" : ""}`}
                onClick={() => onChangeChatMode("byok")}
              >
                {zh ? "自带 Key（无限访客）" : "BYOK (Unlimited)"}
              </button>
            </div>

            {chatMode === "hosted" ? (
              <select
                className="af-select"
                value={chatHostedModelId}
                onChange={(e) => onChangeChatHostedModelId(e.target.value)}
                style={{ marginBottom: 10 }}
              >
                {HOSTED_MODELS.map((m) => (
                  <option key={m.id} value={m.id} disabled={!canUseModel(m.id, currentPlan)}>
                    {localize(m.label, lang)}{" "}
                    {m.tier === "free"
                      ? "· Free"
                      : isPromoUnlockedModel(m)
                        ? zh ? "· 限时免费" : "· Promo"
                        : canUseModel(m.id, currentPlan)
                          ? `★ ${m.tier.toUpperCase()}`
                          : `🔒 ${m.tier.toUpperCase()}`}
                  </option>
                ))}
              </select>
            ) : (
              <div className="af-v2-byok-box" style={{ marginBottom: 10 }}>
                {savedByokMask && !clearByokKey && (
                  <div className="af-saved-key-row" style={{ marginBottom: 6 }}>
                    <span>{zh ? `已绑定 Key：${savedByokMask}` : `Saved key: ${savedByokMask}`}</span>
                    <button type="button" className="af-reset-link" onClick={onClearByokKey}>
                      <Trash2 size={12} /> {zh ? "清除" : "Clear"}
                    </button>
                  </div>
                )}
                <div className="af-input-grid">
                  <input
                    type="password"
                    value={chatByokApiKey}
                    onChange={(e) => onChangeChatByokApiKey(e.target.value)}
                    placeholder={savedByokMask ? "留空保留已存 Key" : "Visitor Chat API Key (sk-...)"}
                    autoComplete="off"
                  />
                  <input
                    type="text"
                    value={chatByokModel}
                    onChange={(e) => onChangeChatByokModel(e.target.value)}
                    placeholder="Model (e.g. deepseek-chat)"
                  />
                  <input
                    type="url"
                    value={chatByokBaseUrl}
                    onChange={(e) => onChangeChatByokBaseUrl(e.target.value)}
                    placeholder="Base URL"
                  />
                </div>
              </div>
            )}

            <div className="af-v2-privacy-stack">
              <label className="af-v2-check-row">
                <input type="checkbox" checked={Boolean(noindex)} onChange={(e) => onChangeNoindex(e.target.checked)} />
                <span>{zh ? "禁止搜索引擎收录（仅凭链接访问）" : "Hide from search engines (noindex)"}</span>
              </label>

              <label className="af-v2-check-row">
                <input
                  type="checkbox"
                  checked={hideBranding}
                  disabled={!user?.isPro}
                  onChange={(e) => onChangeHideBranding(e.target.checked)}
                />
                <span>
                  {zh ? "隐藏底部 TalkCV 品牌标识（Pro 专属白标）" : "Hide TalkCV branding footer (Pro)"}
                </span>
              </label>

              <div className="af-v2-passcode-row">
                <input
                  type="password"
                  value={passcode}
                  disabled={removePasscode}
                  onChange={(e) => onChangePasscode(e.target.value)}
                  placeholder={
                    protectedSite
                      ? zh ? "已设访问口令（留空保持不变）" : "Passcode active (leave blank to keep)"
                      : zh ? "可选：设置访问口令（至少 4 位）" : "Optional: set visitor passcode (4+ chars)"
                  }
                  autoComplete="new-password"
                />
                {protectedSite && (
                  <label className="af-v2-check-inline">
                    <input
                      type="checkbox"
                      checked={removePasscode}
                      onChange={(e) => onChangeRemovePasscode(e.target.checked)}
                    />
                    <span>{zh ? "取消口令" : "Remove"}</span>
                  </label>
                )}
              </div>

              <details className="af-v2-brief-details">
                <summary>{zh ? "私有 AI 回答边界与求职偏好（不公开显示）" : "Private AI brief (never shown publicly)"}</summary>
                <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 8 }}>
                  <input
                    type="text"
                    maxLength={AI_BRIEF_LIMITS.workMode}
                    value={aiBrief.workMode ?? ""}
                    onChange={(e) => onChangeAiBrief((p) => ({ ...p, workMode: e.target.value }))}
                    placeholder={zh ? "期望城市 / 远程或混合办公偏好" : "Preferred locations / remote or hybrid"}
                  />
                  <input
                    type="text"
                    maxLength={AI_BRIEF_LIMITS.expectedSalary}
                    value={aiBrief.expectedSalary ?? ""}
                    onChange={(e) => onChangeAiBrief((p) => ({ ...p, expectedSalary: e.target.value }))}
                    placeholder={zh ? "期望薪资区间（仅 HR 问起时回答）" : "Expected compensation"}
                  />
                  <input
                    type="text"
                    maxLength={AI_BRIEF_LIMITS.availability}
                    value={aiBrief.availability ?? ""}
                    onChange={(e) => onChangeAiBrief((p) => ({ ...p, availability: e.target.value }))}
                    placeholder={zh ? "最快到岗时间" : "Availability / notice period"}
                  />
                  <textarea
                    rows={2}
                    maxLength={AI_BRIEF_LIMITS.notes}
                    value={aiBrief.notes ?? ""}
                    onChange={(e) => onChangeAiBrief((p) => ({ ...p, notes: e.target.value }))}
                    placeholder={zh ? "给 AI 分身的补充说明或回答红线" : "Extra notes or boundaries for your AI twin"}
                  />
                </div>
              </details>
            </div>
          </section>

          {/* 5. Referral reward */}
          {user?.referral && (
            <section className="af-v2-drawer-sec">
              <h4>
                <Sparkles size={13} style={{ verticalAlign: "-2px", marginRight: 4 }} />
                {zh ? "邀请好友双方得 Pro 体验" : "Invite Friends for Pro Trial"}
              </h4>
              <p className="af-v2-muted-p">
                {zh
                  ? `好友首次发布简历站后，你得 +${REFERRAL_CREDITS.inviter} 点及 7 天 Pro，好友得 +${REFERRAL_CREDITS.invitee} 点（已邀 ${user.referral.invitedCount}/${user.referral.maxRewards} 人）。`
                  : `Earn +${REFERRAL_CREDITS.inviter} credits & 7d Pro when a friend publishes (${user.referral.invitedCount}/${user.referral.maxRewards} invited).`}
              </p>
              <button
                type="button"
                className="af-icon-pill af-login-pill"
                onClick={() => {
                  const link = `${window.location.origin}/create?ref=${user.referral!.code}`;
                  void navigator.clipboard?.writeText(link);
                  setCopiedRef(true);
                  window.setTimeout(() => setCopiedRef(false), 2000);
                }}
              >
                {copiedRef ? <Check size={12} /> : <Copy size={12} />}
                <span>
                  {copiedRef
                    ? zh ? "已复制邀请链接" : "Copied"
                    : zh ? `复制邀请链接 (${user.referral.code})` : `Copy invite (${user.referral.code})`}
                </span>
              </button>
            </section>
          )}
        </div>
      </aside>
    </div>,
    document.body,
  );
}
