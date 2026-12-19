import React, { useEffect, useRef, useState } from 'react';
import {
  Bot,
  ChevronRight,
  MessageSquare,
  Send,
  Sparkles,
  User,
  X
} from 'lucide-react';

const SUGGESTED_QUESTIONS = [
  'What is my total cloud spend?',
  'How much can I save this month?',
  'Which resources are idle?',
  'What alerts need attention?',
  'What is next month forecast?',
  'How do I export a report?'
];

const money = (n) => '₹' + Math.round(n || 0).toLocaleString('en-IN');

function buildBotReply(question, data) {
  const q = question.toLowerCase();
  const { summary = {}, services = [], resources = [], recommendations = [], anomalies = [] } = data || {};

  if (q.includes('spend') || q.includes('cost') || q.includes('bill') || q.includes('budget')) {
    const topService = services[0];
    return {
      text:
        `Your 30-day cloud spend is ${money(summary.totalSpendInr)} (${summary.spendChangePct >= 0 ? '+' : ''}${summary.spendChangePct}% vs. prior 30 days), averaging ${money(summary.dailyAvgInr)}/day.\n\n` +
        (topService ? `Top cost driver: ${topService.name} at ${money(topService.amount)} (${topService.share}% share). ` : '') +
        `Budget utilization is currently ${summary.budgetUtilPct}%.`,
      actionLabel: 'Open Billing analytics',
      actionTarget: 'Billing analytics'
    };
  }

  if (q.includes('save') || q.includes('saving') || q.includes('recommend') || q.includes('optimiz')) {
    const pending = recommendations.filter((r) => r.status === 'Pending');
    const topRec = pending[0] || recommendations[0];
    return {
      text:
        `You have ${summary.pendingCount} pending recommendations worth ${money(summary.potentialSavingsInr)}/month in potential savings` +
        (summary.approvedCount > 0 ? ` (${summary.approvedCount} already approved saving ${money(summary.approvedSavingsInr)}/mo)` : '') +
        `.\n\n` +
        (topRec ? `Highest-impact action: "${topRec.action}" on ${topRec.resource} (${money(topRec.saving)}/mo).` : ''),
      actionLabel: 'Go to Recommendations',
      actionTarget: 'Recommendations'
    };
  }

  if (q.includes('idle') || q.includes('resource') || q.includes('cpu') || q.includes('underutilized') || q.includes('ebs')) {
    const lowCpu = resources.filter((r) => r.service === 'EC2' && r.cpu < 15);
    const names = lowCpu.slice(0, 3).map((r) => `${r.name} (${r.cpu}% CPU)`).join(', ');
    return {
      text:
        `Out of ${summary.resourceCount} monitored resources, ${lowCpu.length} EC2 instances are underutilized (<15% CPU) and average EC2 CPU is ${summary.avgCpuPct}%.\n\n` +
        (names ? `Examples: ${names}.` : 'Check Resource monitoring for full utilization metrics.'),
      actionLabel: 'View Resource monitoring',
      actionTarget: 'Resource monitoring'
    };
  }

  if (q.includes('alert') || q.includes('anomal') || q.includes('spike') || q.includes('attention')) {
    const topAlerts = anomalies.slice(0, 3).map((a) => `• ${a.title}`).join('\n');
    return {
      text:
        `There are ${anomalies.length} active alerts/anomalies requiring attention:\n\n` +
        (topAlerts || 'No critical anomalies detected right now.'),
      actionLabel: 'Open Approval center',
      actionTarget: 'Approval center'
    };
  }

  if (q.includes('forecast') || q.includes('predict') || q.includes('next month') || q.includes('future')) {
    return {
      text:
        `Projected spend for next month is ${money(summary.projectedNextMonthInr)} (estimated quarterly spend: ${money((summary.projectedNextMonthInr || 0) * 3)}).\n\n` +
        `Approving your ${summary.pendingCount} pending recommendations could reduce this by ${money(summary.potentialSavingsInr)}/month.`,
      actionLabel: 'Open Cost forecasting',
      actionTarget: 'Cost forecasting'
    };
  }

  if (q.includes('export') || q.includes('report') || q.includes('csv') || q.includes('json')) {
    return {
      text:
        `You can prepare and download Monthly Cost, Resource Efficiency, Optimization, and Forecast reports in both CSV and JSON formats from the Reports page.`,
      actionLabel: 'Open Reports',
      actionTarget: 'Reports'
    };
  }

  if (q.includes('approve') || q.includes('approval') || q.includes('reject')) {
    return {
      text:
        `Human approval is always required before any infrastructure change. Open the Approval center to approve (✓) or reject (✕) each recommendation—decisions persist directly to PostgreSQL.`,
      actionLabel: 'Open Approval center',
      actionTarget: 'Approval center'
    };
  }

  if (q.includes('hi') || q.includes('hello') || q.includes('hey') || q.includes('help')) {
    return {
      text:
        `Hi! I'm CloudWise Assistant. Ask me about your 30-day cloud spend (${money(summary.totalSpendInr)}), potential savings (${money(summary.potentialSavingsInr)}/mo), idle resources, active alerts, or cost forecasts—or tap any suggested question below.`
    };
  }

  return {
    text:
      `Here's a quick snapshot from your live PostgreSQL data:\n` +
      `• 30-day spend: ${money(summary.totalSpendInr)}\n` +
      `• Potential savings: ${money(summary.potentialSavingsInr)}/mo (${summary.pendingCount} pending)\n` +
      `• Active resources: ${summary.resourceCount} (${summary.underutilizedCount} low CPU)\n` +
      `• Active alerts: ${anomalies.length}\n\n` +
      `Try asking about spend, savings, idle resources, alerts, forecasts, or exports!`
  };
}

