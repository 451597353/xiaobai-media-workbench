// 小白自媒体工作台 — single-page UI.
//
// Seven tabs: 档案 / 访谈 / 账号 / 对标 / 创作 / 选题 / 封面分镜.
// Everything autosaves to the space's own storage (debounced); if the
// server actions are unreachable (standalone preview), it falls back to
// localStorage so the UI still works, and AI buttons explain themselves.
// No platform login anywhere: account numbers are typed in by hand and
// publishing is always done manually in each platform's app.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api } from "./api";
import type { Profile, WorkbenchDoc } from "../../server/src/actions";

type Tab = "profile" | "interview" | "accounts" | "benchmark" | "create" | "topics" | "cover";
type PlatformKey = "douyin" | "xiaohongshu" | "shipinhao" | "bilibili";

const TABS: { key: Tab; label: string }[] = [
  { key: "profile", label: "IP 档案" },
  { key: "interview", label: "AI 访谈" },
  { key: "accounts", label: "账号运营" },
  { key: "benchmark", label: "对标拆解" },
  { key: "create", label: "创作工坊" },
  { key: "topics", label: "选题排队" },
  { key: "cover", label: "封面分镜" },
];

const PLATFORMS: { key: PlatformKey; label: string }[] = [
  { key: "douyin", label: "抖音" },
  { key: "xiaohongshu", label: "小红书" },
  { key: "shipinhao", label: "视频号" },
  { key: "bilibili", label: "B站" },
];

const ACCOUNT_PLATFORMS = ["抖音", "小红书", "视频号", "B站", "快手", "其他"];

export const INTERVIEW_QUESTIONS = [
  "你想让大家怎么称呼你？账号名字有想法吗，没有也没关系。",
  "你打算做哪一类内容？为什么想做这个？",
  "你希望谁来看你的内容？他们平时有什么烦恼或想学的东西？",
  "你现在会做什么？（比如会剪辑、会做饭、懂某个行业，哪怕只是爱好）",
  "你完全不会、但想边学边记录的是什么？",
  "你愿意露脸出镜吗？还是只拍手、拍桌面、配字幕？",
  "你有什么一直坚持的看法或态度，想在内容里表达？",
  "你每周大概能拿出多少时间做内容？手机还是电脑做？",
  "你希望这个账号以后带来什么？（比如接单、卖货、找同好，或者先涨粉再说）",
  "有没有你喜欢的博主或一条你印象很深的视频？喜欢它哪里？",
];

const EMPTY_PROFILE: Profile = {
  ipName: "", coreValue: "", positioning: "", audience: "", pillars: "",
  viewpoints: "", skills: "", facePreference: "no-face", conversion: "",
  personaCard: "",
};

const EMPTY_DOC: WorkbenchDoc = {
  version: 1,
  profile: EMPTY_PROFILE,
  interviewAnswers: [],
  accounts: [],
  benchmarks: [],
  drafts: [],
  topics: [],
};

const LOCAL_KEY = "xiaobai-media-workbench-doc-v1";

function uid(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
}
function today(): string {
  return new Date().toISOString().slice(0, 10);
}

function useAi() {
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const run = useCallback(async <T,>(label: string, fn: () => Promise<T>): Promise<T | null> => {
    setBusy(label);
    setError("");
    try {
      return await fn();
    } catch (e) {
      setError(
        `「${label}」没跑成：${e instanceof Error ? e.message : String(e)}\n` +
          "AI 功能需要在 Muse 里打开这个空间时使用；你填的内容都已自动保存，不会丢。",
      );
      return null;
    } finally {
      setBusy("");
    }
  }, []);
  return { busy, error, run, setError };
}

