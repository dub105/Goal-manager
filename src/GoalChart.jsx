import React, { useState, useEffect, useCallback, useMemo } from "react";
import {
  ChevronDown,
  ChevronRight,
  Plus,
  Trash2,
  Check,
  Circle,
  Activity,
  X,
  Pencil,
} from "lucide-react";

/* ---------------------------------------------------------
   Goal Chart — hierarchical goal tracker
   Long-term goal > Mid-term goal > Short-term goal > Task
   Visual language: a lab/vitals chart — monospace data,
   hairline rules, a status "pulse" line per goal built from
   mid-term completion, and pace coloring (ahead / on-pace /
   behind) based on time-elapsed vs. progress made.
--------------------------------------------------------- */

const STORAGE_KEY = "goal-chart:goals";

const uid = () => Math.random().toString(36).slice(2, 10);
const todayISO = () => new Date().toISOString().slice(0, 10);

function daysBetween(a, b) {
  const MS = 1000 * 60 * 60 * 24;
  return Math.round((new Date(b) - new Date(a)) / MS);
}

function paceStatus(createdAt, deadline, progress) {
  // progress: 0-100
  if (!deadline) return "neutral";
  const total = daysBetween(createdAt, deadline);
  const elapsed = daysBetween(createdAt, todayISO());
  if (total <= 0) return progress >= 100 ? "ahead" : "behind";
  const expected = Math.min(100, Math.max(0, (elapsed / total) * 100));
  const delta = progress - expected;
  if (progress >= 100) return "done";
  if (delta >= -5) return "ahead";
  if (delta >= -20) return "onpace";
  return "behind";
}

const STATUS_COLOR = {
  done: "#4FD1C5",
  ahead: "#4FD1C5",
  onpace: "#F2B84B",
  behind: "#E4572E",
  neutral: "#5B6B82",
};

const STATUS_LABEL = {
  done: "達成",
  ahead: "順調",
  onpace: "要注意",
  behind: "遅れ",
  neutral: "—",
};

function taskProgress(tasks) {
  if (!tasks || tasks.length === 0) return 0;
  const done = tasks.filter((t) => t.done).length;
  return Math.round((done / tasks.length) * 100);
}

function shortGoalProgress(shortGoal) {
  if (shortGoal.tasks && shortGoal.tasks.length > 0) return taskProgress(shortGoal.tasks);
  return shortGoal.done ? 100 : 0;
}

function milestoneProgress(milestone) {
  const items = milestone.tasks || [];
  if (items.length === 0) return 0;
  const sum = items.reduce((acc, sg) => acc + shortGoalProgress(sg), 0);
  return Math.round(sum / items.length);
}

function goalProgress(goal) {
  if (!goal.milestones || goal.milestones.length === 0) return 0;
  const sum = goal.milestones.reduce((acc, m) => acc + milestoneProgress(m), 0);
  return Math.round(sum / goal.milestones.length);
}

function daysLabel(deadline) {
  if (!deadline) return null;
  const d = daysBetween(todayISO(), deadline);
  if (d < 0) return { text: `${Math.abs(d)}日超過`, urgent: true };
  if (d === 0) return { text: "本日締切", urgent: true };
  return { text: `残り${d}日`, urgent: d <= 3 };
}

/* ---------------- Small UI atoms ---------------- */

function ProgressBar({ value, color }) {
  return (
    <div
      style={{
        height: 6,
        borderRadius: 3,
        background: "#1C2536",
        overflow: "hidden",
        position: "relative",
      }}
    >
      <div
        style={{
          width: `${value}%`,
          height: "100%",
          background: color,
          transition: "width 300ms ease",
        }}
      />
    </div>
  );
}

function StatusChip({ status }) {
  const color = STATUS_COLOR[status];
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 5,
        fontSize: 11,
        fontFamily: "'JetBrains Mono', monospace",
        letterSpacing: 0.4,
        color,
        border: `1px solid ${color}55`,
        borderRadius: 999,
        padding: "2px 8px",
        background: `${color}14`,
        whiteSpace: "nowrap",
      }}
    >
      <span
        style={{
          width: 6,
          height: 6,
          borderRadius: "50%",
          background: color,
          boxShadow: status === "behind" ? `0 0 6px ${color}` : "none",
        }}
      />
      {STATUS_LABEL[status]}
    </span>
  );
}