const WELCOME_MESSAGE = {
  id: 'welcome',
  role: 'bot',
  text: "Hi! I'm CloudWise Assistant. Ask me anything about your cloud spend, idle resources, alerts, or savings—or pick a question below."
};

export default function ChatWidget({ data, onNavigate }) {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [typing, setTyping] = useState(false);
  const [messages, setMessages] = useState([WELCOME_MESSAGE]);
  const listRef = useRef(null);

  const handleToggle = () => {
    setOpen((prev) => {
      const next = !prev;
      if (next) {
        setMessages([WELCOME_MESSAGE]);
        setInput('');
        setTyping(false);
      }
      return next;
    });
  };

  useEffect(() => {
    if (open && listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages, typing, open]);

  const sendQuestion = (rawText) => {
    const text = (rawText ?? input).trim();
    if (!text || typing) return;

    const userMsg = { id: `u-${Date.now()}`, role: 'user', text };
    setMessages((prev) => [...prev, userMsg]);
    if (!rawText) setInput('');
    setTyping(true);

    setTimeout(() => {
      const reply = buildBotReply(text, data);
      setMessages((prev) => [
        ...prev,
        {
          id: `b-${Date.now()}`,
          role: 'bot',
          text: reply.text,
          actionLabel: reply.actionLabel,
          actionTarget: reply.actionTarget
        }
      ]);
      setTyping(false);
    }, 320);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    sendQuestion();
  };

  return (
    <div className="chatbot-root">
      {open && (
        <div className="chatbot-window" role="dialog" aria-label="CloudWise Assistant">
          <div className="chatbot-head">
            <div className="chatbot-head-left">
              <div className="chatbot-avatar">
                <Sparkles size={17} />
              </div>
              <div>
                <b>CloudWise Assistant</b>
                <small><i className="status-dot" /> Online · Live DB insights</small>
              </div>
            </div>
            <button type="button" className="chatbot-close" onClick={() => setOpen(false)} aria-label="Close chat">
              <X size={17} />
            </button>
          </div>

          <div className="chatbot-messages" ref={listRef}>
            {messages.map((m) => (
              <div key={m.id} className={`chat-row ${m.role}`}>
                <div className="chat-icon">
                  {m.role === 'bot' ? <Bot size={14} /> : <User size={14} />}
                </div>
                <div className="chat-bubble">
                  <p>{m.text}</p>
                  {m.actionTarget && (
                    <button
                      type="button"
                      className="chat-action-btn"
                      onClick={() => {
                        onNavigate?.(m.actionTarget);
                        setOpen(false);
                      }}
                    >
                      {m.actionLabel} <ChevronRight size={13} />
                    </button>
                  )}
                </div>
              </div>
            ))}
            {typing && (
              <div className="chat-row bot">
                <div className="chat-icon"><Bot size={14} /></div>
                <div className="chat-bubble chat-typing">
                  <span /><span /><span />
                </div>
              </div>
            )}
          </div>

          <div className="chatbot-suggestions">
            {SUGGESTED_QUESTIONS.map((q) => (
              <button key={q} type="button" className="chat-chip" onClick={() => sendQuestion(q)}>
                {q}
              </button>
            ))}
          </div>

          <form className="chatbot-input-bar" onSubmit={handleSubmit}>
            <input
              type="text"
              placeholder="Ask about spend, savings, alerts..."
              value={input}
              onChange={(e) => setInput(e.target.value)}
            />
            <button type="submit" className="chatbot-send" disabled={!input.trim() || typing} aria-label="Send">
              <Send size={15} />
            </button>
          </form>
        </div>
      )}

      <button
        type="button"
        className={`chatbot-fab ${open ? 'is-open' : ''}`}
        onClick={handleToggle}
        aria-label={open ? 'Close assistant' : 'Open assistant'}
      >
        {open ? <X size={22} /> : <MessageSquare size={22} />}
        {!open && <span className="chatbot-fab-label">Ask AI</span>}
      </button>
    </div>
  );
}