export function App() {
  const [doc, setDoc] = useState<WorkbenchDoc>(EMPTY_DOC);
  const [loaded, setLoaded] = useState(false);
  const [tab, setTab] = useState<Tab>("profile");
  const [saveState, setSaveState] = useState<"idle" | "saving" | "ok" | "local" | "err">("idle");
  const saveTimer = useRef<number | undefined>(undefined);
  const docRef = useRef(doc);
  docRef.current = doc;

  useEffect(() => {
    (async () => {
      try {
        const { doc: remote } = await api.getState({});
        setDoc({ ...EMPTY_DOC, ...remote, profile: { ...EMPTY_PROFILE, ...remote.profile } });
      } catch {
        try {
          const raw = localStorage.getItem(LOCAL_KEY);
          if (raw) setDoc({ ...EMPTY_DOC, ...(JSON.parse(raw) as WorkbenchDoc) });
        } catch { /* start empty */ }
        setSaveState("local");
      } finally {
        setLoaded(true);
      }
    })();
  }, []);

  const update = useCallback((next: WorkbenchDoc) => {
    setDoc(next);
    window.clearTimeout(saveTimer.current);
    setSaveState("saving");
    saveTimer.current = window.setTimeout(async () => {
      try {
        await api.saveState({ doc: docRef.current });
        setSaveState("ok");
      } catch {
        try {
          localStorage.setItem(LOCAL_KEY, JSON.stringify(docRef.current));
          setSaveState("local");
        } catch {
          setSaveState("err");
        }
      }
    }, 800);
  }, []);

  const patch = useCallback(
    (fn: (d: WorkbenchDoc) => WorkbenchDoc) => update(fn(docRef.current)),
    [update],
  );

  if (!loaded) return <div className="wrap"><p className="empty">正在打开工作台…</p></div>;

  return (
    <div className="wrap">
      <header className="top">
        <div>
          <h1>小白自媒体工作台</h1>
          <p className="sub">新手陪跑：和观众一起从零学。仅你自己可见，不登录任何平台账号，发布都由你手动点。</p>
        </div>
        <span className={`save-state ${saveState === "ok" ? "ok" : saveState === "err" ? "err" : ""}`}>
          {saveState === "saving" && "保存中…"}
          {saveState === "ok" && "已自动保存"}
          {saveState === "local" && "本地预览模式（数据存在这台设备浏览器里）"}
          {saveState === "err" && "保存失败，请检查网络后随便改一个字重试"}
          {saveState === "idle" && "改动会自动保存"}
        </span>
      </header>

      <nav className="tabs">
        {TABS.map((t) => (
          <button key={t.key} className={tab === t.key ? "active" : ""} onClick={() => setTab(t.key)}>
            {t.label}
          </button>
        ))}
      </nav>

      {tab === "profile" && <ProfileTab doc={doc} patch={patch} goInterview={() => setTab("interview")} />}
      {tab === "interview" && <InterviewTab doc={doc} patch={patch} goProfile={() => setTab("profile")} />}
      {tab === "accounts" && <AccountsTab doc={doc} patch={patch} />}
      {tab === "benchmark" && <BenchmarkTab doc={doc} patch={patch} />}
      {tab === "create" && <CreateTab doc={doc} patch={patch} />}
      {tab === "topics" && <TopicsTab doc={doc} patch={patch} goCreate={() => setTab("create")} />}
      {tab === "cover" && <CoverTab doc={doc} patch={patch} />}
    </div>
  );
}

type TabProps = {
  doc: WorkbenchDoc;
  patch: (fn: (d: WorkbenchDoc) => WorkbenchDoc) => void;
};

function Field(props: {
  label: string; value: string; placeholder?: string; tall?: boolean;
  onChange: (v: string) => void;
}) {
  return (
    <label className="field">
      <span>{props.label}</span>
      <textarea
        className={props.tall ? "tall" : undefined}
        value={props.value}
        placeholder={props.placeholder}
        onChange={(e) => props.onChange(e.target.value)}
      />
    </label>
  );
}

function AiError({ error }: { error: string }) {
  return error ? <p className="error">{error}</p> : null;
}

/* ---------------- IP 档案 ---------------- */