// "Pulse line" — a small svg strip encoding milestone completion as an ECG-like trace
function PulseStrip({ milestones }) {
  const n = milestones.length;
  if (n === 0) {
    return (
      <svg width="100%" height="28" viewBox="0 0 100 28" preserveAspectRatio="none">
        <line x1="0" y1="14" x2="100" y2="14" stroke="#2A3446" strokeWidth="1" strokeDasharray="2 3" />
      </svg>
    );
  }
  const step = 100 / (n + 1);
  const points = milestones.map((m, i) => {
    const x = step * (i + 1);
    const p = milestoneProgress(m);
    const spike = p >= 100 ? 10 : p > 0 ? 5 : 0;
    return { x, y: 14 - spike, p };
  });
  let path = `M0,14`;
  points.forEach((pt, i) => {
    const prev = i === 0 ? { x: 0, y: 14 } : points[i - 1];
    const midX = (prev.x + pt.x) / 2;
    path += ` L${midX - 4},14 L${midX},${pt.y} L${midX + 4},14 L${pt.x},14`;
  });
  path += ` L100,14`;

  return (
    <svg width="100%" height="28" viewBox="0 0 100 28" preserveAspectRatio="none">
      <path d={path} fill="none" stroke="#3A4658" strokeWidth="1" />
      {points.map((pt, i) => (
        <circle
          key={i}
          cx={pt.x}
          cy={14}
          r={2.4}
          fill={pt.p >= 100 ? "#4FD1C5" : pt.p > 0 ? "#F2B84B" : "#3A4658"}
        />
      ))}
    </svg>
  );
}

/* ---------------- Inline add/edit row ---------------- */

function InlineForm({ placeholder, dateEnabled = true, onSubmit, onCancel, initial }) {
  const [title, setTitle] = useState(initial?.title || "");
  const [deadline, setDeadline] = useState(initial?.deadline || "");

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 8,
        padding: 10,
        background: "#0F1723",
        border: "1px solid #24304480",
        borderRadius: 8,
      }}
    >
      <input
        autoFocus
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder={placeholder}
        style={{
          background: "transparent",
          border: "none",
          borderBottom: "1px solid #2A3446",
          color: "#E7ECF3",
          fontSize: 14,
          padding: "6px 2px",
          outline: "none",
          fontFamily: "inherit",
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" && title.trim()) onSubmit({ title: title.trim(), deadline });
          if (e.key === "Escape") onCancel();
        }}
      />
      <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
        {dateEnabled && (
          <input
            type="date"
            value={deadline}
            onChange={(e) => setDeadline(e.target.value)}
            style={{
              background: "#131B2C",
              border: "1px solid #2A3446",
              color: "#9AA8BD",
              fontSize: 12,
              borderRadius: 6,
              padding: "4px 6px",
              fontFamily: "'JetBrains Mono', monospace",
              colorScheme: "dark",
            }}
          />
        )}
        <div style={{ flex: 1 }} />
        <button
          onClick={onCancel}
          style={{
            background: "none",
            border: "none",
            color: "#7C8A9E",
            fontSize: 12,
            cursor: "pointer",
            padding: "4px 8px",
          }}
        >
          取消
        </button>
        <button
          onClick={() => title.trim() && onSubmit({ title: title.trim(), deadline })}
          disabled={!title.trim()}
          style={{
            background: title.trim() ? "#4FD1C5" : "#243044",
            color: title.trim() ? "#08131A" : "#5B6B82",
            border: "none",
            borderRadius: 6,
            fontSize: 12,
            fontWeight: 600,
            padding: "5px 12px",
            cursor: title.trim() ? "pointer" : "default",
          }}
        >
          追加
        </button>
      </div>
    </div>
  );
}

/* ---------------- Short-term goal block (with its own leaf tasks) ---------------- */

