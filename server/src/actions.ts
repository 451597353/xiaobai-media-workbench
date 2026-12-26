// Server actions for 小白自媒体工作台 (clean-room, empty by default).
//
// Storage: one JSON document (see schema.ts), autosaved whole by the
// client. AI features call ctx.inference.complete with a zod schema and
// return structured results; the client decides what to apply, nothing
// is written back silently. This app never logs into any social
// platform: account numbers are typed in by the owner by hand, and
// publishing always happens manually in each platform's own app.
import { defineAction, z, type ActionsModule, type Ctx } from "@hatch/space-sdk";
import { eq } from "drizzle-orm";
import * as schema from "./schema";

/* ---------------- shared document shape ---------------- */

const profileSchema = z.object({
  ipName: z.string().max(200).default(""),
  coreValue: z.string().max(2000).default(""),
  positioning: z.string().max(2000).default(""),
  audience: z.string().max(2000).default(""),
  pillars: z.string().max(2000).default(""),
  viewpoints: z.string().max(4000).default(""),
  skills: z.string().max(2000).default(""),
  facePreference: z.enum(["no-face", "optional", "on-camera"]).default("no-face"),
  conversion: z.string().max(2000).default(""),
  personaCard: z.string().max(8000).default(""),
});
export type Profile = z.infer<typeof profileSchema>;

const accountSchema = z.object({
  id: z.string().min(1).max(64),
  platform: z.string().max(40).default("抖音"),
  nickname: z.string().max(200).default(""),
  handle: z.string().max(200).default(""),
  followers: z.number().int().min(0).max(1_000_000_000).default(0),
  works: z.number().int().min(0).max(1_000_000).default(0),
  likes: z.number().int().min(0).max(1_000_000_000).default(0),
  homepageUrl: z.string().max(1000).default(""),
  note: z.string().max(2000).default(""),
  updatedAt: z.string().max(40).default(""),
});

const benchmarkSchema = z.object({
  id: z.string().min(1).max(64),
  title: z.string().max(300).default(""),
  sourceText: z.string().max(30000).default(""),
  analysis: z.string().max(20000).default(""),
  createdAt: z.string().max(40).default(""),
});

const draftSchema = z.object({
  id: z.string().min(1).max(64),
  topic: z.string().max(500).default(""),
  direction: z.string().max(2000).default(""),
  outline: z.string().max(10000).default(""),
  platformDrafts: z
    .object({
      douyin: z.string().max(20000).default(""),
      xiaohongshu: z.string().max(20000).default(""),
      shipinhao: z.string().max(20000).default(""),
      bilibili: z.string().max(20000).default(""),
    })
    .default({ douyin: "", xiaohongshu: "", shipinhao: "", bilibili: "" }),
  abVersion: z.string().max(20000).default(""),
  review: z.string().max(20000).default(""),
  prediction: z.string().max(10000).default(""),
  coverPrompt: z.string().max(10000).default(""),
  storyboard: z.string().max(20000).default(""),
  createdAt: z.string().max(40).default(""),
  updatedAt: z.string().max(40).default(""),
});

const topicSchema = z.object({
  id: z.string().min(1).max(64),
  title: z.string().max(500).default(""),
  reason: z.string().max(2000).default(""),
  effort: z.string().max(100).default(""),
  faceNeeded: z.boolean().default(false),
  status: z.enum(["queued", "doing", "published"]).default("queued"),
  createdAt: z.string().max(40).default(""),
});

export const workbenchDocSchema = z.object({
  version: z.literal(1).default(1),
  profile: profileSchema.default({
    ipName: "", coreValue: "", positioning: "", audience: "", pillars: "",
    viewpoints: "", skills: "", facePreference: "no-face", conversion: "",
    personaCard: "",
  }),
  interviewAnswers: z.array(z.string().max(5000)).max(10).default([]),
  accounts: z.array(accountSchema).max(50).default([]),
  benchmarks: z.array(benchmarkSchema).max(200).default([]),
  drafts: z.array(draftSchema).max(200).default([]),
  topics: z.array(topicSchema).max(500).default([]),
});
export type WorkbenchDoc = z.infer<typeof workbenchDocSchema>;

const EMPTY_DOC: WorkbenchDoc = workbenchDocSchema.parse({});

/* ---------------- helpers ---------------- */