function ProfileTab({ doc, patch, goInterview }: TabProps & { goInterview: () => void }) {
  const p = doc.profile;
  const set = (key: keyof Profile, v: string) =>
    patch((d) => ({ ...d, profile: { ...d.profile, [key]: v } }));
  const [transcript, setTranscript] = useState("");
  const [pending, setPending] = useState<Profile | null>(null);
  const ai = useAi();

  const organize = async () => {
    const out = await ai.run("语音稿整理", () =>
      api.organizeTranscript({ transcript, profile: p }));
    if (out) setPending(out);
  };

  return (
    <>
      <section className="card">
        <h2>IP 档案</h2>
        <p className="hint">
          这是后面所有 AI 功能的依据：选题、写稿、拆对标都会先看这里。空着也能用，
          但填得越真，给你的建议越贴。不知道怎么填，先去
          <button className="btn ghost" style={{ padding: "2px 8px" }} onClick={goInterview}>AI 访谈</button>
          回答 10 个问题自动生成。
        </p>
        <div className="grid">
          <Field label="IP 名称" value={p.ipName} placeholder="例：小白学做饭（换成你自己的）"
            onChange={(v) => set("ipName", v)} />
          <Field label="核心价值" value={p.coreValue} placeholder="观众看你能得到什么？例：跟着新手一起把家常菜做明白"
            onChange={(v) => set("coreValue", v)} />
          <Field label="定位" value={p.positioning} placeholder="例：新手陪跑型美食记录，不装大厨"
            onChange={(v) => set("positioning", v)} />
          <Field label="目标人群" value={p.audience} placeholder="例：刚自己做饭的上班族，怕翻车、预算有限"
            onChange={(v) => set("audience", v)} />
          <Field label="内容支柱" value={p.pillars} placeholder="例：1) 一周家常菜 2) 翻车复盘 3) 便宜食材清单"
            onChange={(v) => set("pillars", v)} />
          <Field label="会做的事 / 技能" value={p.skills} placeholder="例：会用手机拍、会基础剪辑；不会打光、不会写脚本"
            onChange={(v) => set("skills", v)} />
          <Field label="观点与态度" value={p.viewpoints} tall placeholder="你一直坚持的看法，写口语就行"
            onChange={(v) => set("viewpoints", v)} />
          <Field label="转化目标" value={p.conversion} placeholder="例：先涨粉，后面想接本地小店探店；或卖自己的小工具"
            onChange={(v) => set("conversion", v)} />
        </div>
        <div className="row">
          <label className="field" style={{ minWidth: 220 }}>
            <span>露脸偏好</span>
            <select value={p.facePreference}
              onChange={(e) => set("facePreference", e.target.value)}>
              <option value="no-face">不露脸（默认）</option>
              <option value="optional">露不露都可以</option>
              <option value="on-camera">可以露脸出镜</option>
            </select>
          </label>
        </div>
        <div style={{ marginTop: 12 }}>
          <Field label="人设卡" value={p.personaCard} tall
            placeholder="访谈生成后会出现在这里，也可以自己改：一句话介绍、适合发什么、不适合发什么、说话口吻"
            onChange={(v) => set("personaCard", v)} />
        </div>
      </section>

      <section className="card">
        <h2>语音稿 AI 整理</h2>
        <p className="hint">
          不想打字就用手机语音输入把想法说出来，把转出来的文字粘到下面，
          AI 会按原意整理进档案。整理结果先给你看，点「应用」才写入，不会偷偷改。
        </p>
        <textarea className="tall" value={transcript}
          placeholder="把语音转文字的稿子粘在这里…"
          onChange={(e) => setTranscript(e.target.value)} />
        <div className="row">
          <button className="btn" disabled={!transcript.trim() || !!ai.busy} onClick={organize}>
            {ai.busy ? "整理中…" : "AI 整理成档案"}
          </button>
        </div>
        <AiError error={ai.error} />
        {pending && (
          <>
            <div className="output">{pending.personaCard || "（未生成人设卡）"}</div>
            <div className="row">
              <button className="btn" onClick={() => {
                patch((d) => ({ ...d, profile: pending }));
                setPending(null);
              }}>应用到档案</button>
              <button className="btn ghost" onClick={() => setPending(null)}>不要了</button>
            </div>
          </>
        )}
      </section>
    </>
  );
}

/* ---------------- AI 访谈 ---------------- */