function ShortGoalBlock({ shortGoal, onUpdate, onDelete }) {
  const [open, setOpen] = useState(false);
  const [addingLeaf, setAddingLeaf] = useState(false);
  const hasSub = (shortGoal.tasks || []).length > 0;
  const progress = shortGoalProgress(shortGoal);
  const status = paceStatus(shortGoal.createdAt, shortGoal.deadline, progress);
  const dLabel = daysLabel(shortGoal.deadline);
  const isDone = hasSub ? progress >= 100 : !!shortGoal.done;

  const toggleDone = () => {
    if (hasSub) {
      const allDone = shortGoal.tasks.every((t) => t.done);
      onUpdate({ ...shortGoal, tasks: shortGoal.tasks.map((t) => ({ ...t, done: !allDone })) });
    } else {
      onUpdate({ ...shortGoal, done: !shortGoal.done });
    }
  };

  const addLeaf = (title) => {
    onUpdate({ ...shortGoal, tasks: [...(shortGoal.tasks || []), { id: uid(), title, done: false }] });
    setAddingLeaf(false);
  };

  const toggleLeaf = (id) => {
    onUpdate({
      ...shortGoal,
      tasks: shortGoal.tasks.map((t) => (t.id === id ? { ...t, done: !t.done } : t)),
    });
  };

  const deleteLeaf = (id) => {
    onUpdate({ ...shortGoal, tasks: shortGoal.tasks.filter((t) => t.id !== id) });
  };

  return (
    <div style={{ marginBottom: 2 }}>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          padding: "6px 2px",
          borderBottom: "1px solid #1A2333",
        }}
      >
        <button
          onClick={() => setOpen(!open)}
          style={{ background: "none", border: "none", cursor: "pointer", color: "#5B6B82", display: "flex", padding: 0 }}
          aria-label={open ? "折りたたむ" : "展開する"}
        >
          {open ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
        </button>
        <button
          onClick={toggleDone}
          style={{
            background: "none",
            border: "none",
            cursor: "pointer",
            padding: 0,
            color: isDone ? "#4FD1C5" : "#3A4658",
            display: "flex",
          }}
          aria-label={isDone ? "完了済み" : "未完了"}
        >
          {isDone ? <Check size={15} /> : <Circle size={15} />}
        </button>
        <span
          style={{
            flex: 1,
            fontSize: 13.5,
            color: isDone ? "#5B6B82" : "#DCE3EE",
            textDecoration: isDone ? "line-through" : "none",
          }}
        >
          {shortGoal.title}
        </span>
        {hasSub && (
          <span style={{ fontSize: 10, fontFamily: "'JetBrains Mono', monospace", color: "#7C8A9E" }}>
            {progress}%
          </span>
        )}
        {dLabel && !isDone && (
          <span
            style={{
              fontSize: 10,
              fontFamily: "'JetBrains Mono', monospace",
              color: dLabel.urgent ? "#E4572E" : "#5B6B82",
              whiteSpace: "nowrap",
            }}
          >
            {dLabel.text}
          </span>
        )}
        <button
          onClick={onDelete}
          style={{ background: "none", border: "none", color: "#3A4658", cursor: "pointer", display: "flex" }}
          aria-label="短期目標を削除"
        >
          <Trash2 size={13} />
        </button>
      </div>

      {open && (
        <div style={{ marginLeft: 21, marginTop: 4, marginBottom: 6 }}>
          {hasSub && (
            <div style={{ marginBottom: 6 }}>
              <ProgressBar value={progress} color={STATUS_COLOR[status]} />
            </div>
          )}
          {(shortGoal.tasks || []).map((t) => (
            <div key={t.id} style={{ display: "flex", alignItems: "center", gap: 8, padding: "4px 2px" }}>
              <button
                onClick={() => toggleLeaf(t.id)}
                style={{
                  background: "none",
                  border: "none",
                  cursor: "pointer",
                  padding: 0,
                  color: t.done ? "#4FD1C5" : "#3A4658",
                  display: "flex",
                }}
                aria-label={t.done ? "完了済み" : "未完了"}
              >
                {t.done ? <Check size={13} /> : <Circle size={13} />}
              </button>
              <span
                style={{
                  flex: 1,
                  fontSize: 12.5,
                  color: t.done ? "#5B6B82" : "#B9C3D4",
                  textDecoration: t.done ? "line-through" : "none",
                }}
              >
                {t.title}
              </span>
              <button
                onClick={() => deleteLeaf(t.id)}
                style={{ background: "none", border: "none", color: "#3A4658", cursor: "pointer", display: "flex" }}
                aria-label="タスクを削除"
              >
                <Trash2 size={12} />
              </button>
            </div>
          ))}
          {addingLeaf ? (
            <div style={{ marginTop: 6 }}>
              <InlineForm
                placeholder="タスク名"
                dateEnabled={false}
                onSubmit={({ title }) => addLeaf(title)}
                onCancel={() => setAddingLeaf(false)}
              />
            </div>
          ) : (
            <button
              onClick={() => setAddingLeaf(true)}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 6,
                background: "none",
                border: "none",
                color: "#5B8FD6",
                fontSize: 12,
                cursor: "pointer",
                padding: "5px 2px",
              }}
            >
              <Plus size={12} /> タスクを追加
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/* ---------------- Milestone block ---------------- */

function MilestoneBlock({ milestone, onUpdate, onDelete }) {
  const [open, setOpen] = useState(true);
  const [addingTask, setAddingTask] = useState(false);
  const progress = milestoneProgress(milestone);
  const status = paceStatus(milestone.createdAt, milestone.deadline, progress);
  const dLabel = daysLabel(milestone.deadline);

  const addTask = (title, deadline) => {
    onUpdate({
      ...milestone,
      tasks: [
        ...(milestone.tasks || []),
        { id: uid(), title, deadline, createdAt: todayISO(), done: false, tasks: [] },
      ],
    });
    setAddingTask(false);
  };

  const updateTask = (updated) => {
    onUpdate({
      ...milestone,
      tasks: milestone.tasks.map((t) => (t.id === updated.id ? updated : t)),
    });
  };

  const deleteTask = (id) => {
    onUpdate({ ...milestone, tasks: milestone.tasks.filter((t) => t.id !== id) });
  };

  return (
    <div
      style={{
        borderLeft: `2px solid ${STATUS_COLOR[status]}55`,
        paddingLeft: 12,
        marginBottom: 10,
      }}
    >
      <div
        style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer" }}
        onClick={() => setOpen(!open)}
      >
        {open ? <ChevronDown size={14} color="#7C8A9E" /> : <ChevronRight size={14} color="#7C8A9E" />}
        <span style={{ fontSize: 13.5, color: "#E7ECF3", fontWeight: 500, flex: 1 }}>
          {milestone.title}
        </span>
        <span style={{ fontSize: 11, fontFamily: "'JetBrains Mono', monospace", color: "#7C8A9E" }}>
          {progress}%
        </span>
        <StatusChip status={status} />
        {dLabel && (
          <span
            style={{
              fontSize: 10.5,
              fontFamily: "'JetBrains Mono', monospace",
              color: dLabel.urgent ? "#E4572E" : "#5B6B82",
            }}
          >
            {dLabel.text}
          </span>
        )}
        <button
          onClick={(e) => {
            e.stopPropagation();
            onDelete();
          }}
          style={{ background: "none", border: "none", color: "#3A4658", cursor: "pointer", display: "flex" }}
          aria-label="中期目標を削除"
        >
          <Trash2 size={13} />
        </button>
      </div>

      {open && (
        <div style={{ marginTop: 8, marginLeft: 22 }}>
          <ProgressBar value={progress} color={STATUS_COLOR[status]} />
          <div style={{ marginTop: 8 }}>
            {(milestone.tasks || []).map((t) => (
              <ShortGoalBlock
                key={t.id}
                shortGoal={t}
                onUpdate={updateTask}
                onDelete={() => deleteTask(t.id)}
              />
            ))}
          </div>
          {addingTask ? (
            <div style={{ marginTop: 8 }}>
              <InlineForm
                placeholder="短期目標名（例：Robertsonian転座を説明できる）"
                dateEnabled={true}
                onSubmit={({ title, deadline }) => addTask(title, deadline)}
                onCancel={() => setAddingTask(false)}
              />
            </div>
          ) : (
            <button
              onClick={() => setAddingTask(true)}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 6,
                background: "none",
                border: "none",
                color: "#5B8FD6",
                fontSize: 12.5,
                cursor: "pointer",
                padding: "6px 2px",
              }}
            >
              <Plus size={13} /> 短期目標を追加
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/* ---------------- Goal card ---------------- */

function GoalCard({ goal, onUpdate, onDelete }) {
  const [open, setOpen] = useState(true);
  const [addingMilestone, setAddingMilestone] = useState(false);
  const progress = goalProgress(goal);
  const status = paceStatus(goal.createdAt, goal.deadline, progress);
  const dLabel = daysLabel(goal.deadline);

  const addMilestone = ({ title, deadline }) => {
    onUpdate({
      ...goal,
      milestones: [
        ...(goal.milestones || []),
        { id: uid(), title, deadline, createdAt: todayISO(), tasks: [] },
      ],
    });
    setAddingMilestone(false);
  };

  const updateMilestone = (updated) => {
    onUpdate({
      ...goal,
      milestones: goal.milestones.map((m) => (m.id === updated.id ? updated : m)),
    });
  };

  const deleteMilestone = (id) => {
    onUpdate({ ...goal, milestones: goal.milestones.filter((m) => m.id !== id) });
  };

  return (
    <div
      style={{
        background: "#131B2C",
        border: `1px solid ${STATUS_COLOR[status]}33`,
        borderRadius: 12,
        padding: 16,
        marginBottom: 14,
      }}
    >
      <div style={{ display: "flex", alignItems: "flex-start", gap: 10 }}>
        <button
          onClick={() => setOpen(!open)}
          style={{ background: "none", border: "none", cursor: "pointer", color: "#7C8A9E", marginTop: 2 }}
          aria-label={open ? "折りたたむ" : "展開する"}
        >
          {open ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
        </button>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <h3
              style={{
                margin: 0,
                fontSize: 16,
                fontWeight: 700,
                color: "#F3F6FA",
                fontFamily: "'Space Grotesk', sans-serif",
              }}
            >
              {goal.title}
            </h3>
            <StatusChip status={status} />
          </div>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              marginTop: 4,
              fontSize: 11.5,
              fontFamily: "'JetBrains Mono', monospace",
              color: "#7C8A9E",
            }}
          >
            <span>{progress}% 完了</span>
            {dLabel && (
              <span style={{ color: dLabel.urgent ? "#E4572E" : "#7C8A9E" }}>{dLabel.text}</span>
            )}
            {goal.deadline && <span>締切 {goal.deadline}</span>}
          </div>
        </div>
        <button
          onClick={onDelete}
          style={{ background: "none", border: "none", color: "#3A4658", cursor: "pointer", display: "flex" }}
          aria-label="目標を削除"
        >
          <Trash2 size={15} />
        </button>
      </div>

      <div style={{ marginTop: 10 }}>
        <ProgressBar value={progress} color={STATUS_COLOR[status]} />
      </div>
      <div style={{ marginTop: 6 }}>
        <PulseStrip milestones={goal.milestones || []} />
      </div>

      {open && (
        <div style={{ marginTop: 12 }}>
          {(goal.milestones || []).map((m) => (
            <MilestoneBlock
              key={m.id}
              milestone={m}
              onUpdate={updateMilestone}
              onDelete={() => deleteMilestone(m.id)}
            />
          ))}

          {addingMilestone ? (
            <InlineForm
              placeholder="中期目標名（例：遺伝学 総論を終える）"
              onSubmit={addMilestone}
              onCancel={() => setAddingMilestone(false)}
            />
          ) : (
            <button
              onClick={() => setAddingMilestone(true)}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 6,
                background: "none",
                border: "1px dashed #2A3446",
                borderRadius: 8,
                color: "#9AA8BD",
                fontSize: 12.5,
                cursor: "pointer",
                padding: "7px 10px",
                width: "100%",
                justifyContent: "center",
                marginTop: 4,
              }}
            >
              <Plus size={13} /> 中期目標を追加
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/* ---------------- Root App ---------------- */

export default function GoalChart() {
  const [goals, setGoals] = useState(null); // null = loading
  const [addingGoal, setAddingGoal] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const res = await window.storage.get(STORAGE_KEY, false);
        if (!cancelled) setGoals(res ? JSON.parse(res.value) : []);
      } catch {
        if (!cancelled) setGoals([]);
      }
    };
    load();
    // Re-pull whenever the tab regains focus, so data saved from another
    // device shows up without needing a full page reload.
    const onVisible = () => {
      if (document.visibilityState === "visible") load();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  const persist = useCallback(async (next) => {
    setGoals(next);
    try {
      const res = await window.storage.set(STORAGE_KEY, JSON.stringify(next), false);
      if (!res) setError("保存に失敗しました（もう一度お試しください）");
      else setError(null);
    } catch {
      setError("保存に失敗しました（もう一度お試しください）");
    }
  }, []);

  const addGoal = ({ title, deadline }) => {
    const next = [
      ...(goals || []),
      { id: uid(), title, deadline, createdAt: todayISO(), milestones: [] },
    ];
    persist(next);
    setAddingGoal(false);
  };

  const updateGoal = (updated) => {
    persist(goals.map((g) => (g.id === updated.id ? updated : g)));
  };

  const deleteGoal = (id) => {
    persist(goals.filter((g) => g.id !== id));
  };

  const summary = useMemo(() => {
    if (!goals || goals.length === 0) return null;
    const counts = { ahead: 0, onpace: 0, behind: 0, done: 0, neutral: 0 };
    goals.forEach((g) => {
      const p = goalProgress(g);
      const s = paceStatus(g.createdAt, g.deadline, p);
      counts[s]++;
    });
    return counts;
  }, [goals]);

  return (
    <div
      style={{
        minHeight: "100vh",
        background:
          "radial-gradient(ellipse at top, #10192A 0%, #0A121C 55%, #080D15 100%)",
        color: "#E7ECF3",
        fontFamily: "'Inter', -apple-system, sans-serif",
        padding: "20px 14px 60px",
      }}
    >
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@500;700&family=Inter:wght@400;500;600&family=JetBrains+Mono:wght@400;500&display=swap');
        input[type="date"]::-webkit-calendar-picker-indicator { filter: invert(0.6); cursor: pointer; }
        * { box-sizing: border-box; }
        body { margin: 0; }
      `}</style>

      <header style={{ maxWidth: 640, margin: "0 auto 20px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <Activity size={20} color="#4FD1C5" />
          <h1
            style={{
              margin: 0,
              fontFamily: "'Space Grotesk', sans-serif",
              fontSize: 21,
              fontWeight: 700,
              letterSpacing: 0.2,
            }}
          >
            Goal Chart
          </h1>
        </div>
        <p style={{ margin: "4px 0 0 28px", fontSize: 12.5, color: "#7C8A9E" }}>
          長期目標 → 中期目標 → 短期目標 → タスク。ペースは締切までの残り時間から自動判定。
        </p>

        {summary && (
          <div
            style={{
              display: "flex",
              gap: 14,
              marginTop: 14,
              padding: "10px 14px",
              background: "#0F1723",
              border: "1px solid #1C2536",
              borderRadius: 10,
              fontFamily: "'JetBrains Mono', monospace",
              fontSize: 11.5,
              flexWrap: "wrap",
            }}
          >
            {["ahead", "onpace", "behind", "done"].map((k) =>
              summary[k] > 0 ? (
                <span key={k} style={{ color: STATUS_COLOR[k], display: "flex", alignItems: "center", gap: 5 }}>
                  <span style={{ width: 6, height: 6, borderRadius: "50%", background: STATUS_COLOR[k] }} />
                  {STATUS_LABEL[k]} {summary[k]}
                </span>
              ) : null
            )}
          </div>
        )}
      </header>

      <main style={{ maxWidth: 640, margin: "0 auto" }}>
        {goals === null && (
          <p style={{ color: "#5B6B82", fontSize: 13, textAlign: "center", marginTop: 40 }}>
            読み込み中…
          </p>
        )}

        {goals !== null && goals.length === 0 && !addingGoal && (
          <div
            style={{
              border: "1px dashed #24304480",
              borderRadius: 12,
              padding: "36px 20px",
              textAlign: "center",
              color: "#7C8A9E",
              fontSize: 13.5,
            }}
          >
            まだ目標がありません。最初の長期目標を追加しましょう。
          </div>
        )}

        {goals !== null &&
          goals
            .slice()
            .sort((a, b) => (a.deadline || "9999").localeCompare(b.deadline || "9999"))
            .map((g) => (
              <GoalCard key={g.id} goal={g} onUpdate={updateGoal} onDelete={() => deleteGoal(g.id)} />
            ))}

        {goals !== null && (
          <div style={{ marginTop: 10 }}>
            {addingGoal ? (
              <InlineForm
                placeholder="長期目標名（例：USMLE Step1 自己学習）"
                onSubmit={addGoal}
                onCancel={() => setAddingGoal(false)}
              />
            ) : (
              <button
                onClick={() => setAddingGoal(true)}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 8,
                  width: "100%",
                  background: "#4FD1C5",
                  color: "#08131A",
                  border: "none",
                  borderRadius: 10,
                  fontSize: 14,
                  fontWeight: 700,
                  padding: "12px 14px",
                  cursor: "pointer",
                }}
              >
                <Plus size={16} /> 新しい長期目標を追加
              </button>
            )}
          </div>
        )}

        {error && (
          <p style={{ color: "#E4572E", fontSize: 12, textAlign: "center", marginTop: 12 }}>{error}</p>
        )}
      </main>
    </div>
  );
}
