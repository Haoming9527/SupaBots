"use client";

import { useState } from "react";
import {
  Check, CircleCheck, CircleX, Copy, Download, FileCode2,
  FlaskConical, LoaderCircle, Play, Plus, Sparkles, Square, X,
} from "lucide-react";
import "./results.css";

const INITIAL_CODE = `function canJoin(ids, candidate, limit) {
  return ids.length < limit
}`;

const stage = {
  diagnose: "Diagnosing",
  code: "Editing",
  test: "Testing",
  review: "Reviewing",
};

function Code({ value }) {
  const [copied, setCopied] = useState("");
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied("Copied");
    } catch {
      setCopied("Select code to copy");
    }
    setTimeout(() => setCopied(""), 2300);
  }
  return (
    <>
      <div className="sbw-bar">
        <span><FileCode2 size={15} color="#E1BD7A"/>canJoin.js</span>
        <span>
          <span role="status">{copied}</span>
          <button aria-label="Copy code" title="Copy code" onClick={copy}>
            {copied === "Copied" ? <Check size={15}/> : <Copy size={15}/>}
          </button>
          <a download="canJoin.js" href={"data:text/javascript;charset=utf-8," + encodeURIComponent(value)}
             title="Download canJoin.js" aria-label="Download canJoin.js">
            <Download size={15}/>
          </a>
        </span>
      </div>
      <pre className="sbw-code" aria-label="JavaScript source"><code>
        {value.split("\n").map((line, i) => (
          <span className="sbw-line" key={i}>
            <span className="sbw-num" aria-hidden="true">{i + 1}</span>
            <span>{line.split(/(\b(?:function|export|const|return|let|new|Set|true|false|canJoin|includes|size|length|has)\b)/g).map((part,j) => {
              if (j % 2 === 0) return part;
              const cls = /^(canJoin|includes|has)$/.test(part) ? "fn" :
                /^(Set|true|false|size|length)$/.test(part) ? "prop" : "key";
              return <span key={j} className={"sbw-"+cls}>{part}</span>;
            })}</span>
          </span>
        ))}
      </code></pre>
    </>
  );
}

function Verdict({ value, expected }) {
  const ok = value === expected;
  const Icon = ok ? CircleCheck : CircleX;
  return (
    <span className={ok ? "sbw-good" : "sbw-bad"} title={ok ? "Pass" : "Fail"}>
      <Icon size={14} aria-label={ok ? "Pass" : "Fail"}/>{value ? "Admit" : "Deny"}
    </span>
  );
}

function Report({ result }) {
  const tests = result.cases || [];
  const total = tests.length;
  const count = field => tests.filter(test => test[field] === test.expected).length;
  const passed = total > 0 && total === count("after");
  return (
    <div className="sbw-report">
      <div className="sbw-row sbw-colnames">
        <b>Test case</b>
        <span>Before · {count("before")}/{total}</span>
        <span className={passed ? "sbw-good" : "sbw-bad"}>After · {count("after")}/{total}</span>
      </div>
      {tests.map((test, i) => (
        <div key={i} className="sbw-row">
          <span>{test.name}</span>
          <Verdict value={test.before} expected={test.expected}/>
          <Verdict value={test.after} expected={test.expected}/>
        </div>
      ))}
      <p>{result.summary}</p>
      <small>{result.mode}</small>
    </div>
  );
}