function InterviewTab({ doc, patch, goProfile }: TabProps & { goProfile: () => void }) {
  const answers = INTERVIEW_QUESTIONS.map((_, i) => doc.interviewAnswers[i] ?? "");
  const [pending, setPending] = useState<Profile | null>(null);
  const ai = useAi();
  const answered = answers.filter((a) => a.trim()).length;

  const generate = async () => {
    const out = await ai.run("生成人设卡", () =>
      api.generatePersonaCard({ answers, questions: INTERVIEW_QUESTIONS }));
    if (out) setPending(out);
  };

  return (
    <section className="card">
      <h2>AI 访谈（10 题）</h2>
      <p className="hint">
        用大白话答就行，可以语音输入。答得越真，人设卡越像你；没想好的写「还没想好」。
        已答 {answered}/10，答案自动保存。
      </p>
      {INTERVIEW_QUESTIONS.map((q, i) => (
        <div key={i} style={{ marginBottom: 12 }}>
          <Field label={`${i + 1}. ${q}`} value={answers[i] ?? ""}
            onChange={(v) => patch((d) => {
              const next = INTERVIEW_QUESTIONS.map((_, j) => d.interviewAnswers[j] ?? "");
              next[i] = v;
              return { ...d, interviewAnswers: next };
            })} />
        </div>
      ))}
      <div className="row">
        <button className="btn" disabled={answered === 0 || !!ai.busy} onClick={generate}>
          {ai.busy ? "生成中…" : "生成人设卡并回填档案"}
        </button>
      </div>
      <AiError error={ai.error} />
      {pending && (
        <>
          <div className="output">{pending.personaCard}</div>
          <p className="hint">
            将回填：名称「{pending.ipName}」、定位「{pending.positioning}」等全部档案字段。
            应用后仍可随时手改。
          </p>
          <div className="row">
            <button className="btn" onClick={() => {
              patch((d) => ({ ...d, profile: pending }));
              setPending(null);
              goProfile();
            }}>应用并去看档案</button>
            <button className="btn ghost" onClick={() => setPending(null)}>不要了</button>
          </div>
        </>
      )}
    </section>
  );
}

/* ---------------- 账号运营 ---------------- */

function AccountsTab({ doc, patch }: TabProps) {
  const totals = useMemo(() => ({
    followers: doc.accounts.reduce((s, a) => s + a.followers, 0),
    works: doc.accounts.reduce((s, a) => s + a.works, 0),
    likes: doc.accounts.reduce((s, a) => s + a.likes, 0),
  }), [doc.accounts]);

  const add = () => patch((d) => ({
    ...d,
    accounts: [...d.accounts, {
      id: uid(), platform: "抖音", nickname: "", handle: "",
      followers: 0, works: 0, likes: 0, homepageUrl: "", note: "",
      updatedAt: today(),
    }],
  }));
  const setAcc = (id: string, key: string, v: string | number) =>
    patch((d) => ({
      ...d,
      accounts: d.accounts.map((a) =>
        a.id === id ? { ...a, [key]: v, updatedAt: today() } : a),
    }));
  const remove = (id: string) =>
    patch((d) => ({ ...d, accounts: d.accounts.filter((a) => a.id !== id) }));

  return (
    <section className="card">
      <h2>账号运营登记</h2>
      <p className="hint">
        手动登记，不登录、不抓取任何平台账号：你偶尔打开自己主页看一眼数字，填回来就行。
        合计：粉丝 {totals.followers} · 作品 {totals.works} · 获赞 {totals.likes}
      </p>
      {doc.accounts.length === 0 && <p className="empty">还没有登记账号，点下面添加第一个。</p>}
      {doc.accounts.map((a) => (
        <div className="list-item" key={a.id}>
          <div className="grid">
            <label className="field"><span>平台</span>
              <select value={a.platform} onChange={(e) => setAcc(a.id, "platform", e.target.value)}>
                {ACCOUNT_PLATFORMS.map((p) => <option key={p} value={p}>{p}</option>)}
              </select>
            </label>
            <label className="field"><span>昵称</span>
              <input type="text" value={a.nickname} placeholder="例：小白学做饭"
                onChange={(e) => setAcc(a.id, "nickname", e.target.value)} />
            </label>
            <label className="field"><span>账号 ID</span>
              <input type="text" value={a.handle} placeholder="平台里的账号名/ID"
                onChange={(e) => setAcc(a.id, "handle", e.target.value)} />
            </label>
            <label className="field"><span>主页链接</span>
              <input type="url" value={a.homepageUrl} placeholder="粘贴主页链接（可选）"
                onChange={(e) => setAcc(a.id, "homepageUrl", e.target.value)} />
            </label>
            <label className="field"><span>粉丝</span>
              <input type="number" min={0} value={a.followers}
                onChange={(e) => setAcc(a.id, "followers", Math.max(0, Number(e.target.value) || 0))} />
            </label>
            <label className="field"><span>作品数</span>
              <input type="number" min={0} value={a.works}
                onChange={(e) => setAcc(a.id, "works", Math.max(0, Number(e.target.value) || 0))} />
            </label>
            <label className="field"><span>获赞</span>
              <input type="number" min={0} value={a.likes}
                onChange={(e) => setAcc(a.id, "likes", Math.max(0, Number(e.target.value) || 0))} />
            </label>
            <label className="field"><span>备注</span>
              <input type="text" value={a.note} placeholder="例：新号，待发第一条"
                onChange={(e) => setAcc(a.id, "note", e.target.value)} />
            </label>
          </div>
          <div className="row">
            <span className="meta">最后登记：{a.updatedAt || "—"}</span>
            {a.homepageUrl && (
              <a href={a.homepageUrl} target="_blank" rel="noreferrer">打开主页</a>
            )}
            <button className="btn ghost" onClick={() => remove(a.id)}>删除这个账号</button>
          </div>
        </div>
      ))}
      <div className="row">
        <button className="btn secondary" onClick={add}>+ 添加账号</button>
      </div>
    </section>
  );
}