function profileContext(profile: Profile): string {
  const face =
    profile.facePreference === "no-face"
      ? "不露脸"
      : profile.facePreference === "on-camera"
        ? "可以露脸出镜"
        : "露不露脸都可以";
  const fields: [string, string][] = [
    ["IP 名称", profile.ipName],
    ["核心价值", profile.coreValue],
    ["定位", profile.positioning],
    ["目标人群", profile.audience],
    ["内容支柱", profile.pillars],
    ["观点与态度", profile.viewpoints],
    ["会做的事/技能", profile.skills],
    ["露脸偏好", face],
    ["转化目标", profile.conversion],
  ];
  const lines = fields
    .filter(([, v]) => v.trim())
    .map(([k, v]) => `- ${k}：${v.trim()}`);
  return lines.length
    ? `创作者档案（新手陪跑角度：和观众一起从零学，不装专家）：\n${lines.join("\n")}`
    : "创作者档案尚未填写：按「新手陪跑、从零做自媒体、默认不露脸」处理，不要编造创作者的经历、年龄、职业或数据。";
}

async function ai<T extends z.ZodTypeAny>(
  ctx: Ctx,
  prompt: string,
  schemaOut: T,
): Promise<z.infer<T>> {
  return ctx.inference.complete(
    `${prompt}\n\n只输出符合要求结构的内容，不要解释过程，不要编造事实、数据或承诺播放量/涨粉。涉及平台规则时提醒以平台最新规则为准。`,
    { schema: schemaOut, timeout_secs: 120 },
  );
}

/* ---------------- actions ---------------- */

const getState = defineAction({
  description: "读取工作台全部数据（空空间返回空档案）",
  request: z.object({}),
  response: z.object({ doc: workbenchDocSchema, updatedAt: z.string() }),
  handler: async (ctx) => {
    const rows = await ctx.db().select().from(schema.workbenchState)
      .where(eq(schema.workbenchState.id, 1)).limit(1);
    const row = rows[0] as { data: string; updatedAt: Date } | undefined;
    if (!row) return { doc: EMPTY_DOC, updatedAt: "" };
    let doc = EMPTY_DOC;
    try {
      doc = workbenchDocSchema.parse(JSON.parse(row.data));
    } catch {
      doc = EMPTY_DOC;
    }
    return { doc, updatedAt: new Date(row.updatedAt).toISOString() };
  },
});

const saveState = defineAction({
  description: "自动保存工作台全部数据",
  request: z.object({ doc: workbenchDocSchema }),
  response: z.object({ ok: z.boolean(), updatedAt: z.string() }),
  handler: async (ctx, args) => {
    const now = new Date();
    const data = JSON.stringify(args.doc);
    const rows = await ctx.db().select().from(schema.workbenchState)
      .where(eq(schema.workbenchState.id, 1)).limit(1);
    if (rows.length) {
      await ctx.db().update(schema.workbenchState)
        .set({ data, updatedAt: now })
        .where(eq(schema.workbenchState.id, 1));
    } else {
      await ctx.db().insert(schema.workbenchState)
        .values({ id: 1, data, updatedAt: now });
    }
    return { ok: true, updatedAt: now.toISOString() };
  },
});

const profileFieldsOut = z.object({
  ipName: z.string(),
  coreValue: z.string(),
  positioning: z.string(),
  audience: z.string(),
  pillars: z.string(),
  viewpoints: z.string(),
  skills: z.string(),
  facePreference: z.enum(["no-face", "optional", "on-camera"]),
  conversion: z.string(),
  personaCard: z.string(),
});

const generatePersonaCard = defineAction({
  description: "根据 10 题访谈答案生成人设卡并回填档案字段（由用户确认后应用）",
  request: z.object({
    answers: z.array(z.string().max(5000)).max(10),
    questions: z.array(z.string().max(500)).max(10),
  }),
  response: profileFieldsOut,
  handler: async (ctx, args) => {
    const qa = args.questions
      .map((q, i) => `Q${i + 1} ${q}\nA：${(args.answers[i] ?? "").trim() || "（未答）"}`)
      .join("\n\n");
    return ai(ctx, `你是自媒体新手陪跑教练。下面是一位新手创作者的访谈问答（可能带语音转文字的口语和错别字，先按上下文理解原意）：\n\n${qa}\n\n请整理成：IP 名称（没想好就给一个朴素可用的候选并在人设卡里说明可改）、核心价值、定位、目标人群、内容支柱（3-4 条）、观点与态度、会做的事/技能、露脸偏好、转化目标，以及一张可直接读的人设卡（personaCard，含一句话介绍、适合发什么、不适合发什么、说话口吻）。只用答案里有的信息，没说的写「待补充」，不要替他编经历。`, profileFieldsOut);
  },
});

