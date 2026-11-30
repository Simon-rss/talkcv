"use client";

import {
  ArrowLeft,
  Check,
  Copy,
  Download,
  ExternalLink,
  FileUp,
  Globe,
  ImagePlus,
  KeyRound,
  Lock,
  LogIn,
  LogOut,
  Palette,
  Plus,
  RotateCcw,
  Sparkles,
  Target,
  Trash2,
  User,
  Wand2,
  X,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { CREDIT_COST, PLAN_CREDITS, REFERRAL_CREDITS, creditCostLabel, type CreditBalance } from "../../lib/credits";
import { canUseModel, HOSTED_MODELS, isPromoUnlockedModel, type PlanTier } from "../../lib/models";
import { PromoAnnouncementCard, PromoTopBanner } from "../promo-announcement";
import { captureReferral, readSession, type AuthUser } from "../../lib/login";
import { profile as defaultProfile } from "../../lib/profile";
import {
  AI_BRIEF_LIMITS,
  designTokensToCssVars,
  FONT_PAIR_OPTIONS,
  HERO_STYLE_OPTIONS,
  localize,
  normalizeSlug,
  PROJECT_LAYOUT_OPTIONS,
  STYLE_PRESETS,
  THEMES,
  type AiBrief,
  type FontPair,
  type HeroStyle,
  type Lang,
  type PortfolioProfile,
  type ProjectLayout,
  type SectionId,
  type ThemeId,
} from "../../lib/schema";
import { profileToDefaultResumePdfPlan } from "../../lib/pdf-resume-templates.mjs";
import { StudioLoginDialog } from "../login/login-client";
import { OnboardingTour } from "./onboarding-tour";
import { ContactLinks } from "../contact-links";
import { SiteLinks } from "../public-navigation";
import { PricingModal, requestCheckout, type CheckoutTier } from "./pricing-modal";
import { HostingDrawer } from "./hosting-drawer";
import { PdfPreviewCanvas } from "./pdf-resume-builder";
import { StudioChat } from "./studio-chat";
import type { ChatChoice, StudioChatMessage, StudioPluginId } from "./studio-plugins";

function buildPresetAvatarSvg(initials: string, c1: string, c2: string): string {
  const clean = (initials || "TC").slice(0, 2).replace(/[<>&"']/g, "");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${c1}"/><stop offset="100%" stop-color="${c2}"/></linearGradient></defs><rect width="128" height="128" rx="32" fill="url(#g)"/><text x="50%" y="54%" dominant-baseline="middle" text-anchor="middle" fill="#fff" font-family="system-ui,sans-serif" font-weight="800" font-size="52">${clean}</text></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

const AVATAR_STYLES = [
  { id: "emerald", label: "Emerald", c1: "#0d7a5f", c2: "#0284c7" },
  { id: "indigo", label: "Indigo", c1: "#4f46e5", c2: "#9333ea" },
  { id: "sunset", label: "Sunset", c1: "#ea580c", c2: "#db2777" },
  { id: "slate", label: "Obsidian", c1: "#0f172a", c2: "#334155" },
] as const;

async function resizeImageToAvatarDataUrl(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas not supported");
  const minSide = Math.min(bitmap.width, bitmap.height);
  const sx = (bitmap.width - minSide) / 2;
  const sy = (bitmap.height - minSide) / 2;
  ctx.drawImage(bitmap, sx, sy, minSide, minSide, 0, 0, size, size);
  bitmap.close();
  return canvas.toDataURL("image/webp", 0.85);
}

async function resizeImageToProjectCoverDataUrl(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const maxW = 1120;
  const scale = bitmap.width > maxW ? maxW / bitmap.width : 1;
  const w = Math.max(1, Math.round(bitmap.width * scale));
  const h = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas not supported");
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  return canvas.toDataURL("image/webp", 0.82);
}

async function resizeResumeImageForOcr(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const maxDim = 1600;
  const scale = Math.max(bitmap.width, bitmap.height) > maxDim ? maxDim / Math.max(bitmap.width, bitmap.height) : 1;
  const w = Math.max(1, Math.round(bitmap.width * scale));
  const h = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas not supported");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  return canvas.toDataURL("image/jpeg", 0.86);
}

interface ChatMeta {
  mode: "hosted" | "byok";
  hostedModelId: string;
  hasByokKey: boolean;
  byokKeyMask: string;
  byokBaseUrl: string;
  byokModel: string;
}

const BYOK_PRESETS = [
  { id: "deepseek", label: "DeepSeek", baseUrl: "https://api.deepseek.com/v1", model: "deepseek-chat" },
  { id: "openai", label: "OpenAI", baseUrl: "https://api.openai.com/v1", model: "gpt-4o-mini" },
  { id: "openrouter", label: "OpenRouter", baseUrl: "https://openrouter.ai/api/v1", model: "openai/gpt-4o-mini" },
] as const;

const STUDIO_DRAFT_KEY = "talkcv-studio-draft";
const DEFAULT_HANDLE = "your-name";
const SAMPLE_TRIAL_RESUME_ZH = `林致远 | 高级全栈 & AI 应用工程师 | 上海 | 邮箱：demo@example.com
教育背景：上海交通大学 · 软件工程 本科（2017–2021）
核心技能：TypeScript, React, Next.js, Python, FastAPI, PostgreSQL, Redis, AI Agent, RAG

工作经历：
1. 云帆协作科技（2023.03 – 至今）· 高级全栈工程师
- 负责企业级 AI 知识库与工作流产品研发，服务 40+ 企业团队，日均处理 12 万次问答请求。
2. 星海互娱（2021.07 – 2023.02）· 前端开发工程师
- 主导低代码活动搭建平台重构，首屏加载耗时从 2.8s 降至 0.9s（-68%），支撑大促零故障。

代表项目：
1. 智能客服与 RAG 知识引擎（技术负责人）
- 设计混合检索（BM25 + 向量）与引用溯源机制，回答准确率提升 34%，人工转接率下降 41%。
2. 实时协同表单工作台（核心开发）
- 基于增量补丁同步与乐观锁解决多人编辑冲突，单次保存体积减少 52%，覆盖 15,000+ 日活用户。`;
const SAMPLE_TRIAL_RESUME_EN = `Liam Lin | Senior Full-Stack & AI Engineer | San Francisco | Email: demo@example.com
Education: B.S. in Computer Science (2017–2021)
Skills: TypeScript, React, Next.js, Python, FastAPI, PostgreSQL, Redis, AI Agents, RAG

Experience:
1. CloudSail AI (2023.03 – Present) · Senior Full-Stack Engineer
- Built enterprise RAG & workflow platform serving 40+ teams and 120k daily AI queries.
2. StarWave Tech (2021.07 – 2023.02) · Frontend Engineer
- Re-architected campaign builder, cutting initial load time from 2.8s to 0.9s (-68%).

Featured Projects:
1. Grounded Enterprise RAG Engine (Tech Lead)
- Built hybrid BM25 + vector retrieval with inline citations; raised answer accuracy +34% and reduced escalations -41%.
2. Real-Time Collaborative Form Studio (Core Engineer)
- Implemented incremental patch sync and optimistic locking, cutting save payload by 52% for 15,000+ DAU.`;
const BRIEF_LABELS = {
  expectedSalary: ["期望薪资", "Expected salary"], availability: ["最快到岗时间", "Earliest start date"],
  workMode: ["城市 / 远程偏好", "Location / remote preference"], notes: ["补充说明", "Additional notes"],
  redLines: ["禁止回答的话题", "Topics the AI must decline"],
} as const;

function localizeApiError(raw: string, lang: Lang): string {
  if (lang !== "zh") return raw;
  const s = raw.trim();
  if (/An OpenAI-compatible API key is required/i.test(s)) {
    return "自有 Key 模式需要填入 OpenAI 兼容 API Key（或登录后使用托管点数）。";
  }
  if (/Please sign in with your email/i.test(s)) {
    return "请先使用邮箱登录以使用 TalkCV 托管点数（或切换为自有 API Key）。";
  }
  if (/Daily free generation limit reached/i.test(s)) {
    return "账号剩余点数不足，可升级套餐或使用自有 API Key。";
  }
  if (/Please enter your visitor chat API key/i.test(s)) {
    return "请先填写访客对话的自有 API Key（或切换回免费托管模型）。";
  }
  if (/requires TalkCV Pro/i.test(s)) {
    return "该模型为 TalkCV Pro 专属，请升级 Pro 或切换为自有 API Key 使用。";
  }
  if (/Rate limit exceeded/i.test(s)) {
    return "请求过于频繁，请稍等一分钟后再试。";
  }
  if (/at least 30 characters/i.test(s)) {
    return "请至少输入 30 个字符的简历内容。";
  }
  if (/Invalid API key/i.test(s)) {
    return "API Key 无效，请检查后重试。";
  }
  if (/Check the email address and contact links/i.test(s)) return "请检查邮箱、GitHub、LinkedIn 及博客网址后再发布。";
  if (/Invalid AI brief/i.test(s)) return "请检查求职备忘的内容和字段长度。";
  if (/Profile payload is too large/i.test(s)) return "简历和备忘的总大小超过 2 MB，请压缩图片或精简后再发布。";
  if (/Handle must be/i.test(s)) {
    return "自定义网址仅支持 3–32 位小写字母、数字和连字符。";
  }
  if (/Invalid redemption code/i.test(s)) {
    return "兑换码无效，请检查是否输入正确。";
  }
  if (/already redeemed this code/i.test(s)) {
    return "你的账号已经兑换过该兑换码。";
  }
  if (/already been used/i.test(s)) {
    return "该兑换码已被使用完。";
  }
  if (/Too many redeem attempts/i.test(s)) {
    return "尝试次数过多，请稍等一分钟后再试。";
  }
  return s;
}

type CheckoutChoice = { tier: CheckoutTier; interval: "month" | "year" };

export function CreateStudioClient({ initialLang = "zh", checkout }: { initialLang?: Lang; checkout?: CheckoutChoice }) {
  const [lang, setLang] = useState<Lang>(initialLang);
  const [pendingCheckout, setPendingCheckout] = useState(checkout);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(Boolean(checkout));
  const [authIntent, setAuthIntent] = useState<"generate" | "publish" | null>(null);

  // Generation section state
  const [resumeText, setResumeText] = useState("");
  const [stylePrompt, setStylePrompt] = useState("");
  const [theme, setTheme] = useState<ThemeId>("editorial");
  const [siteUrl, setSiteUrl] = useState("https://mytalkcv.com");
  const [genMode, setGenMode] = useState<"hosted" | "byok">("hosted");
  const [genModelId, setGenModelId] = useState<string>("deepseek-chat");
  const [genByokPreset, setGenByokPreset] = useState<string>("deepseek");
  const [genBaseUrl, setGenBaseUrl] = useState("https://api.deepseek.com/v1");
  const [genModel, setGenModel] = useState("deepseek-chat");
  const [genApiKey, setGenApiKey] = useState("");

  // Generated profile & draft persistence
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [generated, setGenerated] = useState<PortfolioProfile>(defaultProfile);
  const [hasGenerated, setHasGenerated] = useState(false);
  const [draftHydrated, setDraftHydrated] = useState(false);
  const draftOwnerRef = useRef<string | undefined>(undefined);
  const [copied, setCopied] = useState(false);

  // Visitor AI Chat config (independent from generation model!)
  const [chatMode, setChatMode] = useState<"hosted" | "byok">("hosted");
  const [chatHostedModelId, setChatHostedModelId] = useState<string>("auto");
  const [chatByokBaseUrl, setChatByokBaseUrl] = useState("https://api.openai.com/v1");
  const [chatByokModel, setChatByokModel] = useState("gpt-4o-mini");
  const [chatByokApiKey, setChatByokApiKey] = useState("");
  const [savedByokMask, setSavedByokMask] = useState("");
  const [clearByokKey, setClearByokKey] = useState(false);

  // Publishing state
  const [handle, setHandle] = useState(DEFAULT_HANDLE);
  const [briefDraft, setBriefDraft] = useState<{ owner?: string; slug?: string; values: AiBrief }>();
  const briefSlug = normalizeSlug(handle);
  const briefOwner = user?.email;
  const existingBrief = Boolean(user?.sites.includes(briefSlug));
  const aiBrief = briefDraft?.owner === briefOwner && (briefDraft?.slug === briefSlug || (!existingBrief && !briefDraft?.slug))
    ? briefDraft?.values : undefined;
  const [briefOpen, setBriefOpen] = useState(false);
  const [briefReadError, setBriefReadError] = useState(false);
  const needsBrief = existingBrief && !aiBrief;
  useEffect(() => {
    if (!briefOpen || !needsBrief) return;
    const controller = new AbortController();
    fetch(`/api/profiles/${encodeURIComponent(briefSlug)}?edit=1`, { signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) throw new Error();
        const data = await res.json();
        if (!controller.signal.aborted) setBriefDraft({ owner: briefOwner, slug: briefSlug, values: data.aiBrief ?? {} });
      })
      .catch(() => { if (!controller.signal.aborted) setBriefReadError(true); });
    return () => controller.abort();
  }, [briefOpen, needsBrief, briefOwner, briefSlug]);
  const [noindex, setNoindex] = useState<boolean>();
  const [protectedSite, setProtectedSite] = useState<boolean>();
  const [passcode, setPasscode] = useState("");
  const [savedPasscodeSlug, setSavedPasscodeSlug] = useState("");
  const [publishing, setPublishing] = useState(false);
  const [publishedProfile, setPublishedProfile] = useState<PortfolioProfile | null>(null);
  const [publishedUrl, setPublishedUrl] = useState<string | null>(null);
  const [publishedExpires, setPublishedExpires] = useState<string | null>(null);
  const [publishError, setPublishError] = useState<string | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [loadingSiteSlug, setLoadingSiteSlug] = useState<string | null>(null);
  const [siteActionError, setSiteActionError] = useState("");
  const [billingBusy, setBillingBusy] = useState(false);
  const [billingBanner, setBillingBanner] = useState<string | null>(null);
  const [redeemModalOpen, setRedeemModalOpen] = useState(false);
  const [redeemCode, setRedeemCode] = useState("");
  const [redeemBusy, setRedeemBusy] = useState(false);
  const [redeemErr, setRedeemErr] = useState<string | null>(null);
  const [redeemSuccess, setRedeemSuccess] = useState<{
    plan: PlanTier;
    days: number;
    expiresAt: string;
  } | null>(null);
  const [pricingOpen, setPricingOpen] = useState(false);
  const [checkoutBusyTier, setCheckoutBusyTier] = useState<CheckoutTier | null>(null);
  const [cloneNotice, setCloneNotice] = useState<string | null>(null);
  const [externalMountOrigin, setExternalMountOrigin] = useState<string | null>(null);
  const handleInputRef = useRef<HTMLInputElement>(null);
  const [pricingError, setPricingError] = useState<string | null>(null);
  const [refineOpen, setRefineOpen] = useState(false);
  const [customGenLoading, setCustomGenLoading] = useState(false);
  const [customGenError, setCustomGenError] = useState<string | null>(null);
  const [customRefineInput, setCustomRefineInput] = useState("");
  const [jdTailorOpen, setJdTailorOpen] = useState(false);
  const [jdTailorText, setJdTailorText] = useState("");
  const [jdTailorSuffix, setJdTailorSuffix] = useState("");
  const [jdTailorLoading, setJdTailorLoading] = useState(false);
  const [jdTailorError, setJdTailorError] = useState<string | null>(null);
  const [jdTailorNote, setJdTailorNote] = useState<string | null>(null);
  const [editingSkills, setEditingSkills] = useState(false);
  const [skillsDraft, setSkillsDraft] = useState("");
  const [uploadingFile, setUploadingFile] = useState(false);
  const [uploadNote, setUploadNote] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [avatarMenuOpen, setAvatarMenuOpen] = useState(false);
  const [avatarErr, setAvatarErr] = useState<string | null>(null);

  const resetDraft = useCallback(() => {
    setBriefDraft(undefined);
    setResumeText("");
    setStylePrompt("");
    setGenerated(defaultProfile);
    setHasGenerated(false);
    setHandle(DEFAULT_HANDLE);
    setNoindex(undefined);
    setProtectedSite(undefined);
    setPasscode("");
    setSavedPasscodeSlug("");
    setPublishedUrl(null);
    setSavedByokMask("");
    setChatByokApiKey("");
    setClearByokKey(false);
    try {
      window.localStorage.removeItem(STUDIO_DRAFT_KEY);
      window.localStorage.removeItem("talkcv-draft-profile");
    } catch {
      // ignore
    }
  }, []);
  const [pendingRefCode, setPendingRefCode] = useState<string>("");
  const [copiedRef, setCopiedRef] = useState(false);

  const currentPlan: PlanTier = user?.plan ?? "free";
  function updateCredits(email: string | undefined, credits?: CreditBalance | null) {
    if (email && credits) setUser((current) => current?.email === email ? { ...current, credits } : current);
  }

  // Restore user session + check ?upgraded= / ?ref=
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    let rafId: number | null = null;
    const activeRef = captureReferral(params.get("ref"));
    if (params.get("upgraded") || activeRef) {
      const upgradedParam = params.get("upgraded");
      rafId = window.requestAnimationFrame(() => {
        if (activeRef) setPendingRefCode(activeRef);
        if (upgradedParam) {
          const upgradedTier = upgradedParam === "max" ? "Max" : "Pro";
          setBillingBanner(
            lang === "zh"
              ? `支付已完成！TalkCV ${upgradedTier} 权益（高级模型、AI 实时精修和每月点数）正在同步生效。`
              : `Payment received! Your TalkCV ${upgradedTier} models, AI Live Refine and monthly credits are activating.`,
          );
        }
      });
      if (upgradedParam) {
        params.delete("upgraded");
        const q = params.toString();
        window.history.replaceState(null, "", `${window.location.pathname}${q ? `?${q}` : ""}`);
      }
    }
    const controller = new AbortController();
    const syncSession = () =>
      readSession(controller.signal)
        .then((current) => {
          if (controller.signal.aborted) return;
          const nextEmail = current?.email;
          if (draftOwnerRef.current && nextEmail !== draftOwnerRef.current) {
            draftOwnerRef.current = nextEmail;
            resetDraft();
          } else if (nextEmail && !draftOwnerRef.current) {
            draftOwnerRef.current = nextEmail;
          }
          setUser(current);
        })
        .catch(() => {});
    void syncSession();
    const onFocus = () => void syncSession();
    const onVisibility = () => {
      if (document.visibilityState === "visible") void syncSession();
    };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      controller.abort();
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibility);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, [lang, resetDraft]);

  const startPlanCheckout = async (tier: CheckoutTier, interval: "month" | "year", discountCode?: string) => {
    setCheckoutBusyTier(tier);
    setPricingError(null);
    try {
      const url = await requestCheckout(tier, interval, lang === "zh" ? "onetime" : "subscription", discountCode);
      if (url) {
        window.location.assign(url);
      } else {
        setPendingCheckout({ tier, interval });
        setPricingOpen(false);
        setAuthModalOpen(true);
      }
    } catch (err) {
      const msg = err instanceof Error && err.message ? err.message : "";
      setPricingError(msg || (lang === "zh" ? "暂时无法打开收银台，请稍后重试。" : "Checkout is unavailable. Please try again later."));
      setPricingOpen(true);
    } finally {
      setCheckoutBusyTier(null);
    }
  };

  const openBillingPortal = async () => {
    setBillingBusy(true);
    try {
      const res = await fetch("/api/billing/portal", { method: "POST" });
      const data = (await res.json()) as { portalUrl?: string; error?: string };
      if (!res.ok || !data.portalUrl) throw new Error(data.error || "Could not open billing portal.");
      window.open(data.portalUrl, "_blank", "noopener,noreferrer");
    } catch (err) {
      setBillingBanner(localizeApiError(err instanceof Error ? err.message : "Could not open billing portal.", lang));
    } finally {
      setBillingBusy(false);
    }
  };

  const submitRedeemCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      setRedeemModalOpen(false);
      setAuthModalOpen(true);
      return;
    }
    setRedeemErr(null);
    setRedeemBusy(true);
    try {
      const res = await fetch("/api/billing/redeem", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ code: redeemCode.trim() }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        plan?: PlanTier;
        isPro?: boolean;
        isMax?: boolean;
        dailyLimit: number;
        editDailyLimit: number;
        credits: CreditBalance;
        maxSites: number;
        days?: number;
        expiresAt?: string;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        throw new Error(data.error || "Invalid redemption code.");
      }
      const nextPlan: PlanTier = data.plan === "max" ? "max" : "pro";
      const nextDailyLimit = data.dailyLimit;
      const nextEditLimit = data.editDailyLimit;
      setUser({
        ...user,
        plan: nextPlan,
        quotaPeriod: "month",
        maxSites: data.maxSites,
        credits: data.credits,
        isPro: true,
        isMax: nextPlan === "max",
        isTrial: false,
        dailyLimit: nextDailyLimit,
        editDailyLimit: nextEditLimit,
      });
      fetch("/api/auth/me")
        .then((resp) => (resp.ok ? resp.json() : null))
        .then((me: { user?: AuthUser | null } | null) => {
          if (me?.user) setUser(me.user);
        })
        .catch(() => {});
      setRedeemCode("");
      const expDate = data.expiresAt ? data.expiresAt.slice(0, 10) : "";
      setRedeemSuccess({
        plan: nextPlan,
        days: data.days ?? 30,
        expiresAt: expDate,
      });
      setBillingBanner(
        lang === "zh"
          ? `兑换成功！已开通 TalkCV ${nextPlan.toUpperCase()}（+${data.days ?? 30} 天，有效期至 ${expDate}）。`
          : `Code redeemed! TalkCV ${nextPlan.toUpperCase()} activated (+${data.days ?? 30} days, valid until ${expDate}).`,
      );
    } catch (err) {
      setRedeemErr(localizeApiError(err instanceof Error ? err.message : "Redemption failed.", lang));
    } finally {
      setRedeemBusy(false);
    }
  };

  // Restore saved Studio draft on mount (fixes refresh losing draft & model selectors!)
  useEffect(() => {
    const raf = window.requestAnimationFrame(() => {
      try {
        const raw = window.localStorage.getItem(STUDIO_DRAFT_KEY);
        if (raw) {
          const d = JSON.parse(raw) as {
            ownerEmail?: string;
            resumeText?: string;
            stylePrompt?: string;
            theme?: ThemeId;
            handle?: string;
            generated?: PortfolioProfile;
            noindex?: boolean;
            protectedSite?: boolean;
            savedPasscodeSlug?: string;
            hasGenerated?: boolean;
            genMode?: "hosted" | "byok";
            genModelId?: string;
            chatMode?: "hosted" | "byok";
            chatHostedModelId?: string;
          };
          if (typeof d.ownerEmail === "string" && d.ownerEmail) draftOwnerRef.current = d.ownerEmail;
          if (typeof d.resumeText === "string") setResumeText(d.resumeText);
          if (typeof d.stylePrompt === "string") setStylePrompt(d.stylePrompt);
          if (d.theme === "editorial" || d.theme === "terminal" || d.theme === "bento") setTheme(d.theme);
          if (typeof d.handle === "string" && d.handle) setHandle(d.handle);
          if (d.genMode === "hosted" || d.genMode === "byok") setGenMode(d.genMode);
          if (typeof d.genModelId === "string" && d.genModelId) setGenModelId(d.genModelId);
          if (d.chatMode === "hosted" || d.chatMode === "byok") setChatMode(d.chatMode);
          if (typeof d.chatHostedModelId === "string" && d.chatHostedModelId) {
            setChatHostedModelId(d.chatHostedModelId);
          }
          setNoindex(d.noindex);
          setProtectedSite(d.protectedSite);
          setSavedPasscodeSlug(d.savedPasscodeSlug ?? "");
          if (d.generated && d.hasGenerated) {
            setGenerated(d.generated);
            setHasGenerated(true);
          }
        }
        // Honor ?handle=<slug> from Claim links (takes precedence over draft handle)
        const queryHandle = new URLSearchParams(window.location.search).get("handle")?.trim().toLowerCase();
        if (queryHandle && /^[a-z0-9][a-z0-9-]{1,30}[a-z0-9]$/.test(queryHandle)) {
          setHandle(queryHandle);
          setNoindex(undefined);
          setProtectedSite(undefined);
          setSavedPasscodeSlug("");
        }
      } catch {
        // ignore corrupted draft
      } finally {
        setDraftHydrated(true);
      }
    });
    return () => window.cancelAnimationFrame(raf);
  }, []);

  // Persist Studio draft whenever key fields change
  useEffect(() => {
    if (!draftHydrated) return;
    try {
      window.localStorage.setItem(
        STUDIO_DRAFT_KEY,
        JSON.stringify({
          ownerEmail: user?.email ?? draftOwnerRef.current,
          resumeText,
          stylePrompt,
          theme,
          handle,
          generated,
          hasGenerated,
          noindex, protectedSite, savedPasscodeSlug,
          genMode,
          genModelId,
          chatMode,
          chatHostedModelId,
        }),
      );
      if (hasGenerated) {
        window.localStorage.setItem("talkcv-draft-profile", JSON.stringify({ ...generated, theme }));
      }
    } catch {
      // ignore storage quota
    }
  }, [
    draftHydrated,
    user?.email,
    noindex, protectedSite, savedPasscodeSlug,
    resumeText,
    stylePrompt,
    theme,
    handle,
    generated,
    hasGenerated,
    genMode,
    genModelId,
    chatMode,
    chatHostedModelId,
  ]);

  const loadExistingSite = async (slug: string) => {
    setLoadingSiteSlug(slug);
    setPublishError(null);
    try {
      const res = await fetch(`/api/profiles/${encodeURIComponent(slug)}?edit=1`);
      const data = (await res.json()) as {
        profile?: PortfolioProfile;
        externalOrigin?: string;
        expiresAt?: string;
        privacy?: { noindex: boolean; protected: boolean };
        aiBrief?: AiBrief;
        chatMeta?: ChatMeta;
        error?: string;
      };
      if (!res.ok || !data.profile) throw new Error(data.error || "Could not load site.");
      setExternalMountOrigin(data.externalOrigin || null);
      setGenerated(data.profile);
      setHasGenerated(true);
      setTheme(data.profile.theme || "editorial");
      setStylePrompt(data.profile.stylePrompt || data.profile.ai?.stylePrompt || "");
      setHandle(slug);
      setBriefDraft({ owner: user?.email, slug, values: data.aiBrief ?? {} });
      setPublishedProfile(data.profile);
      setPublishedUrl(`${window.location.origin}/u/${slug}`);
      setPublishedExpires(data.expiresAt ? data.expiresAt.slice(0, 10) : null);
      setNoindex(Boolean(data.privacy?.noindex));
      setProtectedSite(Boolean(data.privacy?.protected));
      setSavedPasscodeSlug(data.privacy?.protected ? slug : "");
      setPasscode("");
      if (data.chatMeta) {
        setChatMode(data.chatMeta.mode);
        setChatHostedModelId(data.chatMeta.hostedModelId || "auto");
        setSavedByokMask(data.chatMeta.hasByokKey ? data.chatMeta.byokKeyMask : "");
        if (data.chatMeta.byokBaseUrl) setChatByokBaseUrl(data.chatMeta.byokBaseUrl);
        if (data.chatMeta.byokModel) setChatByokModel(data.chatMeta.byokModel);
        setChatByokApiKey("");
        setClearByokKey(false);
      }
    } catch (err) {
      setPublishError(err instanceof Error ? err.message : "Failed to load site.");
    } finally {
      setLoadingSiteSlug(null);
    }
  };

  const deleteSite = async (slug: string) => {
    const message = lang === "zh" ? `确认下线 /u/${slug}？该链接将失效，并释放一个站点名额。` : `Take /u/${slug} offline? Its link will stop working and a site slot will be freed.`;
    if (!window.confirm(message)) return;
    setLoadingSiteSlug(slug);
    setSiteActionError("");
    try {
      const res = await fetch(`/api/profiles/${encodeURIComponent(slug)}`, { method: "DELETE" });
      if (!res.ok) throw new Error();
      const { sites } = await res.json();
      setUser((previous) => previous && { ...previous, sites });
      if (publishedUrl?.endsWith(`/u/${slug}`)) {
        setBriefDraft(undefined);
        setPublishedUrl(null);
        setPublishedExpires(null);
        setExternalMountOrigin(null);
      }
    } catch {
      setSiteActionError(lang === "zh" ? "未能下线站点，请刷新后重试。" : "Could not remove the site. Refresh and try again.");
    } finally {
      setLoadingSiteSlug(null);
    }
  };

  function authenticated(account: AuthUser) {
    if (draftOwnerRef.current && draftOwnerRef.current !== account.email) {
      resetDraft();
    }
    draftOwnerRef.current = account.email;
    setUser(account);
    setPendingRefCode("");
    setAuthModalOpen(false);
    setAuthIntent(null);
    const url = new URL(window.location.href);
    if (url.searchParams.has("ref")) {
      url.searchParams.delete("ref");
      window.history.replaceState(null, "", url);
    }
    if (pendingCheckout) {
      setPendingCheckout(undefined);
      window.history.replaceState(null, "", window.location.pathname);
      void startPlanCheckout(pendingCheckout.tier, pendingCheckout.interval);
    } else if (authIntent === "generate") void generateProfile(account, true);
    else if (authIntent === "publish") void publishLiveSite(account);
  }

  const closeAuth = () => {
    setAuthModalOpen(false);
    setAuthIntent(null);
    if (pendingCheckout) {
      setPendingCheckout(undefined);
      window.history.replaceState(null, "", window.location.pathname);
    }
  };

  const logout = async () => {
    draftOwnerRef.current = undefined;
    resetDraft();
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    setUser(null);
  };

  const processResumeFile = async (file: File) => {
    setError(null);
    setUploadNote(null);
    const name = file.name || "resume";
    const ext = name.toLowerCase().split(".").pop() || "";

    if (file.size > 5 * 1024 * 1024) {
      setError(lang === "zh" ? "文件超过 5MB 限制，请压缩后再上传。" : "File exceeds the 5 MB limit.");
      return;
    }

    if (ext === "txt" || ext === "md" || ext === "markdown" || ext === "json") {
      const text = await file.text();
      setResumeText(text.slice(0, 14000));
      setUploadNote(lang === "zh" ? `已导入 ${name}` : `Loaded ${name}`);
      return;
    }

    if (ext === "doc") {
      setError(
        lang === "zh"
          ? "暂不支持旧版 .doc 格式，请先另存为 .docx 或导出 .pdf 再上传。"
          : "Legacy .doc is not supported directly. Please save as .docx or .pdf and upload again.",
      );
      return;
    }

    const isImage = ext === "png" || ext === "jpg" || ext === "jpeg" || ext === "webp";
    if (isImage) {
      if (!user) {
        setError(lang === "zh" ? "请先邮箱登录后再上传简历图片自动识别。" : "Please sign in first to extract text from résumé images.");
        setAuthModalOpen(true);
        return;
      }
      setUploadingFile(true);
      try {
        const imageDataUrl = await resizeResumeImageForOcr(file);
        const res = await fetch("/api/parse-resume-image", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ imageDataUrl, fileName: name }),
        });
        const data = (await res.json().catch(() => ({}))) as { text?: string; chars?: number; error?: string };
        if (!res.ok || !data.text) {
          throw new Error(data.error || `HTTP ${res.status}`);
        }
        setResumeText(data.text.slice(0, 14000));
        setUploadNote(
          lang === "zh"
            ? `已从简历图片识别 ${data.chars ?? data.text.length} 字（${name}）`
            : `Extracted ${data.chars ?? data.text.length} chars from ${name}`,
        );
      } catch (err) {
        setError(localizeApiError(err instanceof Error ? err.message : "Image OCR failed.", lang));
      } finally {
        setUploadingFile(false);
      }
      return;
    }

    if (ext !== "pdf" && ext !== "docx") {
      setError(
        lang === "zh"
          ? "不支持该文件格式，请上传 .pdf、.docx、简历截图（.png/.jpg/.webp）、.md、.txt 或 .json。"
          : "Unsupported format. Please upload .pdf, .docx, image (.png/.jpg/.webp), .md, .txt, or .json.",
      );
      return;
    }

    setUploadingFile(true);
    try {
      const res = await fetch("/api/parse-resume", {
        method: "POST",
        headers: {
          "content-type": "application/octet-stream",
          "x-filename": encodeURIComponent(name),
        },
        body: file,
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        text?: string;
        pages?: number;
        code?: string;
        error?: string;
      };
      if (!res.ok || !data.text) {
        if (data.code === "SCANNED_PDF") {
          throw new Error(
            lang === "zh"
              ? "检测到这份 PDF 可能是纯图片扫描件，无法直接提取文字。请导出可复制文字版 PDF / Word（.docx），或直接粘贴文本。"
              : data.error || "Scanned image PDF detected.",
          );
        }
        throw new Error(data.error || (lang === "zh" ? "文件解析失败，请检查文件是否加密或损坏。" : "Failed to parse file."));
      }
      setResumeText(data.text.slice(0, 14000));
      setUploadNote(
        lang === "zh"
          ? `已成功解析 ${name}${data.pages ? `（共 ${data.pages} 页，${data.text.length} 字）` : `（${data.text.length} 字）`}`
          : `Parsed ${name}${data.pages ? ` (${data.pages} pages, ${data.text.length} chars)` : ` (${data.text.length} chars)`}`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : lang === "zh" ? "简历解析失败。" : "Failed to parse resume.");
    } finally {
      setUploadingFile(false);
    }
  };

  const onFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    await processResumeFile(file);
  };

  const onAvatarFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setAvatarErr(null);
    if (!file.type.startsWith("image/")) {
      setAvatarErr(lang === "zh" ? "请上传图片文件（PNG / JPG / WebP）。" : "Please upload an image file.");
      return;
    }
    try {
      const dataUrl = await resizeImageToAvatarDataUrl(file);
      setGenerated((prev) => ({ ...prev, basics: { ...prev.basics, avatar: dataUrl } }));
      setHasGenerated(true);
      setAvatarMenuOpen(false);
    } catch {
      setAvatarErr(lang === "zh" ? "图片处理失败，请换一张重试。" : "Failed to process image.");
    }
  };

  const generateProfile = async (account: AuthUser | null, keepDraftSettings = false) => {
    setError(null);
    setLoading(true);
    const useGuestTrial = !account && genMode === "hosted";
    try {
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          resumeText,
          stylePrompt: stylePrompt.trim() || undefined,
          theme,
          siteUrl,
          providerMode: genMode,
          hostedModelId: genModelId,
          ...(useGuestTrial ? { guestTrial: true } : {}),
          ...(genMode === "byok"
            ? {
                apiKey: genApiKey.trim() || undefined,
                baseUrl: genBaseUrl.trim() || undefined,
                model: genModel.trim() || undefined,
              }
            : {}),
        }),
      });
      const data = (await res.json()) as {
        profile?: PortfolioProfile;
        credits?: CreditBalance;
        guestTrialUsed?: boolean;
        guestTrialExhausted?: boolean;
        error?: string;
      };
      if (account) updateCredits(account.email, data.credits);
      if (res.status === 401 && useGuestTrial) {
        try { window.localStorage.setItem("talkcv-guest-trial-used", "1"); } catch {}
        setAuthIntent("generate");
        setAuthModalOpen(true);
        return;
      }
      if (!res.ok || !data.profile) {
        throw new Error(data.error || "Generation failed.");
      }
      if (data.guestTrialUsed) {
        try { window.localStorage.setItem("talkcv-guest-trial-used", "1"); } catch {}
        setBillingBanner(
          lang === "zh"
            ? "🎉 已免登录为你生成预览草稿！可自由点击修改文字或切换皮肤，点击「发布 / 更新专属链接」验证邮箱即可永久绑定并上线。"
            : "🎉 Preview draft generated! Click any text to edit or switch skins, then click Publish to verify your email and go live.",
        );
      }
      setGenerated(data.profile);
      setHasGenerated(true);
      setPublishedUrl(null);
      const suggested = data.profile.basics.name.en
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 24);
      if (suggested.length >= 3 && (!keepDraftSettings || handle === DEFAULT_HANDLE)) setHandle(suggested);
    } catch (err) {
      setError(localizeApiError(err instanceof Error ? err.message : "Failed to generate profile.", lang));
    } finally {
      setLoading(false);
    }
  };

  const downloadJson = () => {
    const blob = new Blob([`${JSON.stringify({ ...generated, theme }, null, 2)}\n`], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "profile.json";
    a.click();
    URL.revokeObjectURL(url);
  };

  const copyJson = async () => {
    await navigator.clipboard?.writeText(`${JSON.stringify({ ...generated, theme }, null, 2)}\n`);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const openFullscreenPreview = () => {
    if (externalMountOrigin && handle.trim()) {
      window.open(`/u/${encodeURIComponent(normalizeSlug(handle))}`, "_blank", "noopener,noreferrer");
      return;
    }
    window.localStorage.setItem(
      "talkcv-draft-profile",
      JSON.stringify({ ...generated, theme }),
    );
    const publishedSlug = publishedUrl?.match(/\/u\/([^/?#]+)/)?.[1] ?? "";
    const query = publishedSlug
      ? `handle=${encodeURIComponent(publishedSlug)}&lang=${lang}`
      : `lang=${lang}`;
    window.open(`/preview?${query}`, "_blank", "noopener,noreferrer");
  };

  const publishLiveSite = async (account: AuthUser) => {
    setPublishError(null);
    if (protectedSite && (passcode || savedPasscodeSlug !== normalizeSlug(handle)) && !/^[A-Za-z0-9]{4,8}$/.test(passcode)) {
      setPublishError(lang === "zh" ? "请输入 4 到 8 位字母或数字作为口令。" : "Enter a passcode of 4 to 8 letters or digits.");
      return;
    }
    setPublishing(true);
    try {
      const res = await fetch("/api/publish", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          slug: handle,
          aiBrief,
          privacy: { noindex, protected: protectedSite, passcode: protectedSite && passcode ? passcode : undefined },
          profile: { ...generated, theme, ...(stylePrompt.trim() ? { stylePrompt: stylePrompt.trim() } : {}) },
          chatConfig:
            chatMode === "byok"
              ? {
                  mode: "byok",
                  byokApiKey: chatByokApiKey.trim() || undefined,
                  byokBaseUrl: chatByokBaseUrl.trim() || undefined,
                  byokModel: chatByokModel.trim() || undefined,
                  clearByokKey,
                }
              : {
                  mode: "hosted",
                  hostedModelId: chatHostedModelId,
                },
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        url?: string;
        slug?: string;
        expiresAt?: string;
        privacy?: { noindex: boolean; protected: boolean };
        chatMeta?: ChatMeta;
        referralReward?: { credits: number; trialDays: number; inviterRewarded?: boolean };
        error?: string;
      };
      if (!res.ok || !data.url) {
        throw new Error(data.error || "Publish failed.");
      }
      if (data.slug) setHandle(data.slug);
      if (aiBrief && data.slug) setBriefDraft({ owner: account.email, slug: data.slug, values: aiBrief });
      setPublishedProfile(generated);
      setPublishedUrl(data.url);
      setNoindex(Boolean(data.privacy?.noindex));
      setProtectedSite(Boolean(data.privacy?.protected));
      setSavedPasscodeSlug(data.privacy?.protected ? data.slug ?? handle : "");
      setPasscode("");
      setPublishedExpires(data.expiresAt ? data.expiresAt.slice(0, 10) : null);
      if (data.chatMeta) {
        setSavedByokMask(data.chatMeta.hasByokKey ? data.chatMeta.byokKeyMask : "");
        setChatByokApiKey("");
        setClearByokKey(false);
      }
      if (data.referralReward) {
        const r = data.referralReward;
        setBillingBanner(
          lang === "zh"
            ? r.inviterRewarded !== false
              ? `🎁 好友邀请奖励已发放！你已解锁 ${r.trialDays} 天 Pro 体验（+${r.credits} 奖励点），好友获得 +${REFERRAL_CREDITS.inviter} 点及 7 天 Pro 体验。`
              : `🎁 好友邀请奖励已发放！你已解锁 ${r.trialDays} 天 Pro 体验（+${r.credits} 奖励点）！`
            : r.inviterRewarded !== false
              ? `🎁 Referral reward unlocked! You received ${r.trialDays}-day Pro trial (+${r.credits} bonus credits), and your friend earned ${REFERRAL_CREDITS.inviter} credits and 7 days of Pro.`
              : `🎁 Referral reward unlocked! You received ${r.trialDays}-day Pro trial (+${r.credits} bonus credits)!`,
        );
        fetch("/api/auth/me")
          .then((resp) => (resp.ok ? resp.json() : null))
          .then((me: { user?: AuthUser | null } | null) => {
            const updated = me?.user;
            if (updated?.email === account.email) setUser((current) => current?.email === account.email ? updated : current);
          })
          .catch(() => {});
      } else if (data.slug) {
        const slug = data.slug;
        setUser((current) => current?.email === account.email && !current.sites.includes(slug)
          ? { ...current, sites: [...current.sites, slug] } : current);
      }
    } catch (err) {
      setPublishError(localizeApiError(err instanceof Error ? err.message : "Publish failed.", lang));
    } finally {
      setPublishing(false);
    }
  };

  function startDraftAction(action: "generate" | "publish") {
    if (!user) {
      if (action === "generate" && genMode === "hosted") {
        let alreadyUsed = false;
        try { alreadyUsed = window.localStorage.getItem("talkcv-guest-trial-used") === "1"; } catch {}
        if (!alreadyUsed) {
          void generateProfile(null);
          return;
        }
      }
      if (action === "generate" && genMode === "byok" && genApiKey.trim()) {
        void generateProfile(null);
        return;
      }
      setAuthIntent(action);
      setAuthModalOpen(true);
    } else if (action === "generate") void generateProfile(user);
    else void publishLiveSite(user);
  }

  const selectedSite = user?.sites.find((slug) => publishedUrl?.endsWith(`/u/${slug}`))
    ?? user?.sites.find((slug) => slug === normalizeSlug(handle)) ?? user?.sites[0];
  const remaining = user?.credits.remaining ?? PLAN_CREDITS.free;
  const balanceLabel = lang === "zh" ? `剩余 ${remaining} 点` : `${remaining} credits left`;
  const tailorSiteForJd = async () => {
    const jd = jdTailorText.trim();
    if (!jd) return;
    if (!user && genMode !== "byok") {
      setAuthModalOpen(true);
      return;
    }
    const canAiEdit = Boolean(user?.isPro) || (genMode === "byok" && Boolean(genApiKey.trim()));
    if (!canAiEdit) {
      setPricingOpen(true);
      return;
    }
    setJdTailorLoading(true);
    setJdTailorError(null);
    setJdTailorNote(null);
    try {
      const instruction =
        lang === "zh"
          ? `请针对下方目标岗位 JD 定制这份个人简历站点：
1) 重排 projects[]，把与目标 JD 最相关的项目放到最前面。
2) 把与 JD 匹配的技能移到 skills[] 前排。
3) 优化 basics.headline、basics.intro 和项目摘要，突出与目标岗位的真实契合点。
4) 严格保持事实真实：绝不编造简历中不存在的技能、公司、项目或指标，并同步保持中英文双语字段一致。

目标岗位 JD：
${jd.slice(0, 3000)}`
          : `Tailor this portfolio specifically for the target JD below:
1) Reorder projects[] so the most relevant project for this JD is first.
2) Move matching skills to the front of skills[].
3) Sharpen basics.headline, basics.intro, and project summaries to emphasize genuine alignment with the JD.
4) STRICT FACTUAL FIDELITY: NEVER invent any skills, employers, projects, or metrics not already present in the profile. Keep both en and zh synced.

Target JD:
${jd.slice(0, 3000)}`;
      const res = await fetch("/api/edit", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          profile: generated,
          theme,
          lang,
          instruction,
          providerMode: genMode,
          hostedModelId: genModelId,
          ...(genMode === "byok" ? { apiKey: genApiKey, baseUrl: genBaseUrl, model: genModel } : {}),
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        profile?: PortfolioProfile;
        summary?: string;
        credits?: CreditBalance;
        error?: string;
      };
      if (!res.ok || !json.profile) {
        if (res.status === 402 || res.status === 403) setPricingOpen(true);
        throw new Error(json.error || `HTTP ${res.status}`);
      }
      if (json.credits) updateCredits(user?.email, json.credits);
      setGenerated(json.profile);
      setHasGenerated(true);
      const cleanSuffix = normalizeSlug(jdTailorSuffix);
      if (cleanSuffix) {
        const base = normalizeSlug(handle || generated.basics.name.en || "cv").replace(new RegExp(`-${cleanSuffix}$`), "");
        setHandle(normalizeSlug(`${base}-${cleanSuffix}`));
      }
      setJdTailorNote(
        json.summary ||
          (lang === "zh"
            ? "已按目标 JD 完成亮点重排与定制，点击上方「发布」即可生成专属定制链接！"
            : "Portfolio tailored to the target JD. Click Publish to launch your targeted link!"),
      );
    } catch (err) {
      setJdTailorError(localizeApiError(err instanceof Error ? err.message : "JD tailoring failed.", lang));
    } finally {
      setJdTailorLoading(false);
    }
  };

  const generateCustomWebPage = async (isRefine = false) => {
    if (!user && genMode !== "byok") {
      setAuthModalOpen(true);
      return;
    }
    const promptToUse = stylePrompt.trim() || STYLE_PRESETS[0].prompt;
    if (isRefine && !customRefineInput.trim()) return;
    setCustomGenLoading(true);
    setCustomGenError(null);
    try {
      const res = await fetch("/api/generate-custom", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          profile: generated,
          stylePrompt: promptToUse,
          lang,
          ...(isRefine && generated.customHtml
            ? { currentHtml: generated.customHtml, instruction: customRefineInput.trim() }
            : {}),
          providerMode: genMode,
          hostedModelId: genModelId,
          ...(genMode === "byok" ? { apiKey: genApiKey, baseUrl: genBaseUrl, model: genModel } : {}),
        }),
      });
      const text = await res.text();
      let json: { html?: string; credits?: CreditBalance; error?: string } = {};
      try {
        json = JSON.parse(text) as typeof json;
      } catch {
        throw new Error(`HTTP ${res.status}`);
      }
      if (!res.ok || !json.html) {
        if (res.status === 402 || res.status === 403) setPricingOpen(true);
        throw new Error(json.error || `HTTP ${res.status}`);
      }
      if (json.credits) updateCredits(user?.email, json.credits);
      setGenerated((prev) => ({ ...prev, renderMode: "custom", customHtml: json.html }));
      setHasGenerated(true);
      if (isRefine) setCustomRefineInput("");
    } catch (err) {
      setCustomGenError(localizeApiError(err instanceof Error ? err.message : "Failed to generate custom page.", lang));
    } finally {
      setCustomGenLoading(false);
    }
  };

  const previewStyleVars = designTokensToCssVars(generated.designTokens, theme) as React.CSSProperties;

  // ===== Studio v2: Single Chat + On-Demand Plugins + Independent Hosting Drawer =====
  const [selectedPresetId, setSelectedPresetId] = useState("");
  const [activeTab, setActiveTab] = useState<"web" | "pdf">("web");
  const [hostingOpen, setHostingOpen] = useState(false);
  const [activePlugin, setActivePlugin] = useState<StudioPluginId | null>(null);
  const [scrubContacts, setScrubContacts] = useState(true);
  const [chatBusy, setChatBusy] = useState(false);
  const [undoStack, setUndoStack] = useState<PortfolioProfile[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const pdfIframeRef = useRef<HTMLIFrameElement>(null);

  const [pdfPlan, setPdfPlan] = useState(() => profileToDefaultResumePdfPlan(defaultProfile, initialLang));
  const [pdfAutoFit, setPdfAutoFit] = useState(true);
  const [pdfRenderedPages, setPdfRenderedPages] = useState(1);
  const [pdfTargetRole, setPdfTargetRole] = useState("");
  const [pdfTargetJd, setPdfTargetJd] = useState("");
  const [pdfAiBusy, setPdfAiBusy] = useState(false);
  const [pdfAiErr, setPdfAiErr] = useState<string | null>(null);
  const [pdfRenderBusy, setPdfRenderBusy] = useState(false);
  const [pdfRenderErr, setPdfRenderErr] = useState<string | null>(null);

  const [chatMessages, setChatMessages] = useState<StudioChatMessage[]>(() => [
    {
      id: "welcome",
      role: "assistant",
      text:
        initialLang === "zh"
          ? "你好！拖入你的简历（PDF / Word / 截图）或直接告诉我你想怎么改。所有进阶功能（皮肤、A4 PDF、按 JD 定制、求职文案）都在下方按需插件里，点哪个加载哪个。"
          : "Hi! Drop your résumé (PDF / Word / screenshot) or tell me what to build. Pick any plugin below whenever you need skins, A4 PDF, JD tailoring, or outreach drafts.",
      choices: [
        { id: "c-upload", label: initialLang === "zh" ? "📎 上传我的简历" : "📎 Upload Résumé", primary: true, action: "upload" },
        { id: "c-sample", label: initialLang === "zh" ? "⚡ 用示例体验" : "⚡ Try with Sample", action: "sample" },
        { id: "c-pdf", label: initialLang === "zh" ? "📄 直接排 A4 PDF" : "📄 Open A4 PDF", action: "open-plugin", payload: "pdf" },
      ],
    },
  ]);

  const appendMsg = (msg: Omit<StudioChatMessage, "id">) => {
    setChatMessages((prev) => [...prev, { ...msg, id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}` }]);
  };

  useEffect(() => {
    setPdfPlan((prev) =>
      prev.aiNote
        ? prev
        : profileToDefaultResumePdfPlan(generated, lang, {
            template: prev.template,
            accentColor: prev.accentColor,
            targetPages: prev.targetPages,
            showQr: prev.showQr,
          }),
    );
  }, [generated, lang]);

  const prevUploadNoteRef = useRef<string | null>(null);
  useEffect(() => {
    if (uploadNote && uploadNote !== prevUploadNoteRef.current) {
      prevUploadNoteRef.current = uploadNote;
      if (scrubContacts) {
        setResumeText((prev) =>
          prev
            .replace(/(?:\+?86[- ]?)?1[3-9]\d{9}/g, "[已脱敏手机号]")
            .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "[已脱敏邮箱]"),
        );
      }
      appendMsg({
        role: "assistant",
        text:
          lang === "zh"
            ? `✅ ${uploadNote}。你想用哪种视觉风格生成？点一下直接开跑：`
            : `✅ ${uploadNote}. Which visual style would you like to generate with?`,
        choices: [
          { id: "gen-default", label: lang === "zh" ? "✨ 立即按默认生成" : "✨ Generate Now", primary: true, action: "generate" },
          { id: "gen-navy", label: lang === "zh" ? "深海蓝科技风" : "Deep Navy", action: "apply-preset", payload: "cyber-navy" },
          { id: "gen-swiss", label: lang === "zh" ? "瑞士极简风" : "Swiss Minimal", action: "apply-preset", payload: "swiss-editorial" },
          { id: "gen-apple", label: lang === "zh" ? "Apple 发布会风" : "Apple Keynote", action: "apply-preset", payload: "apple-keynote" },
        ],
      });
    }
  }, [uploadNote, lang, scrubContacts]);

  const effectiveSlug =
    (publishedUrl ? new URL(publishedUrl).pathname.split("/").pop() : undefined) ||
    normalizeSlug(handle) ||
    undefined;

  const applyStylePresetById = (presetId: string) => {
    const preset = STYLE_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setSelectedPresetId(preset.id);
    setStylePrompt(preset.prompt);
    setTheme(preset.theme);
    setUndoStack((prev) => [...prev.slice(-8), generated]);
    setGenerated((prev) => ({
      ...prev,
      theme: preset.theme,
      renderMode: "structured",
      designTokens: { ...preset.designTokens },
      layoutPlan: { ...prev.layoutPlan, ...preset.layoutPlan },
    }));
    setHasGenerated(true);
    setActiveTab("web");
  };

  const runPdfAiReflow = async () => {
    if (genMode !== "byok" && !user) {
      setAuthModalOpen(true);
      return;
    }
    if (genMode === "byok" && !genApiKey.trim()) {
      setPdfAiErr(lang === "zh" ? "请先在左下角填写 BYOK API Key。" : "Enter your BYOK API key first.");
      return;
    }
    setPdfAiBusy(true);
    setPdfAiErr(null);
    setActiveTab("pdf");
    try {
      const res = await fetch("/api/pdf-resume/ai-plan", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          profile: generated,
          lang,
          targetPages: pdfPlan.targetPages,
          template: pdfPlan.template,
          accentColor: pdfPlan.accentColor,
          showQr: pdfPlan.showQr,
          targetRole: pdfTargetRole.trim(),
          targetJd: pdfTargetJd.trim(),
          providerMode: genMode,
          hostedModelId: genModelId,
          ...(genMode === "byok" ? { apiKey: genApiKey, baseUrl: genBaseUrl, model: genModel } : {}),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        plan?: typeof pdfPlan;
        credits?: CreditBalance;
        error?: string;
      };
      if (data.credits) updateCredits(user?.email, data.credits);
      if (res.status === 401) {
        setAuthModalOpen(true);
        return;
      }
      if (res.status === 402 || res.status === 403) {
        setPricingOpen(true);
        throw new Error(data.error || "Insufficient credits.");
      }
      if (!res.ok || !data.plan) throw new Error(data.error || `HTTP ${res.status}`);
      setPdfPlan(data.plan);
      appendMsg({
        role: "assistant",
        text: data.plan.aiNote || (lang === "zh" ? "已完成 A4 PDF 智能重排！" : "A4 PDF reflow complete!"),
        choices: [
          { id: "dl-pdf", label: lang === "zh" ? "⬇ 一键下载高清 PDF" : "⬇ Download A4 PDF", primary: true, action: "pdf-download" },
          { id: "pub-now", label: lang === "zh" ? "🚀 去发布个人站" : "🚀 Publish Site", action: "open-hosting" },
        ],
      });
    } catch (err) {
      setPdfAiErr(err instanceof Error ? err.message : "AI PDF reflow failed.");
    } finally {
      setPdfAiBusy(false);
    }
  };

  const downloadPdfDirect = async () => {
    setPdfRenderBusy(true);
    setPdfRenderErr(null);
    try {
      const res = await fetch("/api/pdf-resume/render", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          plan: pdfPlan,
          slug: effectiveSlug || "",
          avatarUrl: generated.basics.avatar || "",
        }),
      });
      if (res.status === 501) {
        pdfIframeRef.current?.contentWindow?.print();
        return;
      }
      if (!res.ok) {
        const errData = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(errData.error || `HTTP ${res.status}`);
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const safeName = (pdfPlan.name || "TalkCV-Resume").replace(/[^a-zA-Z0-9\u4e00-\u9fa5_-]+/g, "-").slice(0, 40);
      a.download = `${safeName || "TalkCV"}-Resume.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    } catch (err) {
      setPdfRenderErr(err instanceof Error ? err.message : "PDF download failed.");
    } finally {
      setPdfRenderBusy(false);
    }
  };

  const cloneSiteVariant = () => {
    if (!user) {
      setAuthModalOpen(true);
      return;
    }
    if (user.sites.length >= user.maxSites) {
      setSiteActionError(
        lang === "zh"
          ? `当前套餐最多支持 ${user.maxSites} 个站点，请先升级套餐或删除旧站点后再克隆新版本。`
          : `Your plan allows up to ${user.maxSites} sites. Upgrade or delete an old site before cloning.`,
      );
      setPricingOpen(true);
      return;
    }
    const orig = normalizeSlug(handle || user.sites[0] || "my-site").replace(/-v\d+$/, "");
    let ver = 2;
    let candidate = `${orig}-v${ver}`;
    while (user.sites.includes(candidate) && ver < 20) {
      ver += 1;
      candidate = `${orig}-v${ver}`;
    }
    setSiteActionError("");
    setExternalMountOrigin(null);
    setHandle(candidate);
    setPublishedUrl(null);
    setProtectedSite(false);
    setSavedPasscodeSlug("");
    setPasscode("");
    setCloneNotice(
      lang === "zh"
        ? `已切换到新分身 /u/${candidate}（不覆盖 /u/${orig}），修改后点击「立即发布」即可上线。`
        : `Cloned as /u/${candidate} (keeps /u/${orig} intact). Publish when ready.`,
    );
    setHostingOpen(true);
  };

  const handleChatChoice = (choice: ChatChoice) => {
    if (choice.action === "upload") {
      fileInputRef.current?.click();
    } else if (choice.action === "sample") {
      const sampleText =
        lang === "zh"
          ? "林知遥 · 高级产品经理（AI SaaS 方向）· 广州\n邮箱：lin.zhiyao@example.com\n\n核心成果：\n- 主导企业级 AI 工作流产品从 0→1 上线，半年签约 120+ 付费团队，次日留存提升 42%。\n- 重构免登录试玩转化漏斗与自助计费体系，试用转付费率提升 1.8 倍。\n\n工作经历：\n2023-2026 云启智能 · 高级产品经理：负责 AI 应用平台与商业化增长。\n2021-2023 星航科技 · 产品经理：负责 B 端协作工作台与数据看板。\n\n教育背景：华南理工大学 · 信息管理与信息系统 本科"
          : "Elena Lin · Senior AI Product Manager · San Francisco\nEmail: elena@example.com\n\nHighlights:\n- Led 0→1 launch of enterprise AI workflow SaaS, signing 120+ paid teams and lifting day-1 retention by 42%.\n- Redesigned zero-login try-before-signup funnel, increasing trial-to-paid conversion by 1.8x.";
      setResumeText(sampleText);
      appendMsg({
        role: "assistant",
        text: lang === "zh" ? "已载入示例简历文本！点下面按钮立即生成你的交互站：" : "Loaded sample résumé! Click below to generate:",
        choices: [
          { id: "sample-gen", label: lang === "zh" ? "✨ 立即生成简历站" : "✨ Generate Site", primary: true, action: "generate" },
          { id: "sample-pdf", label: lang === "zh" ? "📄 直接看 A4 PDF" : "📄 Preview A4 PDF", action: "open-plugin", payload: "pdf" },
        ],
      });
    } else if (choice.action === "open-plugin" && choice.payload) {
      const pid = choice.payload as StudioPluginId;
      setActivePlugin(pid);
      if (pid === "pdf") setActiveTab("pdf");
    } else if (choice.action === "apply-preset" && choice.payload) {
      applyStylePresetById(choice.payload);
      appendMsg({
        role: "assistant",
        text:
          lang === "zh"
            ? `已切换视觉风格！${resumeText.trim().length >= 40 && !hasGenerated ? "需要我现在用上传的简历内容生成整站吗？" : "右侧已实时更新。"}`
            : "Style applied! Live preview updated on the right.",
        choices:
          resumeText.trim().length >= 40 && !hasGenerated
            ? [{ id: "gen-after-preset", label: lang === "zh" ? "✨ 立即生成整站" : "✨ Generate Now", primary: true, action: "generate" }]
            : undefined,
      });
    } else if (choice.action === "generate") {
      if (resumeText.trim().length < 40) {
        appendMsg({
          role: "assistant",
          text: lang === "zh" ? "请先上传简历文件，或者直接把简历文字粘贴到输入框里。" : "Upload a résumé file or paste your résumé text first.",
          choices: [{ id: "up-now", label: lang === "zh" ? "📎 上传简历" : "📎 Upload", primary: true, action: "upload" }],
        });
        return;
      }
      startDraftAction("generate");
    } else if (choice.action === "generate-custom") {
      void generateCustomWebPage(false);
    } else if (choice.action === "open-hosting") {
      setHostingOpen(true);
    } else if (choice.action === "switch-tab" && (choice.payload === "web" || choice.payload === "pdf")) {
      setActiveTab(choice.payload);
    } else if (choice.action === "pdf-pages" && (choice.payload === "1" || choice.payload === "2")) {
      const n = choice.payload === "2" ? 2 : 1;
      setPdfPlan((prev) => ({ ...prev, targetPages: n, density: n === 1 ? "compact" : "balanced", fitScale: 1 }));
      setActiveTab("pdf");
    } else if (choice.action === "pdf-ai") {
      void runPdfAiReflow();
    } else if (choice.action === "pdf-download") {
      void downloadPdfDirect();
    } else if (choice.action === "undo-version" && undoStack.length > 0) {
      const prev = undoStack[undoStack.length - 1];
      setUndoStack((s) => s.slice(0, -1));
      setGenerated(prev);
      appendMsg({ role: "assistant", text: lang === "zh" ? "↩ 已撤销到上一版。" : "↩ Reverted to previous version." });
    }
  };

  const handleChatSend = async (text: string) => {
    appendMsg({ role: "user", text });

    if (!hasGenerated && text.length >= 120) {
      setResumeText(text.slice(0, 14000));
      appendMsg({
        role: "assistant",
        text: lang === "zh" ? "收到你的简历内容，正在解析并生成交互简历站…" : "Got your résumé text — generating your interactive site…",
      });
      startDraftAction("generate");
      return;
    }

    if (/(?:pdf|一页|1页|两页|2页|打印|导出简历)/i.test(text)) {
      setActiveTab("pdf");
      setActivePlugin("pdf");
      appendMsg({
        role: "assistant",
        text:
          lang === "zh"
            ? "已为你打开右侧「📄 A4 PDF 简历」视图与排版插件。你想排成 1 页还是 2 页？也可以直接点「AI 智能重排」精炼 STAR 亮点："
            : "Switched to the A4 PDF view and opened the PDF plugin. Choose 1 or 2 pages, or run AI Reflow:",
        choices: [
          { id: "p1", label: lang === "zh" ? "1 页精华" : "1 Page", action: "pdf-pages", payload: "1" },
          { id: "p2", label: lang === "zh" ? "2 页完整" : "2 Pages", action: "pdf-pages", payload: "2" },
          { id: "pai", label: lang === "zh" ? "✨ AI 智能重排" : "✨ AI Reflow", primary: true, action: "pdf-ai" },
          { id: "pdl", label: lang === "zh" ? "⬇ 直接下载 PDF" : "⬇ Download PDF", action: "pdf-download" },
        ],
      });
      return;
    }

    if (/(?:求职信|打招呼|自荐信|cover letter|boss)/i.test(text)) {
      setActivePlugin("outreach");
      appendMsg({
        role: "assistant",
        text: lang === "zh" ? "已为你加载「✉️ 求职文案」插件，粘贴目标 JD 即可一键生成 Boss / 邮件 / 内推文案。" : "Loaded the Outreach plugin below — paste a JD to draft your note.",
      });
      return;
    }

    if (genMode !== "byok" && !user) {
      setAuthModalOpen(true);
      appendMsg({
        role: "assistant",
        text: lang === "zh" ? "请先邮箱登录（送 30 体验点数）或在左下角切到自带 API Key，我就能帮你实时修改啦。" : "Sign in (30 free credits) or switch to BYOK below so I can refine your site.",
      });
      return;
    }
    const canAiEdit = Boolean(user?.isPro) || (genMode === "byok" && Boolean(genApiKey.trim()));
    if (!canAiEdit) {
      setPricingOpen(true);
      appendMsg({
        role: "assistant",
        text: lang === "zh" ? "自然语言 AI 实时精修需要 Pro 体验/会员，或使用自带 API Key（0 点）。" : "AI Live Refine requires Pro / Pro trial or BYOK.",
      });
      return;
    }

    setChatBusy(true);
    try {
      const res = await fetch("/api/edit", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          profile: generated,
          instruction: text,
          theme,
          lang,
          hostedModelId: genModelId,
          providerMode: genMode,
          ...(genMode === "byok" && genApiKey ? { apiKey: genApiKey, baseUrl: genBaseUrl, model: genModel } : {}),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        summary?: string;
        profile?: PortfolioProfile;
        credits?: CreditBalance;
        error?: string;
      };
      if (data.credits) updateCredits(user?.email, data.credits);
      if (!res.ok || !data.profile) {
        if (res.status === 402 || res.status === 403) setPricingOpen(true);
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      setUndoStack((prev) => [...prev.slice(-8), generated]);
      setGenerated(data.profile);
      setHasGenerated(true);
      setActiveTab("web");
      appendMsg({
        role: "assistant",
        text: data.summary || (lang === "zh" ? "已按你的要求更新右侧预览。" : "Updated live preview."),
        choices: [
          { id: "undo-1", label: lang === "zh" ? "↩ 撤销这次修改" : "↩ Undo", action: "undo-version" },
          { id: "pub-1", label: lang === "zh" ? "🚀 发布上线" : "🚀 Publish", action: "open-hosting" },
        ],
      });
    } catch (err) {
      appendMsg({
        role: "assistant",
        text: `⚠️ ${localizeApiError(err instanceof Error ? err.message : "AI refine failed.", lang)}`,
      });
    } finally {
      setChatBusy(false);
    }
  };

  return (
    <main className="af-create-page af-v2-page">
      <PromoTopBanner lang={lang} />
      <header className="af-header af-v2-header">
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <Link className="af-brand" href="/">
            <span className="af-brand-mark">TC</span>
            <strong>TalkCV Studio</strong>
          </Link>
          {user && user.sites.length > 0 && (
            <select
              className="af-v2-site-select"
              value={selectedSite || ""}
              onChange={(e) => {
                if (e.target.value) void loadExistingSite(e.target.value);
              }}
              aria-label={lang === "zh" ? "切换已发布站点" : "Switch published site"}
            >
              {user.sites.map((s) => (
                <option key={s} value={s}>/u/{s}</option>
              ))}
            </select>
          )}
        </div>

        <div className="af-header-controls">
          <OnboardingTour
            key={user?.email ?? "guest"}
            email={user?.email}
            lang={lang}
            blocked={authModalOpen || pricingOpen || redeemModalOpen || hostingOpen || loading || publishing || Boolean(checkoutBusyTier)}
          />
          <button
            type="button"
            className="af-btn af-btn-primary af-v2-host-btn"
            data-tour="publish"
            onClick={() => setHostingOpen(true)}
          >
            <Globe size={14} />
            <span>
              {publishedUrl
                ? lang === "zh" ? "发布与托管 · 已上线" : "Hosting · Live"
                : lang === "zh" ? "发布与托管" : "Publish & Host"}
            </span>
          </button>

          {user ? (
            <>
              <div className="af-user-pill">
                <User size={13} />
                <span>{user.email}</span>
                {user.isPro && (
                  <em style={{ background: "var(--accent)", color: "var(--accent-ink)", padding: "1px 6px", borderRadius: 999 }}>
                    {user.isMax ? "MAX" : user.isTrial ? "PRO 体验" : "PRO"}
                  </em>
                )}
                <em>{balanceLabel}</em>
                <button type="button" onClick={logout} title={lang === "zh" ? "退出登录" : "Sign out"}>
                  <LogOut size={12} />
                </button>
              </div>
              {!user.isMax && (
                <button type="button" className="af-icon-pill af-login-pill" onClick={() => setPricingOpen(true)}>
                  <Sparkles size={13} />
                  <span>{lang === "zh" ? (user.isPro ? "升级 Max" : "升级会员") : "Upgrade"}</span>
                </button>
              )}
              <button
                type="button"
                className="af-icon-pill"
                onClick={() => {
                  setRedeemErr(null);
                  setRedeemSuccess(null);
                  setRedeemModalOpen(true);
                }}
              >
                <KeyRound size={13} />
                <span>{lang === "zh" ? "兑换码" : "Redeem"}</span>
              </button>
            </>
          ) : (
            <button type="button" className="af-icon-pill af-login-pill" onClick={() => setAuthModalOpen(true)}>
              <LogIn size={13} />
              <span>{lang === "zh" ? "邮箱登录（赠 30 点）" : "Sign in"}</span>
            </button>
          )}
          <button
            type="button"
            className="af-icon-pill"
            onClick={() => setLang(lang === "en" ? "zh" : "en")}
          >
            {lang === "en" ? "中" : "EN"}
          </button>
        </div>
      </header>

      {billingBanner && (
        <div className="af-shell af-mysites-bar" role="status" style={{ marginTop: 8 }}>
          <Sparkles size={14} />
          <span>{billingBanner}</span>
          <button type="button" className="af-inline-link" onClick={() => setBillingBanner(null)}>
            <X size={13} />
          </button>
        </div>
      )}

      {error && (
        <div className="af-shell" style={{ marginTop: 8 }}>
          <div className="af-ai-error">{error}</div>
        </div>
      )}

      <div className="af-v2-workspace">
        <StudioChat
          lang={lang}
          messages={chatMessages}
          activePlugin={activePlugin}
          onSelectPlugin={(pid) => {
            setActivePlugin(pid);
            if (pid === "pdf") setActiveTab("pdf");
          }}
          onChoice={handleChatChoice}
          onSendMessage={handleChatSend}
          onUploadFile={(file) => void processResumeFile(file)}
          uploadingFile={uploadingFile}
          uploadedFileName={uploadNote || ""}
          scrubContacts={scrubContacts}
          onToggleScrub={setScrubContacts}
          busy={loading || chatBusy}
          hasGenerated={hasGenerated}
          currentPlan={currentPlan}
          genMode={genMode}
          onChangeGenMode={setGenMode}
          genModelId={genModelId}
          onChangeGenModelId={setGenModelId}
          genApiKey={genApiKey}
          onChangeGenApiKey={setGenApiKey}
          genBaseUrl={genBaseUrl}
          onChangeGenBaseUrl={setGenBaseUrl}
          genModel={genModel}
          onChangeGenModel={setGenModel}
          theme={theme}
          onChangeTheme={setTheme}
          selectedPresetId={selectedPresetId}
          onApplyPreset={applyStylePresetById}
          profile={generated}
          onUpdateLayout={(patch) => {
            setGenerated((prev) => ({ ...prev, layoutPlan: { ...prev.layoutPlan, ...patch } }));
            setHasGenerated(true);
            setActiveTab("web");
          }}
          customGenLoading={customGenLoading}
          onGenerateCustomWeb={(promptHint) => {
            if (promptHint?.trim()) setStylePrompt(promptHint.trim());
            void generateCustomWebPage(false);
          }}
          onSwitchBackStructured={() => setGenerated((prev) => ({ ...prev, renderMode: "structured" }))}
          jdText={jdTailorText}
          onChangeJdText={setJdTailorText}
          jdSuffix={jdTailorSuffix}
          onChangeJdSuffix={setJdTailorSuffix}
          jdLoading={jdTailorLoading}
          jdError={jdTailorError}
          jdNote={jdTailorNote}
          onRunJdTailor={() => void tailorSiteForJd()}
          pdfState={{
            plan: pdfPlan,
            autoFit: pdfAutoFit,
            renderedPages: pdfRenderedPages,
            targetRole: pdfTargetRole,
            targetJd: pdfTargetJd,
            aiBusy: pdfAiBusy,
            aiErr: pdfAiErr,
            pdfBusy: pdfRenderBusy,
            pdfErr: pdfRenderErr,
          }}
          onUpdatePdfPlan={setPdfPlan}
          onTogglePdfAutoFit={(v) => {
            setPdfAutoFit(v);
            setPdfPlan((prev) => ({ ...prev, fitScale: 1 }));
          }}
          onChangePdfRole={setPdfTargetRole}
          onChangePdfJd={setPdfTargetJd}
          onRunPdfAiReflow={() => void runPdfAiReflow()}
          onResetPdfPlan={() =>
            setPdfPlan(
              profileToDefaultResumePdfPlan(generated, lang, {
                template: pdfPlan.template,
                accentColor: pdfPlan.accentColor,
                targetPages: pdfPlan.targetPages,
                showQr: pdfPlan.showQr,
              }),
            )
          }
          onDownloadPdf={() => void downloadPdfDirect()}
          onPrintPdf={() => pdfIframeRef.current?.contentWindow?.print()}
          effectiveSlug={effectiveSlug}
          isSignedIn={Boolean(user)}
          onRequireAuth={() => setAuthModalOpen(true)}
          onCredits={(c) => updateCredits(user?.email, c)}
          onCopyJson={copyJson}
          copiedJson={copied}
          onDownloadJson={downloadJson}
          onCloneVariant={user && user.sites.length > 0 ? cloneSiteVariant : undefined}
          canUndo={undoStack.length > 0}
          onUndo={() => handleChatChoice({ id: "u", label: "", action: "undo-version" })}
          fileInputRef={fileInputRef}
        />

        <section className="af-preview-panel af-v2-canvas-panel" data-tour="preview">
          <div className="af-v2-canvas-bar">
            <div className="af-v2-tabs" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "web"}
                className={`af-v2-tab ${activeTab === "web" ? "active" : ""}`}
                onClick={() => setActiveTab("web")}
              >
                🌐 {lang === "zh" ? "交互网站" : "Interactive Site"}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "pdf"}
                className={`af-v2-tab ${activeTab === "pdf" ? "active" : ""}`}
                onClick={() => {
                  setActiveTab("pdf");
                  if (!activePlugin) setActivePlugin("pdf");
                }}
              >
                📄 {lang === "zh" ? "A4 PDF 简历" : "A4 PDF Résumé"}
              </button>
            </div>
            <div className="af-v2-canvas-actions">
              {activeTab === "pdf" ? (
                <button
                  type="button"
                  className="af-icon-pill af-login-pill"
                  disabled={pdfRenderBusy}
                  onClick={() => void downloadPdfDirect()}
                >
                  <Download size={12} />
                  <span>{pdfRenderBusy ? (lang === "zh" ? "生成中…" : "Rendering…") : lang === "zh" ? "下载 PDF" : "Download PDF"}</span>
                </button>
              ) : (
                <button type="button" className="af-icon-pill" onClick={openFullscreenPreview}>
                  <ExternalLink size={12} />
                  <span>{lang === "zh" ? "全屏预览" : "Fullscreen"}</span>
                </button>
              )}
            </div>
          </div>

          {activeTab === "pdf" ? (
            <PdfPreviewCanvas
              plan={pdfPlan}
              slug={effectiveSlug}
              avatarUrl={generated.basics.avatar || ""}
              lang={lang}
              autoFit={pdfAutoFit}
              onAutoFitScale={(scale) => setPdfPlan((prev) => ({ ...prev, fitScale: scale }))}
              onPagesChange={setPdfRenderedPages}
              iframeRef={pdfIframeRef}
            />
          ) : externalMountOrigin ? (
            <div style={{ padding: 14 }}>
              <iframe
                src={`/u/${encodeURIComponent(handle)}`}
                title={`/u/${handle}`}
                style={{
                  width: "100%",
                  height: 760,
                  border: "1px solid var(--line)",
                  borderRadius: 14,
                  background: "#ffffff",
                }}
              />
            </div>
          ) : generated.renderMode === "custom" && generated.customHtml ? (
            <div style={{ padding: 14 }}>
              <iframe
                srcDoc={generated.customHtml}
                title="Custom AI Webpage Preview"
                sandbox="allow-scripts"
                style={{
                  width: "100%",
                  height: 760,
                  border: "1px solid var(--line)",
                  borderRadius: 14,
                  background: "#ffffff",
                }}
              />
            </div>
          ) : (
          <div className="af-v2-web-scroll">
          <div
            className="af-preview-canvas"
            data-theme={theme}
            style={previewStyleVars}
            data-font={generated.layoutPlan?.fontPair ?? "sans-modern"}
            data-bg-pattern={generated.designTokens?.bgPattern ?? "none"}
            data-card-style={generated.designTokens?.cardStyle ?? "elevated"}
            data-button-style={generated.designTokens?.buttonStyle ?? "pill"}
          >
            <div className="af-avatar-bar">
              <button
                type="button"
                className="af-avatar-trigger"
                onClick={() => {
                  setAvatarErr(null);
                  setAvatarMenuOpen((v) => !v);
                }}
                title={lang === "zh" ? "点击更换个人头像 / 标签页图标" : "Click to customize avatar & favicon"}
              >
                {generated.basics.avatar ? (
                  <img
                    className="af-brand-avatar af-brand-avatar-lg"
                    src={generated.basics.avatar}
                    alt={localize(generated.basics.name, lang)}
                  />
                ) : (
                  <span className="af-brand-mark af-brand-mark-lg">{generated.basics.initials}</span>
                )}
                <span className="af-avatar-hint">
                  {lang === "zh" ? "更换头像" : "Edit Avatar"}
                </span>
              </button>
              {avatarMenuOpen && (
                <div className="af-avatar-picker">
                  <div className="af-avatar-picker-row">
                    <label className="af-icon-pill" style={{ cursor: "pointer" }}>
                      <FileUp size={12} />
                      <span>{lang === "zh" ? "上传照片" : "Upload Photo"}</span>
                      <input type="file" accept="image/*" onChange={onAvatarFileUpload} hidden />
                    </label>
                    {generated.basics.avatar && (
                      <button
                        type="button"
                        className="af-icon-pill"
                        onClick={() => {
                          setGenerated((prev) => ({ ...prev, basics: { ...prev.basics, avatar: undefined } }));
                          setAvatarMenuOpen(false);
                        }}
                      >
                        <Trash2 size={12} />
                        <span>{lang === "zh" ? "恢复默认" : "Reset"}</span>
                      </button>
                    )}
                  </div>
                  <div className="af-avatar-presets">
                    {AVATAR_STYLES.map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        className="af-avatar-swatch"
                        style={{ background: `linear-gradient(135deg, ${st.c1}, ${st.c2})` }}
                        title={st.label}
                        onClick={() => {
                          const svgUrl = buildPresetAvatarSvg(generated.basics.initials, st.c1, st.c2);
                          setGenerated((prev) => ({ ...prev, basics: { ...prev.basics, avatar: svgUrl } }));
                          setHasGenerated(true);
                          setAvatarMenuOpen(false);
                        }}
                      >
                        {generated.basics.initials}
                      </button>
                    ))}
                  </div>
                  {avatarErr && <div className="af-ai-error">{avatarErr}</div>}
                </div>
              )}
            </div>
            <p
              className="af-role af-editable"
              contentEditable
              suppressContentEditableWarning
              onBlur={(e) => {
                const val = e.currentTarget.textContent?.trim() ?? "";
                if (!val) return;
                setGenerated((prev) => ({
                  ...prev,
                  basics: { ...prev.basics, role: { ...prev.basics.role, [lang]: val } },
                }));
                setHasGenerated(true);
              }}
            >
              {localize(generated.basics.role, lang)}
            </p>
            <h2
              className="af-editable"
              contentEditable
              suppressContentEditableWarning
              onBlur={(e) => {
                const val = e.currentTarget.textContent?.trim() ?? "";
                if (!val) return;
                setGenerated((prev) => ({
                  ...prev,
                  basics: { ...prev.basics, name: { ...prev.basics.name, [lang]: val } },
                }));
                setHasGenerated(true);
              }}
            >
              {localize(generated.basics.name, lang)}
            </h2>
            <p
              className="af-preview-headline af-editable"
              contentEditable
              suppressContentEditableWarning
              onBlur={(e) => {
                const val = e.currentTarget.textContent?.trim() ?? "";
                if (!val) return;
                setGenerated((prev) => ({
                  ...prev,
                  basics: { ...prev.basics, headline: { ...prev.basics.headline, [lang]: val } },
                }));
                setHasGenerated(true);
              }}
            >
              {localize(generated.basics.headline, lang)}
            </p>
            <p
              className="af-card-summary af-editable"
              contentEditable
              suppressContentEditableWarning
              onBlur={(e) => {
                const val = e.currentTarget.textContent?.trim() ?? "";
                if (!val) return;
                setGenerated((prev) => ({
                  ...prev,
                  basics: { ...prev.basics, intro: { ...prev.basics.intro, [lang]: val } },
                }));
                setHasGenerated(true);
              }}
            >
              {localize(generated.basics.intro, lang)}
            </p>

            <ContactLinks basics={generated.basics} lang={lang} />
            <details className="af-contact-editor">
              <summary>{lang === "zh" ? "编辑联系方式" : "Edit contact details"}</summary>
              <div className="af-input-grid">
                {(["email", "github", "wechat", "linkedin", "portfolio"] as const).map((field) => (
                  <label key={field} className="af-field-label">
                    <span>{{ email: lang === "zh" ? "邮箱" : "Email", github: "GitHub", wechat: lang === "zh" ? "微信号" : "WeChat ID",
                      linkedin: "LinkedIn", portfolio: lang === "zh" ? "博客或作品集网址" : "Blog or portfolio URL" }[field]}</span>
                    <input type={field === "wechat" ? "text" : field === "email" ? "email" : "url"} value={generated.basics[field] ?? ""}
                      onChange={(event) => {
                        const value = event.target.value;
                        setGenerated((previous) => ({ ...previous, basics: { ...previous.basics, [field]: value } }));
                        setHasGenerated(true);
                      }} />
                  </label>
                ))}
              </div>
            </details>

            {editingSkills ? (
              <div className="af-skills-editor">
                <input
                  type="text"
                  value={skillsDraft}
                  onChange={(e) => setSkillsDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      const next = skillsDraft
                        .split(/[,，]/)
                        .map((s) => s.trim())
                        .filter(Boolean)
                        .slice(0, 18);
                      setGenerated((prev) => ({ ...prev, skills: next }));
                      setHasGenerated(true);
                      setEditingSkills(false);
                    }
                  }}
                  placeholder={lang === "zh" ? "用逗号分隔技能，回车保存" : "Comma-separated skills, press Enter"}
                  autoFocus
                />
                <button
                  type="button"
                  className="af-icon-pill"
                  onClick={() => {
                    const next = skillsDraft
                      .split(/[,，]/)
                      .map((s) => s.trim())
                      .filter(Boolean)
                      .slice(0, 18);
                    setGenerated((prev) => ({ ...prev, skills: next }));
                    setHasGenerated(true);
                    setEditingSkills(false);
                  }}
                >
                  <Check size={12} /> {lang === "zh" ? "保存" : "Save"}
                </button>
              </div>
            ) : (
              <div
                className="af-skill-strip af-editable"
                title={lang === "zh" ? "点击编辑技能标签" : "Click to edit skills"}
                onClick={() => {
                  setSkillsDraft(generated.skills.join(", "));
                  setEditingSkills(true);
                }}
              >
                {generated.skills.slice(0, 12).map((s) => (
                  <span key={s}>{s}</span>
                ))}
              </div>
            )}

            <div className="af-preview-projects">
              {generated.projects.map((proj, pIdx) => (
                <article key={`${proj.slug}-${pIdx}`} className="af-card">
                  <div className="af-card-head-actions">
                    <div className="af-project-cover-upload" style={{ margin: 0 }}>
                      {proj.coverImage && (
                        <img src={proj.coverImage} alt="" className="af-project-cover-thumb" />
                      )}
                      <label className="af-icon-pill" style={{ cursor: "pointer" }}>
                        <ImagePlus size={12} />
                        <span>{proj.coverImage ? (lang === "zh" ? "更换项目截图" : "Replace cover") : (lang === "zh" ? "上传项目截图" : "Add screenshot")}</span>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          hidden
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            e.target.value = "";
                            if (!file) return;
                            try {
                              const dataUrl = await resizeImageToProjectCoverDataUrl(file);
                              setGenerated((prev) => ({
                                ...prev,
                                projects: prev.projects.map((item, idx) =>
                                  idx === pIdx ? { ...item, coverImage: dataUrl } : item,
                                ),
                              }));
                              setHasGenerated(true);
                            } catch {
                              // ignore invalid image
                            }
                          }}
                        />
                      </label>
                      {proj.coverImage && (
                        <button
                          type="button"
                          className="af-icon-pill"
                          onClick={() => {
                            setGenerated((prev) => ({
                              ...prev,
                              projects: prev.projects.map((item, idx) =>
                                idx === pIdx ? { ...item, coverImage: undefined } : item,
                              ),
                            }));
                            setHasGenerated(true);
                          }}
                        >
                          <X size={11} />
                          <span>{lang === "zh" ? "移除" : "Remove"}</span>
                        </button>
                      )}
                    </div>
                    <button
                      type="button"
                      className="af-item-delete-btn"
                      title={lang === "zh" ? "删除此项目" : "Delete project"}
                      aria-label={lang === "zh" ? "删除此项目" : "Delete project"}
                      onClick={() => {
                        setGenerated((prev) => ({
                          ...prev,
                          projects: prev.projects.filter((_, idx) => idx !== pIdx),
                        }));
                        setHasGenerated(true);
                      }}
                    >
                      <X size={12} />
                    </button>
                  </div>
                  <span
                    className="af-card-cat af-editable"
                    contentEditable
                    suppressContentEditableWarning
                    onBlur={(e) => {
                      const val = e.currentTarget.textContent?.trim() ?? "";
                      if (!val) return;
                      setGenerated((prev) => ({
                        ...prev,
                        projects: prev.projects.map((item, idx) =>
                          idx === pIdx ? { ...item, category: { ...item.category, [lang]: val } } : item,
                        ),
                      }));
                      setHasGenerated(true);
                    }}
                  >
                    {localize(proj.category, lang)}
                  </span>
                  <h3
                    className="af-editable"
                    contentEditable
                    suppressContentEditableWarning
                    onBlur={(e) => {
                      const val = e.currentTarget.textContent?.trim() ?? "";
                      if (!val) return;
                      setGenerated((prev) => ({
                        ...prev,
                        projects: prev.projects.map((item, idx) =>
                          idx === pIdx ? { ...item, title: { ...item.title, [lang]: val } } : item,
                        ),
                      }));
                      setHasGenerated(true);
                    }}
                  >
                    {localize(proj.title, lang)}
                  </h3>
                  <p
                    className="af-card-summary af-editable"
                    contentEditable
                    suppressContentEditableWarning
                    onBlur={(e) => {
                      const val = e.currentTarget.textContent?.trim() ?? "";
                      if (!val) return;
                      setGenerated((prev) => ({
                        ...prev,
                        projects: prev.projects.map((item, idx) =>
                          idx === pIdx ? { ...item, summary: { ...item.summary, [lang]: val } } : item,
                        ),
                      }));
                      setHasGenerated(true);
                    }}
                  >
                    {localize(proj.summary, lang)}
                  </p>
                  <div className="af-facts">
                    {proj.facts.slice(0, 3).map((f, fIdx) => (
                      <div key={fIdx}>
                        <strong
                          className="af-editable"
                          contentEditable
                          suppressContentEditableWarning
                          onBlur={(e) => {
                            const val = e.currentTarget.textContent?.trim() ?? "";
                            if (!val) return;
                            setGenerated((prev) => ({
                              ...prev,
                              projects: prev.projects.map((item, idx) =>
                                idx === pIdx
                                  ? {
                                      ...item,
                                      facts: item.facts.map((fact, fi) =>
                                        fi === fIdx ? { ...fact, value: val } : fact,
                                      ),
                                    }
                                  : item,
                              ),
                            }));
                            setHasGenerated(true);
                          }}
                        >
                          {f.value}
                        </strong>
                        <span
                          className="af-editable"
                          contentEditable
                          suppressContentEditableWarning
                          onBlur={(e) => {
                            const val = e.currentTarget.textContent?.trim() ?? "";
                            if (!val) return;
                            setGenerated((prev) => ({
                              ...prev,
                              projects: prev.projects.map((item, idx) =>
                                idx === pIdx
                                  ? {
                                      ...item,
                                      facts: item.facts.map((fact, fi) =>
                                        fi === fIdx ? { ...fact, label: { ...fact.label, [lang]: val } } : fact,
                                      ),
                                    }
                                  : item,
                              ),
                            }));
                            setHasGenerated(true);
                          }}
                        >
                          {localize(f.label, lang)}
                        </span>
                      </div>
                    ))}
                  </div>
                </article>
              ))}
              <button
                type="button"
                className="af-add-item-btn"
                onClick={() => {
                  const idx = generated.projects.length + 1;
                  setGenerated((prev) => ({
                    ...prev,
                    projects: [
                      ...prev.projects,
                      {
                        slug: `project-${idx}-${Date.now().toString(36).slice(-4)}`,
                        accent: "blue",
                        group: "product",
                        category: { en: "Project", zh: "项目" },
                        title: { en: `New Project ${idx}`, zh: `新项目 ${idx}` },
                        role: { en: "Owner", zh: "项目负责人" },
                        summary: { en: "Click to describe your impact and technical highlights.", zh: "点击此处编辑项目简介与核心成果。" },
                        outcome: { en: "Delivered measurable results.", zh: "实现可量化业务成果。" },
                        tags: ["Highlight"],
                        facts: [{ value: "100%", label: { en: "Impact", zh: "核心指标" } }],
                        sections: [],
                        workflow: [],
                      },
                    ],
                  }));
                  setHasGenerated(true);
                }}
              >
                <Plus size={14} />
                <span>{lang === "zh" ? "添加一个新项目" : "Add a new project"}</span>
              </button>
            </div>

            <div className="af-studio-exp-section">
              <div style={{ fontSize: 12, fontWeight: 700, color: "var(--muted)", letterSpacing: "0.04em" }}>
                {lang === "zh" ? "教育背景与经历（点击文字可直接改）" : "EDUCATION & EXPERIENCE (CLICK TO EDIT)"}
              </div>
              <div className="af-exp-editor-card">
                <span style={{ fontSize: 11.5, color: "var(--muted)", fontWeight: 600 }}>
                  🎓 {lang === "zh" ? "教育背景" : "Education"}
                </span>
                <p
                  className="af-editable"
                  style={{ margin: 0, fontSize: 13 }}
                  contentEditable
                  suppressContentEditableWarning
                  onBlur={(e) => {
                    const val = e.currentTarget.textContent?.trim() ?? "";
                    setGenerated((prev) => ({
                      ...prev,
                      basics: { ...prev.basics, education: { ...prev.basics.education, [lang]: val } },
                    }));
                    setHasGenerated(true);
                  }}
                >
                  {localize(generated.basics.education, lang) || (lang === "zh" ? "点击填写院校、专业与 GPA" : "Click to add school, degree & GPA")}
                </p>
              </div>
              {generated.experiences.map((exp, eIdx) => (
                <div key={`${exp.period}-${eIdx}`} className="af-exp-editor-card">
                  <div className="af-card-head-actions" style={{ marginBottom: 2 }}>
                    <span
                      className="af-editable"
                      style={{ fontSize: 12, color: "var(--accent)", fontWeight: 600 }}
                      contentEditable
                      suppressContentEditableWarning
                      onBlur={(e) => {
                        const val = e.currentTarget.textContent?.trim() ?? "";
                        setGenerated((prev) => ({
                          ...prev,
                          experiences: prev.experiences.map((it, i) => (i === eIdx ? { ...it, period: val } : it)),
                        }));
                        setHasGenerated(true);
                      }}
                    >
                      {exp.period}
                    </span>
                    <button
                      type="button"
                      className="af-item-delete-btn"
                      title={lang === "zh" ? "删除此段经历" : "Delete experience"}
                      aria-label={lang === "zh" ? "删除此段经历" : "Delete experience"}
                      onClick={() => {
                        setGenerated((prev) => ({
                          ...prev,
                          experiences: prev.experiences.filter((_, i) => i !== eIdx),
                        }));
                        setHasGenerated(true);
                      }}
                    >
                      <X size={12} />
                    </button>
                  </div>
                  <strong
                    className="af-editable"
                    style={{ fontSize: 14 }}
                    contentEditable
                    suppressContentEditableWarning
                    onBlur={(e) => {
                      const val = e.currentTarget.textContent?.trim() ?? "";
                      setGenerated((prev) => ({
                        ...prev,
                        experiences: prev.experiences.map((it, i) =>
                          i === eIdx ? { ...it, company: { ...it.company, [lang]: val } } : it,
                        ),
                      }));
                      setHasGenerated(true);
                    }}
                  >
                    {localize(exp.company, lang)}
                  </strong>
                  <span
                    className="af-editable"
                    style={{ fontSize: 12.5, color: "var(--muted)" }}
                    contentEditable
                    suppressContentEditableWarning
                    onBlur={(e) => {
                      const val = e.currentTarget.textContent?.trim() ?? "";
                      setGenerated((prev) => ({
                        ...prev,
                        experiences: prev.experiences.map((it, i) =>
                          i === eIdx ? { ...it, role: { ...it.role, [lang]: val } } : it,
                        ),
                      }));
                      setHasGenerated(true);
                    }}
                  >
                    {localize(exp.role, lang)}
                  </span>
                  <p
                    className="af-editable"
                    style={{ margin: "4px 0 0", fontSize: 13 }}
                    contentEditable
                    suppressContentEditableWarning
                    onBlur={(e) => {
                      const val = e.currentTarget.textContent?.trim() ?? "";
                      setGenerated((prev) => ({
                        ...prev,
                        experiences: prev.experiences.map((it, i) =>
                          i === eIdx ? { ...it, summary: { ...it.summary, [lang]: val } } : it,
                        ),
                      }));
                      setHasGenerated(true);
                    }}
                  >
                    {localize(exp.summary, lang)}
                  </p>
                </div>
              ))}
              <button
                type="button"
                className="af-add-item-btn"
                onClick={() => {
                  setGenerated((prev) => ({
                    ...prev,
                    experiences: [
                      ...prev.experiences,
                      {
                        period: "2025 - Present",
                        company: { en: "Company / Organization", zh: "公司 / 组织名称" },
                        role: { en: "Role Title", zh: "担任职位" },
                        summary: { en: "Click to describe key responsibilities and achievements.", zh: "点击此处编辑职责与核心成果。" },
                      },
                    ],
                  }));
                  setHasGenerated(true);
                }}
              >
                <Plus size={14} />
                <span>{lang === "zh" ? "添加一段经历" : "Add an experience"}</span>
              </button>
            </div>
          </div>
          </div>
          )}
        </section>
      </div>

      <HostingDrawer
        open={hostingOpen}
        onClose={() => setHostingOpen(false)}
        lang={lang}
        user={user}
        currentPlan={currentPlan}
        onOpenPricing={() => {
          setHostingOpen(false);
          setPricingOpen(true);
        }}
        handle={handle}
        onChangeHandle={(next) => {
          setHandle(next);
          if (noindex === false) setNoindex(undefined);
          if (protectedSite === false) setProtectedSite(undefined);
        }}
        publishedUrl={publishedUrl}
        publishedProfile={publishedProfile}
        publishedExpiresAt={publishedExpires}
        publishError={publishError}
        publishing={publishing}
        onPublish={() => startDraftAction("publish")}
        selectedSite={selectedSite ?? null}
        externalMountOrigin={externalMountOrigin}
        loadingSiteSlug={loadingSiteSlug}
        onLoadExistingSite={(slug) => void loadExistingSite(slug)}
        onDeleteSite={(slug) => void deleteSite(slug)}
        onCloneVariant={cloneSiteVariant}
        cloneNotice={cloneNotice ?? ""}
        siteActionError={siteActionError}
        chatMode={chatMode}
        onChangeChatMode={setChatMode}
        chatHostedModelId={chatHostedModelId}
        onChangeChatHostedModelId={setChatHostedModelId}
        savedByokMask={savedByokMask}
        clearByokKey={clearByokKey}
        onClearByokKey={() => {
          setClearByokKey(true);
          setSavedByokMask("");
        }}
        chatByokApiKey={chatByokApiKey}
        onChangeChatByokApiKey={(v) => {
          setChatByokApiKey(v);
          setClearByokKey(false);
        }}
        chatByokModel={chatByokModel}
        onChangeChatByokModel={setChatByokModel}
        chatByokBaseUrl={chatByokBaseUrl}
        onChangeChatByokBaseUrl={setChatByokBaseUrl}
        noindex={noindex}
        onChangeNoindex={setNoindex}
        protectedSite={protectedSite}
        passcode={passcode}
        onChangePasscode={setPasscode}
        removePasscode={false}
        onChangeRemovePasscode={(remove) => {
          if (remove) {
            setProtectedSite(false);
            setPasscode("");
            setSavedPasscodeSlug("");
          }
        }}
        hideBranding={Boolean(generated.hideBranding)}
        onChangeHideBranding={(v) => {
          if (!user?.isPro) {
            setHostingOpen(false);
            setPricingOpen(true);
            return;
          }
          setGenerated((prev) => ({ ...prev, hideBranding: v }));
        }}
        aiBrief={aiBrief ?? {}}
        onChangeAiBrief={(updater) =>
          setBriefDraft((prev) => ({
            owner: user?.email,
            slug: normalizeSlug(handle),
            values: updater(prev?.values ?? aiBrief ?? {}),
          }))
        }
      />

      <footer className="af-shell af-footer"><SiteLinks lang={lang} /></footer>

      <PricingModal
        open={pricingOpen}
        onClose={() => {
          setPricingOpen(false);
          setCheckoutBusyTier(null);
          setPricingError(null);
        }}
        lang={lang}
        currentPlan={currentPlan}
        isTrial={Boolean(user?.isTrial)}
        busyTier={checkoutBusyTier}
        error={pricingError}
        onSelectPlan={startPlanCheckout}
        onOpenRedeem={() => {
          setRedeemErr(null);
          setRedeemSuccess(null);
          setRedeemModalOpen(true);
        }}
      />

      {redeemModalOpen && (
        <div
          className="af-cmd-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={() => {
            setRedeemModalOpen(false);
            setRedeemSuccess(null);
          }}
        >
          <div className="af-auth-modal" onClick={(e) => e.stopPropagation()}>
            <div className="af-auth-head">
              <strong>
                {redeemSuccess ? <Sparkles size={15} /> : <KeyRound size={15} />}{" "}
                {redeemSuccess
                  ? lang === "zh"
                    ? `兑换成功 · TalkCV ${redeemSuccess.plan.toUpperCase()}`
                    : `Redeemed · TalkCV ${redeemSuccess.plan.toUpperCase()}`
                  : lang === "zh"
                    ? "兑换会员邀请码"
                    : "Redeem Invite Code"}
              </strong>
              <button
                type="button"
                onClick={() => {
                  setRedeemModalOpen(false);
                  setRedeemSuccess(null);
                }}
                aria-label="Close"
              >
                <X size={15} />
              </button>
            </div>
            {redeemSuccess ? (
              <div className="af-auth-form">
                <p style={{ fontSize: 15, fontWeight: 700, color: "var(--ink)", margin: 0 }}>
                  🎉{" "}
                  {lang === "zh"
                    ? `欢迎加入 TalkCV ${redeemSuccess.plan.toUpperCase()}！`
                    : `Welcome to TalkCV ${redeemSuccess.plan.toUpperCase()}!`}
                </p>
                <div className="af-quota-note" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  <span>
                    ✓ {lang === "zh" ? `已增加 ${redeemSuccess.days} 天会员，有效期至 ${redeemSuccess.expiresAt}` : `+${redeemSuccess.days} days active until ${redeemSuccess.expiresAt}`}
                  </span>
                  <span>
                    ✓ {lang === "zh" ? `每月 ${PLAN_CREDITS[redeemSuccess.plan]} 基础点` : `${PLAN_CREDITS[redeemSuccess.plan]} base credits per month`}
                  </span>
                  <span>
                    ✓ {lang === "zh" ? `AI 多轮精修每次 ${CREDIT_COST.edit} 点` : `AI Live Refine costs ${CREDIT_COST.edit} credits per turn`}
                  </span>
                  <span>
                    ✓{" "}
                    {lang === "zh"
                      ? redeemSuccess.plan === "max"
                        ? "全部旗舰模型（GPT-6.2 Sol / 6.1 / 5.4）与高级模型已解锁"
                        : "DeepSeek V4.1 Flash / R1 / GPT-4o / o3-mini 已解锁"
                      : "Premium hosted models are now unlocked"}
                  </span>
                </div>
                <button
                  type="button"
                  className="af-btn af-btn-primary"
                  onClick={() => {
                    setRedeemModalOpen(false);
                    setRedeemSuccess(null);
                  }}
                >
                  {lang === "zh" ? "太好了，开始体验 →" : "Awesome, let's build →"}
                </button>
              </div>
            ) : (
              <form className="af-auth-form" onSubmit={submitRedeemCode}>
                <p>
                  {lang === "zh"
                    ? "输入内测或活动兑换码，立即解锁高级模型、AI 多轮实时精修与每月创作点数。"
                    : "Enter your invite code to unlock premium models, AI Live Refine, and monthly creation credits."}
                </p>
                <input
                  type="text"
                  required
                  value={redeemCode}
                  onChange={(e) => setRedeemCode(e.target.value.toUpperCase())}
                  placeholder="TALKCV-XXXX-XXXX"
                />
                {redeemErr && <div className="af-ai-error">{redeemErr}</div>}
                <button type="submit" className="af-btn af-btn-primary" disabled={redeemBusy || !redeemCode.trim()}>
                  {redeemBusy ? (lang === "zh" ? "兑换中…" : "Redeeming…") : lang === "zh" ? "立即兑换" : "Redeem Now"}
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {authModalOpen && <StudioLoginDialog lang={lang} referralCode={pendingRefCode} intent={authIntent}
        onClose={closeAuth} onVerified={authenticated} />}
    </main>
  );
}