/* ---------------- 对标拆解 ---------------- */

function BenchmarkTab({ doc, patch }: TabProps) {
  const [title, setTitle] = useState("");
  const [source, setSource] = useState("");
  const ai = useAi();

  const analyze = async () => {
    const out = await ai.run("对标拆解", () =>
      api.analyzeBenchmark({ title, sourceText: source, profile: doc.profile }));
    if (out) {
      patch((d) => ({
        ...d,
        benchmarks: [{
          id: uid(), title: title || "未命名对标", sourceText: source,
          analysis: out.analysis, createdAt: today(),
        }, ...d.benchmarks],
      }));
      setTitle("");
      setSource("");
    }
  };

  return (
    <>
      <section className="card">
        <h2>对标拆解</h2>
        <p className="hint">
          把对标视频的文案或字幕粘进来，AI 拆它的钩子、结构和节奏，
          并结合你的档案说清哪些能学、哪些不能照搬。只学方法，不抄稿。
        </p>
        <label className="field"><span>标题（可选）</span>
          <input type="text" value={title} placeholder="例：某博主《第一次做红烧肉》"
            onChange={(e) => setTitle(e.target.value)} />
        </label>
        <div style={{ marginTop: 10 }}>
          <Field label="文案 / 字幕原文" value={source} tall
            placeholder="粘贴对标内容的文案或字幕…"
            onChange={setSource} />
        </div>
        <div className="row">
          <button className="btn" disabled={!source.trim() || !!ai.busy} onClick={analyze}>
            {ai.busy ? "拆解中…" : "开始拆解"}
          </button>
        </div>
        <AiError error={ai.error} />
      </section>

      {doc.benchmarks.map((b) => (
        <section className="card" key={b.id}>
          <h2>{b.title}</h2>
          <p className="meta">{b.createdAt}</p>
          <div className="output">{b.analysis}</div>
          <details style={{ marginTop: 10 }}>
            <summary>查看原文</summary>
            <div className="output">{b.sourceText}</div>
          </details>
          <div className="row">
            <button className="btn ghost" onClick={() =>
              patch((d) => ({ ...d, benchmarks: d.benchmarks.filter((x) => x.id !== b.id) }))}>
              删除这条拆解
            </button>
          </div>
        </section>
      ))}
    </>
  );
}

/* ---------------- 创作工坊 ---------------- */

type Draft = WorkbenchDoc["drafts"][number];