const organizeTranscript = defineAction({
  description: "把语音转文字的口述稿整理进档案字段（由用户确认后应用）",
  request: z.object({ transcript: z.string().min(1).max(30000), profile: profileSchema }),
  response: profileFieldsOut,
  handler: async (ctx, args) => {
    return ai(ctx, `${profileContext(args.profile)}\n\n下面是创作者口述后语音转文字的稿子，可能有同音错字、重复和跑题。保留原意、去掉口头禅，整理进档案各字段；稿子里没提到的字段保留档案原值；personaCard 给一版更新后的人设卡：\n\n${args.transcript}`, profileFieldsOut);
  },
});

const analyzeBenchmark = defineAction({
  description: "拆解对标文案/字幕的钩子与结构",
  request: z.object({
    title: z.string().max(300).default(""),
    sourceText: z.string().min(1).max(30000),
    profile: profileSchema,
  }),
  response: z.object({ analysis: z.string() }),
  handler: async (ctx, args) => {
    return ai(ctx, `${profileContext(args.profile)}\n\n拆解下面这条对标内容（文案或字幕）${args.title ? `《${args.title}》` : ""}，用中文分段输出：1) 前3秒钩子是什么、为什么停留；2) 结构骨架（分几段、每段作用）；3) 情绪/信息节奏；4) 标题与封面可学点；5) 结合上面档案，我能借鉴的做法（换成自己的选题示例）；6) 不能照搬的部分（原作者人设/经历/素材）。只学结构方法，不改写成可直接发布的抄袭稿。\n\n原文：\n${args.sourceText}`, z.object({ analysis: z.string() }));
  },
});

const createDirections = defineAction({
  description: "一句话主题出 3 个创作方向",
  request: z.object({ topic: z.string().min(1).max(500), profile: profileSchema }),
  response: z.object({
    directions: z.array(z.object({
      title: z.string(), angle: z.string(), hook: z.string(), fit: z.string(),
    })).length(3),
  }),
  handler: async (ctx, args) => {
    return ai(ctx, `${profileContext(args.profile)}\n\n主题：「${args.topic}」。给 3 个差异明显的创作方向，每个含：标题候选、切入角度、前3秒钩子、为什么适合这个创作者（结合技能与露脸偏好）。新手能拍/能剪的优先，不要求专业设备。`,
      z.object({ directions: z.array(z.object({ title: z.string(), angle: z.string(), hook: z.string(), fit: z.string() })).length(3) }));
  },
});

const createOutline = defineAction({
  description: "按选定方向出提纲",
  request: z.object({
    topic: z.string().max(500), direction: z.string().max(2000), profile: profileSchema,
  }),
  response: z.object({ outline: z.string() }),
  handler: async (ctx, args) => {
    return ai(ctx, `${profileContext(args.profile)}\n\n主题：「${args.topic}」\n选定方向：${args.direction}\n\n出一条 60-90 秒短视频/图文可用的提纲：开头钩子、3-5 个要点（每点一句要说的话+画面建议，符合露脸偏好）、结尾互动句。标注每段大概秒数。`,
      z.object({ outline: z.string() }));
  },
});

const platformDraftsOut = z.object({
  douyin: z.string(), xiaohongshu: z.string(),
  shipinhao: z.string(), bilibili: z.string(),
});

const createPlatformDrafts = defineAction({
  description: "按提纲出四平台稿（抖音/小红书/视频号/B站）",
  request: z.object({
    topic: z.string().max(500), outline: z.string().min(1).max(10000),
    profile: profileSchema,
  }),
  response: platformDraftsOut,
  handler: async (ctx, args) => {
    return ai(ctx, `${profileContext(args.profile)}\n\n主题：「${args.topic}」\n提纲：\n${args.outline}\n\n写四份可直接改的稿子，每份含标题+正文/口播稿+话题标签建议：douyin=抖音（口播节奏、前3秒钩子、60-90秒）、xiaohongshu=小红书（图文笔记体、分段+emoji克制）、shipinhao=视频号（更稳重、适合转发）、bilibili=B站（可稍长、带章节感）。口吻像新手陪跑，不装专家，不写站外引流话术，不承诺效果。`, platformDraftsOut);
  },
});

