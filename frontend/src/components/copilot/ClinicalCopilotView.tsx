import React, { useState, useRef, useEffect } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import { api, ragApi, getApiErrorMessage } from '@/lib/api';
import type { RagQueryResponse } from '@/types/rag';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Sparkles,
  ShieldCheck,
  Building2,
  RotateCcw,
  Send,
  User,
  ArrowLeft,
  Loader2,
  Stethoscope,
  Pill,
  Clock,
  AlertCircle
} from 'lucide-react';

interface ClinicalCopilotViewProps {
  patientId: string;
  patientName?: string;
  onBackToTimeline?: () => void;
}

interface ChatMessage {
  id: string;
  sender: 'user' | 'assistant';
  content: string;
  timestamp: string;
  citations?: string[];
  latencyMs?: number;
}

const SUGGESTED_QUERIES = [
  'Summarize active cardiovascular diagnoses & medications',
  'Review past emergency visits, fractures, or trauma',
  'Any documented drug allergies or adverse reactions?',
  'What preventive wellness exams are on record?',
];

export const ClinicalCopilotView: React.FC<ClinicalCopilotViewProps> = ({
  patientId,
  patientName = 'Patient',
  onBackToTimeline,
}) => {
  const [inputText, setInputText] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // 1. Fetch Patient Profile Details
  const { data: patientProfile } = useQuery({
    queryKey: ['patient-profile', patientId],
    queryFn: async () => {
      const res = await api.get(`/patients/${patientId}`);
      return res.data.data;
    },
    enabled: !!patientId,
  });

  const displayName = patientProfile 
    ? `${patientProfile.firstName} ${patientProfile.lastName}` 
    : patientName;

  // 2. Chat messages state
  const [messages, setMessages] = useState<ChatMessage[]>(() => [
    {
      id: 'welcome',
      sender: 'assistant',
      content: `Hello. I am connected to **${displayName}**'s longitudinal medical records under your authorized facility jurisdiction.

You can ask me questions regarding:
• Diagnosed clinical conditions & cardiology history
• Current active medications & dosages
• Historical emergency visits, trauma, or hospital admissions
• Documented allergies and care plans

All clinical answers are strictly synthesized from authorized custodial records and automatically cited.`,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    },
  ]);

  // Scroll to bottom on new message
  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  // 3. Mutation to Execute Grounded RAG Query with Gemini
  const {
    mutate: executeQuery,
    isPending: isQuerying,
    error: queryError,
  } = useMutation({
    mutationFn: (params: { patientId: string; query: string }) =>
      ragApi.query(params),
    onSuccess: (data: RagQueryResponse) => {
      const assistantMsg: ChatMessage = {
        id: `assistant-${Date.now()}`,
        sender: 'assistant',
        content: data.answer,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        citations: data.citations,
        latencyMs: data.totalLatencyMs,
      };
      setMessages((prev) => [...prev, assistantMsg]);
    },
    onError: (err) => {
      const errorMsg: ChatMessage = {
        id: `error-${Date.now()}`,
        sender: 'assistant',
        content: `⚠️ Failed to synthesize response: ${getApiErrorMessage(err, 'Unable to query medical records.')}`,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
      setMessages((prev) => [...prev, errorMsg]);
    },
  });

  const handleSendMessage = (textToSend?: string) => {
    const q = (textToSend || inputText).trim();
    if (!q || isQuerying) return;

    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      sender: 'user',
      content: q,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    setMessages((prev) => [...prev, userMsg]);
    if (!textToSend) setInputText('');

    executeQuery({
      patientId,
      query: q,
    });
  };

  const handleResetChat = () => {
    setMessages([
      {
        id: `welcome-${Date.now()}`,
        sender: 'assistant',
        content: `New clinical consultation session started for **${displayName}**. How can I assist you with this patient's longitudinal record?`,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      },
    ]);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  return (
    <div className="flex flex-col h-[740px] max-h-[85vh] rounded-2xl border border-border/80 bg-background/95 shadow-sm overflow-hidden animate-in fade-in duration-200">
      {/* 1. Header & Context Jurisdiction Bar */}
      <div className="flex items-center justify-between px-5 py-3.5 border-b border-border/60 bg-muted/30 shrink-0">
        <div className="flex items-center gap-3">
          <div className="flex size-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <Sparkles className="size-4.5 text-primary" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-bold text-foreground">{displayName}</h2>
              <Badge variant="outline" className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border-emerald-500/20 gap-1 py-0 px-2">
                <ShieldCheck className="size-3" />
                <span>Grounded Vault Active</span>
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              Clinical Copilot • Strict Institutional Clearance Filter
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={handleResetChat}
            className="gap-1.5 text-xs text-muted-foreground hover:text-foreground cursor-pointer"
            title="Start new consultation"
          >
            <RotateCcw className="size-3.5" />
            <span className="hidden sm:inline">New Session</span>
          </Button>

          {onBackToTimeline && (
            <Button
              variant="outline"
              size="sm"
              onClick={onBackToTimeline}
              className="gap-1.5 text-xs cursor-pointer font-medium"
            >
              <ArrowLeft className="size-3.5" />
              <span>Timeline</span>
            </Button>
          )}
        </div>
      </div>

      {/* 2. Chat Messages Stream */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
        {messages.map((msg) => {
          const isUser = msg.sender === 'user';
          return (
            <div
              key={msg.id}
              className={`flex gap-3 max-w-[85%] sm:max-w-[78%] ${
                isUser ? 'ml-auto flex-row-reverse' : 'mr-auto'
              }`}
            >
              {/* Avatar */}
              <div
                className={`size-8 rounded-full flex items-center justify-center shrink-0 text-xs font-semibold ${
                  isUser
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-muted text-primary border border-border/80'
                }`}
              >
                {isUser ? <User className="size-4" /> : <Stethoscope className="size-4 text-primary" />}
              </div>

              {/* Message Bubble */}
              <div
                className={`rounded-2xl px-4 py-3 text-xs sm:text-sm leading-relaxed space-y-2 shadow-2xs ${
                  isUser
                    ? 'bg-primary text-primary-foreground rounded-tr-xs'
                    : 'bg-muted/40 border border-border/70 text-foreground rounded-tl-xs'
                }`}
              >
                {/* Text Content */}
                <div className="whitespace-pre-wrap font-sans">
                  {msg.content}
                </div>

                {/* Source Citations Badges */}
                {!isUser && msg.citations && msg.citations.length > 0 && (
                  <div className="pt-2 mt-2 border-t border-border/50 space-y-1.5">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                      Authorized Source Citations:
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {msg.citations.map((cite, idx) => (
                        <span
                          key={idx}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-primary/10 text-primary border border-primary/25"
                        >
                          <Building2 className="size-3" />
                          <span>{cite}</span>
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* Timestamp & Latency footer */}
                <div
                  className={`flex items-center justify-between text-[10px] pt-1 ${
                    isUser ? 'text-primary-foreground/75' : 'text-muted-foreground'
                  }`}
                >
                  <span>{msg.timestamp}</span>
                  {!isUser && msg.latencyMs && (
                    <span className="inline-flex items-center gap-1 font-mono">
                      <Clock className="size-2.5" />
                      <span>{msg.latencyMs}ms</span>
                    </span>
                  )}
                </div>
              </div>
            </div>
          );
        })}

        {/* Typing / Synthesis Indicator */}
        {isQuerying && (
          <div className="flex gap-3 max-w-[80%] mr-auto items-center animate-in fade-in duration-150">
            <div className="size-8 rounded-full flex items-center justify-center shrink-0 bg-muted text-primary border border-border/80">
              <Stethoscope className="size-4 text-primary" />
            </div>
            <div className="rounded-2xl rounded-tl-xs px-4 py-3 bg-muted/40 border border-border/70 text-xs text-muted-foreground flex items-center gap-2.5">
              <Loader2 className="size-3.5 animate-spin text-primary" />
              <span>Consulting authorized records & synthesizing clinical answer...</span>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* 3. Suggested Prompt Starters (Quick Chips) */}
      <div className="px-4 py-2 border-t border-border/50 bg-muted/15 flex items-center gap-1.5 overflow-x-auto shrink-0 scrollbar-none">
        <span className="text-[11px] font-semibold text-muted-foreground shrink-0 flex items-center gap-1 mr-1">
          <Sparkles className="size-3 text-primary" />
          <span>Starters:</span>
        </span>
        {SUGGESTED_QUERIES.map((sq, idx) => (
          <button
            key={idx}
            type="button"
            onClick={() => handleSendMessage(sq)}
            disabled={isQuerying}
            className="text-[11px] px-2.5 py-1 rounded-lg bg-background hover:bg-muted text-muted-foreground hover:text-foreground transition-colors border border-border/60 shrink-0 cursor-pointer disabled:opacity-50"
          >
            {sq}
          </button>
        ))}
      </div>

      {/* 4. Chat Input Bar */}
      <div className="p-3 sm:p-4 border-t border-border/60 bg-muted/25 shrink-0">
        <div className="flex items-end gap-2 bg-background border border-border/80 rounded-xl p-2 focus-within:ring-1 focus-within:ring-primary shadow-2xs">
          <textarea
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={isQuerying}
            placeholder={`Ask about ${displayName}'s conditions, medications, emergency trauma, or allergies...`}
            rows={1}
            className="flex-1 max-h-24 resize-none bg-transparent px-2 py-1 text-xs sm:text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
          />

          <Button
            size="sm"
            onClick={() => handleSendMessage()}
            disabled={isQuerying || !inputText.trim()}
            className="size-8 rounded-lg p-0 cursor-pointer shrink-0 font-bold"
            title="Send query"
          >
            {isQuerying ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Send className="size-4" />
            )}
          </Button>
        </div>

        <div className="flex items-center justify-between pt-1.5 px-1 text-[10px] text-muted-foreground">
          <span className="flex items-center gap-1">
            <ShieldCheck className="size-3 text-emerald-500" />
            <span>Zero-Trust: Retrieval strictly queries authorized custodial institutions.</span>
          </span>
          <span>Press Enter to send, Shift+Enter for new line</span>
        </div>
      </div>
    </div>
  );
};
