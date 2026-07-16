"use client";

import { useState, useEffect } from "react";
import { NegotiationEngine, NegotiationState } from "@/core/engine";
import { evaluateNegotiation, EvalResult, generatePlaybookUpdate } from "@/core/eval";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from "recharts";
import { User, Bot, Play, FastForward, FileText, CheckCircle, XCircle } from "lucide-react";

export default function Dashboard() {
  const [engine, setEngine] = useState<NegotiationEngine | null>(null);
  const [state, setState] = useState<NegotiationState | null>(null);
  const [playbook, setPlaybook] = useState<string>("Loading playbook...");
  const [evalHistory, setEvalHistory] = useState<(EvalResult & { run: number })[]>([]);
  const [isRunning, setIsRunning] = useState(false);

  // Initialize
  useEffect(() => {
    fetch("/api/playbook")
      .then(res => res.json())
      .then(data => {
        setPlaybook(data.playbook);
        const newEngine = new NegotiationEngine(data.playbook);
        setEngine(newEngine);
        setState(newEngine.state);
      })
      .catch(err => {
        console.error(err);
        const fb = "# Negotiation Playbook\n\nNo insights yet.";
        setPlaybook(fb);
        const newEngine = new NegotiationEngine(fb);
        setEngine(newEngine);
        setState(newEngine.state);
      });
  }, []);

  const handleNextStep = async () => {
    if (!engine || state?.status !== "IN_PROGRESS") return;
    setIsRunning(true);
    const newState = await engine.runStep();
    setState({ ...newState, transcript: [...newState.transcript] });
    
    if (newState.status !== "IN_PROGRESS") {
      await handleNegotiationEnd(newState, engine);
    }
    setIsRunning(false);
  };

  const handleAutoRun = async () => {
    if (!engine || state?.status !== "IN_PROGRESS") return;
    setIsRunning(true);
    let currState = state;
    while (currState.status === "IN_PROGRESS") {
      currState = await engine.runStep();
      setState({ ...currState, transcript: [...currState.transcript] });
      await new Promise(r => setTimeout(r, 500)); // Visual delay
    }
    await handleNegotiationEnd(currState, engine);
    setIsRunning(false);
  };

  const handleNegotiationEnd = async (finalState: NegotiationState, currEngine: NegotiationEngine) => {
    const result = evaluateNegotiation(finalState);
    const newHistory = [...evalHistory, { ...result, run: evalHistory.length + 1 }];
    setEvalHistory(newHistory);

    // Reflect and update playbook
    try {
      const updatedPlaybook = await generatePlaybookUpdate(finalState, result, currEngine.playbook);
      await fetch("/api/playbook", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ playbook: updatedPlaybook })
      });
      setPlaybook(updatedPlaybook);
    } catch (e) {
      console.warn("Playbook generation failed (API keys likely missing):", e);
    }
  };

  const handleNewNegotiation = () => {
    const newEngine = new NegotiationEngine(playbook);
    setEngine(newEngine);
    setState(newEngine.state);
  };

  if (!state) return null;

  return (
    <div className="min-h-screen bg-neutral-950 text-neutral-200 p-6 font-sans">
      <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* Header */}
        <div className="lg:col-span-12 flex items-center justify-between bg-neutral-900 p-4 rounded-2xl border border-neutral-800 shadow-xl">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-indigo-500 rounded-lg flex items-center justify-center">
              <Bot className="text-white" />
            </div>
            <div>
              <h1 className="text-xl font-semibold text-white tracking-tight">Autonomous Negotiation Agent</h1>
              <p className="text-sm text-neutral-400">Flagship Demo - Buyer Agent vs Rule-Based Counterparty</p>
            </div>
          </div>
          <div className="flex gap-3">
            {state.status === "IN_PROGRESS" ? (
              <>
                <button 
                  onClick={handleNextStep} 
                  disabled={isRunning}
                  className="px-4 py-2 bg-neutral-800 hover:bg-neutral-700 text-white rounded-lg flex items-center gap-2 transition-colors disabled:opacity-50"
                >
                  <Play size={16} /> Step
                </button>
                <button 
                  onClick={handleAutoRun} 
                  disabled={isRunning}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg flex items-center gap-2 transition-colors disabled:opacity-50 shadow-lg shadow-indigo-500/20"
                >
                  <FastForward size={16} /> Auto-Run
                </button>
              </>
            ) : (
              <button 
                onClick={handleNewNegotiation} 
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg flex items-center gap-2 transition-colors shadow-lg shadow-emerald-500/20"
              >
                New Negotiation
              </button>
            )}
          </div>
        </div>

        {/* Transcript Panel */}
        <div className="lg:col-span-8 flex flex-col gap-6">
          <div className="bg-neutral-900 rounded-2xl border border-neutral-800 flex flex-col h-[600px] overflow-hidden shadow-xl">
            <div className="p-4 border-b border-neutral-800 flex justify-between items-center bg-neutral-900/50">
              <h2 className="font-semibold text-white flex items-center gap-2">
                <FileText size={18} className="text-indigo-400"/> Live Transcript
              </h2>
              <div className="text-sm">
                Round <span className="text-indigo-400 font-mono">{state.currentRound}</span> / {state.maxRounds}
              </div>
            </div>
            
            <div className="flex-1 overflow-y-auto p-6 space-y-6 scroll-smooth">
              {state.transcript.length === 0 ? (
                <div className="h-full flex items-center justify-center text-neutral-500">
                  Negotiation hasn't started yet.
                </div>
              ) : (
                state.transcript.map((msg, idx) => (
                  <div key={idx} className={`flex gap-4 ${msg.role === "BUYER" ? "flex-row-reverse" : ""}`}>
                    <div className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                      msg.role === "BUYER" ? "bg-indigo-500" : "bg-neutral-700"
                    }`}>
                      {msg.role === "BUYER" ? <User size={16} className="text-white"/> : <Bot size={16} className="text-white"/>}
                    </div>
                    <div className={`flex flex-col gap-1 max-w-[70%] ${msg.role === "BUYER" ? "items-end" : "items-start"}`}>
                      <div className="text-xs text-neutral-400 font-medium">
                        {msg.role === "BUYER" ? "LLM Buyer Agent" : "Rule-Based Seller"}
                      </div>
                      <div className={`p-4 rounded-2xl ${
                        msg.role === "BUYER" 
                          ? "bg-indigo-600 text-white rounded-tr-none shadow-lg shadow-indigo-900/20" 
                          : "bg-neutral-800 text-neutral-200 rounded-tl-none"
                      }`}>
                        <p className="text-sm leading-relaxed">{msg.content}</p>
                        {msg.offer && (
                          <div className={`mt-3 p-3 rounded-xl text-xs font-mono grid grid-cols-2 gap-2 ${
                            msg.role === "BUYER" ? "bg-indigo-700/50" : "bg-neutral-900"
                          }`}>
                            {Object.entries(msg.offer).map(([k, v]) => (
                              <div key={k} className="flex flex-col">
                                <span className="opacity-70 text-[10px] uppercase tracking-wider">{k}</span>
                                <span>{v}</span>
                              </div>
                            ))}
                          </div>
                        )}
                        {msg.action !== "PROPOSE" && (
                          <div className={`mt-3 flex items-center gap-2 text-xs font-medium px-3 py-1.5 rounded-full w-fit ${
                            msg.action === "ACCEPT" ? "bg-emerald-500/20 text-emerald-300" : "bg-rose-500/20 text-rose-300"
                          }`}>
                            {msg.action === "ACCEPT" ? <CheckCircle size={14}/> : <XCircle size={14}/>}
                            {msg.action}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                ))
              )}
              {isRunning && (
                <div className={`flex gap-4 ${state.transcript[state.transcript.length - 1]?.role === "SELLER" ? "flex-row-reverse" : ""}`}>
                  <div className="w-8 h-8 rounded-full bg-neutral-800 animate-pulse" />
                  <div className="bg-neutral-800/50 px-4 py-3 rounded-2xl rounded-tr-none animate-pulse w-32 h-10" />
                </div>
              )}
            </div>
            
            {state.status !== "IN_PROGRESS" && (
              <div className="p-4 bg-neutral-900 border-t border-neutral-800 flex flex-col items-center justify-center">
                <div className={`text-sm font-medium px-4 py-2 rounded-full ${
                  state.status === "AGREEMENT_REACHED" ? "bg-emerald-500/20 text-emerald-400" : "bg-rose-500/20 text-rose-400"
                }`}>
                  {state.status === "AGREEMENT_REACHED" ? "Agreement Reached" : "Negotiation Failed (Walk-away / Timeout)"}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Sidebar */}
        <div className="lg:col-span-4 flex flex-col gap-6">
          
          {/* Chart Panel */}
          <div className="bg-neutral-900 p-5 rounded-2xl border border-neutral-800 shadow-xl">
            <h2 className="font-semibold text-white mb-4 flex items-center gap-2">
              Value Captured vs. Nash Baseline
            </h2>
            <div className="h-48 w-full">
              {evalHistory.length === 0 ? (
                <div className="h-full flex items-center justify-center text-sm text-neutral-500">
                  Complete a run to see metrics.
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={evalHistory}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#262626" />
                    <XAxis dataKey="run" stroke="#737373" fontSize={12} tickLine={false} />
                    <YAxis stroke="#737373" fontSize={12} tickLine={false} domain={[0, 1]} />
                    <Tooltip 
                      contentStyle={{ backgroundColor: '#171717', border: '1px solid #262626', borderRadius: '8px' }}
                      itemStyle={{ fontSize: '12px' }}
                    />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Line type="monotone" name="Buyer Captured" dataKey="buyerValueCaptured" stroke="#6366f1" strokeWidth={2} dot={{ r: 4, fill: '#6366f1' }} />
                    <Line type="monotone" name="Nash Baseline" dataKey="nashBaseline" stroke="#10b981" strokeWidth={2} strokeDasharray="5 5" dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>

          {/* Playbook Panel */}
          <div className="bg-neutral-900 p-5 rounded-2xl border border-neutral-800 flex-1 flex flex-col shadow-xl">
            <h2 className="font-semibold text-white mb-4">Self-Reflective Playbook</h2>
            <div className="bg-neutral-950 p-4 rounded-xl border border-neutral-800 flex-1 overflow-y-auto">
              <pre className="text-xs text-neutral-300 font-mono whitespace-pre-wrap leading-relaxed">
                {playbook}
              </pre>
            </div>
          </div>
          
        </div>
      </div>
    </div>
  );
}