function CreateTab({ doc, patch }: TabProps) {
  const [topic, setTopic] = useState("");
  const [directions, setDirections] = useState<
    { title: string; angle: string; hook: string; fit: string }[]>([]);
  const [picked, setPicked] = useState(-1);
  const [currentId, setCurrentId] = useState("");
  const [platform, setPlatform] = useState<PlatformKey>("douyin");
  const ai = useAi();

  const current: Draft | undefined = doc.drafts.find((d) => d.id === currentId);
  const followers = doc.accounts
    .filter((a) => a.platform === (PLATFORMS.find((p) => p.key === platform)?.label ?? ""))
    .reduce((s, a) => s + a.followers, 0);

  const upsert = (draft: Draft) =>
    patch((d) => ({
      ...d,
      drafts: d.drafts.some((x) => x.id === draft.id)
        ? d.drafts.map((x) => (x.id === draft.id ? draft : x))
        : [draft, ...d.drafts],
    }));

  const genDirections = async () => {
    const out = await ai.run("出方向", () =>
      api.createDirections({ topic, profile: doc.profile }));
    if (out) { setDirections(out.directions); setPicked(-1); }
  };

  const genOutline = async () => {
    const dir = directions[picked];
    if (!dir) return;
    const directionText = `${dir.title}\n角度：${dir.angle}\n钩子：${dir.hook}`;
    const out = await ai.run("出提纲", () =>
      api.createOutline({ topic, direction: directionText, profile: doc.profile }));
    if (out) {
      const draft: Draft = {
        id: uid(), topic, direction: directionText, outline: out.outline,
        platformDrafts: { douyin: "", xiaohongshu: "", shipinhao: "", bilibili: "" },
        abVersion: "", review: "", prediction: "", coverPrompt: "",
        storyboard: "", createdAt: today(), updatedAt: today(),
      };
      upsert(draft);
      setCurrentId(draft.id);
    }
  };

  const patchCurrent = (fn: (d: Draft) => Draft) => {
    if (!current) return;
    upsert({ ...fn(current), updatedAt: today() });
  };

  const genPlatformDrafts = async () => {
    if (!current) return;
    const out = await ai.run("四平台稿", () =>
      api.createPlatformDrafts({
        topic: current.topic, outline: current.outline, profile: doc.profile,
      }));
    if (out) patchCurrent((d) => ({ ...d, platformDrafts: out }));
  };

  const platformLabel = PLATFORMS.find((p) => p.key === platform)?.label ?? platform;
  const platformText = current?.platformDrafts[platform] ?? "";

  const genAB = async () => {
    const out = await ai.run("A/B 版", () =>
      api.createABVersion({ platform: platformLabel, draft: platformText, profile: doc.profile }));
    if (out) patchCurrent((d) => ({ ...d, abVersion: out.abVersion }));
  };
  const genReview = async () => {
    const out = await ai.run("稿件体检", () =>
      api.reviewDraft({ platform: platformLabel, draft: platformText, profile: doc.profile }));
    if (out) patchCurrent((d) => ({ ...d, review: out.review }));
  };
  const genPredict = async () => {
    const out = await ai.run("发布预测", () =>
      api.predictPublish({
        platform: platformLabel, draft: platformText, followers, profile: doc.profile,
      }));
    if (out) patchCurrent((d) => ({ ...d, prediction: out.prediction }));
  };

  return (
    <>
      <section className="card">
        <h2>创作工坊</h2>
        <p className="hint">一句话主题 → 3 个方向 → 提纲 → 四平台稿 → A/B 版 → 体检 → 发布预测。</p>
        <label className="field"><span>一句话主题</span>
          <input type="text" value={topic} placeholder="例：第一次自己做红烧肉，差点翻车"
            onChange={(e) => setTopic(e.target.value)} />
        </label>
        <div className="row">
          <button className="btn" disabled={!topic.trim() || !!ai.busy} onClick={genDirections}>
            {ai.busy === "出方向" ? "想方向中…" : "出 3 个方向"}
          </button>
        </div>
        {directions.map((dir, i) => (
          <button key={i} className={`list-item direction ${picked === i ? "picked" : ""}`}
            onClick={() => setPicked(i)}>
            <div className="title">{i + 1}. {dir.title}</div>
            <div className="meta">角度：{dir.angle}</div>
            <div className="meta">钩子：{dir.hook}</div>
            <div className="meta">为什么适合你：{dir.fit}</div>
          </button>
        ))}
        {directions.length > 0 && (
          <div className="row">
            <button className="btn" disabled={picked < 0 || !!ai.busy} onClick={genOutline}>
              {ai.busy === "出提纲" ? "写提纲中…" : "按选定方向出提纲"}
            </button>
            {picked < 0 && <span className="hint">先点选一个方向</span>}
          </div>
        )}
        <AiError error={ai.error} />
      </section>

      {doc.drafts.length > 0 && (
        <section className="card">
          <h2>我的稿件</h2>
          {doc.drafts.map((d) => (
            <div className="list-item" key={d.id}>
              <div className="title">{d.topic || "未命名"}</div>
              <div className="meta">{d.createdAt} 创建 · {d.updatedAt} 更新</div>
              <div className="row">
                <button className="btn secondary" onClick={() => setCurrentId(d.id)}>
                  {currentId === d.id ? "正在编辑" : "打开编辑"}
                </button>
                <button className="btn ghost" onClick={() => {
                  patch((doc2) => ({ ...doc2, drafts: doc2.drafts.filter((x) => x.id !== d.id) }));
                  if (currentId === d.id) setCurrentId("");
                }}>删除</button>
              </div>
            </div>
          ))}
        </section>
      )}

      {current && (
        <section className="card">
          <h2>{current.topic}</h2>
          <Field label="提纲（可改）" value={current.outline} tall
            onChange={(v) => patchCurrent((d) => ({ ...d, outline: v }))} />
          <div className="row">
            <button className="btn" disabled={!current.outline.trim() || !!ai.busy}
              onClick={genPlatformDrafts}>
              {ai.busy === "四平台稿" ? "写稿中…" : "生成四平台稿"}
            </button>
          </div>

          <div className="platform-tabs">
            {PLATFORMS.map((p) => (
              <button key={p.key} className={platform === p.key ? "active" : ""}
                onClick={() => setPlatform(p.key)}>
                {p.label}{current.platformDrafts[p.key] ? " ✓" : ""}
              </button>
            ))}
          </div>
          <Field label={`${platformLabel}稿（可改，发布前自己再读一遍）`}
            value={platformText} tall
            placeholder="生成四平台稿后会出现在这里，也可以自己写"
            onChange={(v) => patchCurrent((d) => ({
              ...d, platformDrafts: { ...d.platformDrafts, [platform]: v },
            }))} />
          <div className="row">
            <button className="btn secondary" disabled={!platformText.trim() || !!ai.busy} onClick={genAB}>
              {ai.busy === "A/B 版" ? "生成中…" : "出 A/B 版"}
            </button>
            <button className="btn secondary" disabled={!platformText.trim() || !!ai.busy} onClick={genReview}>
              {ai.busy === "稿件体检" ? "体检中…" : "稿件体检"}
            </button>
            <button className="btn secondary" disabled={!platformText.trim() || !!ai.busy} onClick={genPredict}>
              {ai.busy === "发布预测" ? "预测中…" : "发布预测"}
            </button>
          </div>
          <AiError error={ai.error} />
          {current.abVersion && (<><h3>A/B 版</h3><div className="output">{current.abVersion}</div></>)}
          {current.review && (<><h3>稿件体检</h3><div className="output">{current.review}</div></>)}
          {current.prediction && (<><h3>发布预测（经验估计，不是保证）</h3><div className="output">{current.prediction}</div></>)}
          <p className="hint" style={{ marginTop: 12 }}>
            发布请到各平台 App 里手动发；这里不登录账号、不会替你发布。
          </p>
        </section>
      )}
    </>
  );
}