const createABVersion = defineAction({
  description: "为一份稿子出 A/B 对照版（换钩子与标题）",
  request: z.object({
    platform: z.string().max(40), draft: z.string().min(1).max(20000),
    profile: profileSchema,
  }),
  response: z.object({ abVersion: z.string() }),
  handler: async (ctx, args) => {
    return ai(ctx, `${profileContext(args.profile)}\n\n下面是${args.platform}的稿子。给一个 B 版：只换标题和开头钩子（换一种停留理由），正文主体保留并顺一遍；最后用两行说明 A/B 各适合什么情况、发的时候怎么对比数据。\n\n${args.draft}`,
      z.object({ abVersion: z.string() }));
  },
});

const reviewDraft = defineAction({
  description: "稿件体检：钩子/结构/口吻/风险",
  request: z.object({
    platform: z.string().max(40), draft: z.string().min(1).max(20000),
    profile: profileSchema,
  }),
  response: z.object({ review: z.string() }),
  handler: async (ctx, args) => {
    return ai(ctx, `${profileContext(args.profile)}\n\n给下面这份${args.platform}稿子做体检，分段输出：总评（一句话）、钩子（前3秒够不够停留）、结构（哪里拖沓/跳跃）、口吻（像不像新手陪跑、有没有装专家）、合规与限流风险（站外引流、夸大承诺、敏感词，提醒以平台规则为准）、改稿清单（最多5条，按重要排序，每条给改法示例）。\n\n${args.draft}`,
      z.object({ review: z.string() }));
  },
});

const predictPublish = defineAction({
  description: "发布预测：给出区间与理由（非保证）",
  request: z.object({
    platform: z.string().max(40), draft: z.string().min(1).max(20000),
    followers: z.number().int().min(0).default(0), profile: profileSchema,
  }),
  response: z.object({ prediction: z.string() }),
  handler: async (ctx, args) => {
    return ai(ctx, `${profileContext(args.profile)}\n\n账号当前粉丝约 ${args.followers}（主人手动登记，可能不准）。评估下面这份${args.platform}稿子发布后的可能表现：给播放/阅读的保守-中性-乐观三个区间并说明依据（钩子、选题热度、账号体量），指出最可能拖后腿的一点和发布前能改的一件事。明确写清这只是经验估计、不是保证，实际以平台分发为准。\n\n${args.draft}`,
      z.object({ prediction: z.string() }));
  },
});

const suggestTopics = defineAction({
  description: "按档案/技能/露脸偏好排 5 条选题",
  request: z.object({
    profile: profileSchema,
    existingTitles: z.array(z.string().max(500)).max(100).default([]),
  }),
  response: z.object({
    topics: z.array(z.object({
      title: z.string(), reason: z.string(), effort: z.string(),
      faceNeeded: z.boolean(),
    })).length(5),
  }),
  handler: async (ctx, args) => {
    return ai(ctx, `${profileContext(args.profile)}\n\n已有选题（不要重复）：${args.existingTitles.join("；") || "无"}\n\n按这个档案排 5 条接下来能做的选题，按「新手做得出来+贴合定位」排序。每条含：标题、为什么适合他（结合技能/支柱）、预计耗时（effort，如「约1小时」）、是否需要露脸（faceNeeded，默认不露脸优先）。`,
      z.object({ topics: z.array(z.object({ title: z.string(), reason: z.string(), effort: z.string(), faceNeeded: z.boolean() })).length(5) }));
  },
});

const coverAndStoryboard = defineAction({
  description: "封面提示词 + 分镜表",
  request: z.object({
    topic: z.string().max(500), draft: z.string().max(20000).default(""),
    profile: profileSchema,
  }),
  response: z.object({ coverPrompt: z.string(), storyboard: z.string() }),
  handler: async (ctx, args) => {
    return ai(ctx, `${profileContext(args.profile)}\n\n主题：「${args.topic}」${args.draft ? `\n稿子：\n${args.draft}` : ""}\n\n输出：coverPrompt=封面图生成提示词（中文说明+一条可复制的英文提示词，竖版9:16、画面主体、封面大字建议不超过8字，符合露脸偏好）；storyboard=分镜表（Markdown 表格：镜号/时长/画面/台词或字幕/拍摄方式，手机能拍，不露脸时写清替代画面）。`,
      z.object({ coverPrompt: z.string(), storyboard: z.string() }));
  },
});

export const actions = {
  getState,
  saveState,
  generatePersonaCard,
  organizeTranscript,
  analyzeBenchmark,
  createDirections,
  createOutline,
  createPlatformDrafts,
  createABVersion,
  reviewDraft,
  predictPublish,
  suggestTopics,
  coverAndStoryboard,
} satisfies ActionsModule;

export type Actions = typeof actions;