function CaseForm({ extra, onExtra, close, disabled }) {
  const [error, setError] = useState("");
  async function add(e) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const ids = data.get("ids").toUpperCase().trim().split(/[\s,]+/).filter(Boolean);
    const candidate = data.get("candidate").trim().toUpperCase();
    const limit = Number(data.get("limit"));
    if (ids.length > 10 || ![...ids, candidate].every(id => /^[A-Z]$/.test(id))) {
      setError("Use single letters for people, with up to 10 tabs.");
      return;
    }
    try {
      const r = await onExtra({ ids, candidate, limit });
      if (r !== false) close();
    } catch {
      setError("Couldn’t save your case. Please try again.");
    }
  }
  return (
    <form className="sbw-case" onSubmit={add}>
      <div><b>Test another scenario</b>
        <button type="button" aria-label="Close case editor" onClick={close}><X size={16}/></button>
      </div>
      <p>Each letter represents one person. Repeat a letter to open another tab.</p>
      <div className="sbw-fields">
        <label>Open tabs<input name="ids" autoFocus maxLength={32} defaultValue={extra?.ids?.join(", ") ?? "A, A, A"}/></label>
        <label>Joining<input name="candidate" maxLength={1} required defaultValue={extra?.candidate || "B"}/></label>
        <label>Capacity<input name="limit" type="number" min="1" max="10" required defaultValue={extra?.limit || 3}/></label>
        <button className="sbw-primary" disabled={disabled}>Save case</button>
      </div>
      {error && <p role="alert" className="sbw-bad">{error}</p>}
    </form>
  );
}

export default function Results({ result, running, onExtra, extra, isHost, events, onRun, onCancel, onAgentCase, busy }) {
  const [editing, setEditing] = useState(false);
  const [view, setView] = useState("Tests");
  const [requestingCase, setRequestingCase] = useState(false);
  const [caseError, setCaseError] = useState("");
  const latest = events?.at(-1);
  const finished = !!result && !running;
  const caseDisabled = busy || running || requestingCase;

  async function askForCase() {
    setRequestingCase(true);
    setCaseError("");
    try {
      if (await onAgentCase() === false) setCaseError("Couldn’t save the agent’s case. Try again.");
    } catch {
      setCaseError("Couldn’t get a test case from the agent. Try again.");
    } finally {
      setRequestingCase(false);
    }
  }

  return (
    <section className="sbw" aria-label="Coding challenge">
      <div className="sbw-head">
        <div>
          <h2>Room capacity bug</h2>
          <p>A refresh locks you out of a full room. Can your bots fix it?</p>
        </div>
        {isHost ? running ?
          <button className="sbw-stop" onClick={() => onCancel()}><Square size={12} fill="currentColor"/>Stop</button> :
          <button className="sbw-primary" disabled={busy || requestingCase} onClick={() => {setView("Tests");onRun();}}>
            <Play size={13} fill="currentColor"/>{result ? "Run again" : "Run team"}
          </button> :
          <small>{running ? "Team running" : "Host controls runs"}</small>}
      </div>
      {running && <div className="sbw-live" role="status">
        <LoaderCircle size={16}/>
        <span><b>{stage[latest?.step] || "Starting team"}</b> {latest?.body}</span>
      </div>}
      <div className="sbw-box">
        {finished && <div className="sbw-tabs">
          {["Tests","Patch","Original"].map(t =>
            <button key={t} aria-pressed={view === t} onClick={() => setView(t)}>{t}</button>
          )}
        </div>}
        {finished && view === "Tests" ? <Report result={result}/> :
          <Code key={view} value={finished ? (view === "Patch" ? result.after : result.before) : INITIAL_CODE}/>}
      </div>
      {editing && !running ? <CaseForm extra={extra} close={() => setEditing(false)} onExtra={onExtra} disabled={busy}/> :
        <div className="sbw-foot" style={onAgentCase ? { flexWrap: "wrap" } : undefined}>
          <span><FlaskConical size={14}/>{extra ?
            `${running ? "Case" : "Next run"} · [${extra.ids.join(",")}] + ${extra.candidate} · ${extra.limit} seats` :
            "4 test cases"}</span>
          <button disabled={caseDisabled} onClick={() => { setCaseError(""); setEditing(true); }}>
            {!extra && <Plus size={14}/>}{extra ? "Edit case" : "Add test case"}
          </button>
          {onAgentCase && <button disabled={caseDisabled} onClick={askForCase} aria-live="polite">
            {requestingCase ? <><LoaderCircle className="spin" size={14}/> Asking agent…</> :
              <><Sparkles size={14}/> Ask agent for a test case</>}
          </button>}
        </div>}
      {caseError && <p role="alert" className="sbw-bad">{caseError}</p>}
    </section>
  );
}