/* ---------------- 选题排队 ---------------- */

function TopicsTab({ doc, patch, goCreate }: TabProps & { goCreate: () => void }) {
  const [manual, setManual] = useState("");
  const ai = useAi();

  const suggest = async () => {
    const out = await ai.run("排选题", () =>
      api.suggestTopics({
        profile: doc.profile,
        existingTitles: doc.topics.map((t) => t.title),
      }));
    if (out) {
      patch((d) => {
        const seen = new Set(d.topics.map((t) => t.title.trim()));
        const fresh = out.topics
          .filter((t) => !seen.has(t.title.trim()))
          .map((t) => ({
            id: uid(), title: t.title, reason: t.reason, effort: t.effort,
            faceNeeded: t.faceNeeded, status: "queued" as const, createdAt: today(),
          }));
        return { ...d, topics: [...d.topics, ...fresh] };
      });
    }
  };

  const addManual = () => {
    const title = manual.trim();
    if (!title) return;
    if (doc.topics.some((t) => t.title.trim() === title)) {
      ai.setError("这个选题已经在队列里了，不重复添加。");
      return;
    }
    patch((d) => ({
      ...d,
      topics: [...d.topics, {
        id: uid(), title, reason: "自己想的", effort: "",
        faceNeeded: false, status: "queued" as const, createdAt: today(),
      }],
    }));
    setManual("");
  };

  const statusLabel = { queued: "待做", doing: "在做", published: "已发" } as const;

  return (
    <section className="card">
      <h2>选题排队</h2>
      <p className="hint">
        AI 会按你的档案、技能和露脸偏好排 5 条做得出来的选题；也可以自己加。
        挑一条去创作工坊把标题填进「一句话主题」即可。
      </p>
      <div className="row" style={{ marginTop: 0 }}>
        <button className="btn" disabled={!!ai.busy} onClick={suggest}>
          {ai.busy ? "排选题中…" : "AI 按档案排 5 条"}
        </button>
        <button className="btn ghost" onClick={goCreate}>去创作工坊</button>
      </div>
      <AiError error={ai.error} />
      <div className="row">
        <input type="text" value={manual} placeholder="自己加一条选题…"
          style={{ flex: 1, minWidth: 200 }}
          onChange={(e) => setManual(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") addManual(); }} />
        <button className="btn secondary" onClick={addManual}>添加</button>
      </div>
      <div style={{ marginTop: 14 }}>
        {doc.topics.length === 0 && <p className="empty">队列是空的，先让 AI 排 5 条，或自己加一条。</p>}
        {doc.topics.map((t) => (
          <div className="list-item" key={t.id}>
            <div className="title">{t.title}</div>
            <div className="meta">
              <span className="badge">{statusLabel[t.status]}</span>
              {t.effort && <span className="badge">预计 {t.effort}</span>}
              <span className="badge">{t.faceNeeded ? "需要露脸" : "不露脸可做"}</span>
            </div>
            {t.reason && <div className="meta">{t.reason}</div>}
            <div className="row">
              {(Object.keys(statusLabel) as (keyof typeof statusLabel)[]).map((s) => (
                <button key={s} className={`btn ${t.status === s ? "" : "ghost"}`}
                  onClick={() => patch((d) => ({
                    ...d,
                    topics: d.topics.map((x) => (x.id === t.id ? { ...x, status: s } : x)),
                  }))}>
                  {statusLabel[s]}
                </button>
              ))}
              <button className="btn ghost" onClick={() =>
                patch((d) => ({ ...d, topics: d.topics.filter((x) => x.id !== t.id) }))}>
                删除
              </button>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

/* ---------------- 封面分镜 ---------------- */

function CoverTab({ doc, patch }: TabProps) {
  const [topic, setTopic] = useState("");
  const [draftId, setDraftId] = useState("");
  const [result, setResult] = useState<{ coverPrompt: string; storyboard: string } | null>(null);
  const ai = useAi();

  const chosen = doc.drafts.find((d) => d.id === draftId);
  const effectiveTopic = topic.trim() || chosen?.topic || "";
  const draftText = chosen
    ? (chosen.platformDrafts.douyin || chosen.outline || "")
    : "";

  const generate = async () => {
    const out = await ai.run("封面分镜", () =>
      api.coverAndStoryboard({ topic: effectiveTopic, draft: draftText, profile: doc.profile }));
    if (out) {
      setResult(out);
      if (chosen) {
        patch((d) => ({
          ...d,
          drafts: d.drafts.map((x) => (x.id === chosen.id
            ? { ...x, coverPrompt: out.coverPrompt, storyboard: out.storyboard, updatedAt: today() }
            : x)),
        }));
      }
    }
  };

  const shown = result ?? (chosen && (chosen.coverPrompt || chosen.storyboard)
    ? { coverPrompt: chosen.coverPrompt, storyboard: chosen.storyboard }
    : null);

  return (
    <section className="card">
      <h2>封面提示词 + 分镜</h2>
      <p className="hint">
        选一篇已有稿件，或直接填主题，生成封面图提示词（可复制去生图工具）和手机能拍的分镜表。
        选了稿件时结果会存回那篇稿子。
      </p>
      <div className="grid">
        <label className="field"><span>已有稿件（可选）</span>
          <select value={draftId} onChange={(e) => { setDraftId(e.target.value); setResult(null); }}>
            <option value="">不选，自己填主题</option>
            {doc.drafts.map((d) => (
              <option key={d.id} value={d.id}>{d.topic || "未命名稿件"}</option>
            ))}
          </select>
        </label>
        <label className="field"><span>主题</span>
          <input type="text" value={topic} placeholder={chosen?.topic || "例：第一次自己做红烧肉"}
            onChange={(e) => setTopic(e.target.value)} />
        </label>
      </div>
      <div className="row">
        <button className="btn" disabled={!effectiveTopic || !!ai.busy} onClick={generate}>
          {ai.busy ? "生成中…" : "生成封面提示词和分镜"}
        </button>
      </div>
      <AiError error={ai.error} />
      {shown && (
        <>
          <h3>封面提示词</h3>
          <div className="output">{shown.coverPrompt}</div>
          <h3>分镜表</h3>
          <div className="output">{shown.storyboard}</div>
        </>
      )}
    </section>
  );
}
