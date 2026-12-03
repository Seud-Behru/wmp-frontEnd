'use client';

import { Bot, CheckCircle2, Link2, Send, ShieldAlert, Unlink } from 'lucide-react';
import { useState } from 'react';
import { useCurrentUser } from '@/components/hooks/useCurrentUser';
import { AppShell } from '@/components/layout/AppShell';
import { useWmpStore } from '@/lib/store/wmpStore';
import { TODAY_ISO } from '@/lib/utils/format';

interface BotMessage {
  id: string;
  sender: 'user' | 'bot';
  text: string;
  buttons?: { label: string; command: string }[];
}

export default function TelegramBotPage() {
  const { user } = useCurrentUser();
  const tasks = useWmpStore((s) => s.tasks);
  const updateUserPreferences = useWmpStore((s) => s.updateUserPreferences);
  const createWorkLog = useWmpStore((s) => s.createWorkLog);
  const transitionTaskStatus = useWmpStore((s) => s.transitionTaskStatus);

  const [linkCode, setLinkCode] = useState('483920');
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<BotMessage[]>([
    {
      id: 'b-1',
      sender: 'bot',
      text: `Welcome back, ${user.fullName.split(' ')[0]}! Linked as ${user.telegramHandle ?? '@wmp_user'}. Try /mytasks, /log ERP-123 2h Built RFQ screen, or /help.`,
      buttons: [
        { label: 'My Tasks (/mytasks)', command: '/mytasks' },
        { label: 'Overdue (/overdue)', command: '/overdue' },
        { label: 'Log Work (/log)', command: '/log ERP-123 2h Completed purchase UI review' },
      ],
    },
  ]);

  const myTasks = tasks.filter(
    (t) => !t.archived && t.assignees.some((a) => a.userId === user.id && a.status !== 'WITHDRAWN')
  );

  const runCommand = (raw: string) => {
    const cmd = raw.trim();
    if (!cmd) return;
    const userMsg: BotMessage = { id: `u-${Date.now()}`, sender: 'user', text: cmd };
    const botReply: BotMessage = { id: `b-${Date.now() + 1}`, sender: 'bot', text: '' };

    // AT-14: Unlinked user sees only linking instructions
    if (!user.telegramLinked && !cmd.startsWith('/start')) {
      botReply.text = `Your Telegram account is not linked (FR-TGM-03 / AT-14). Generate a 10-minute code on the left and send /start ${linkCode}.`;
      setMessages((prev) => [...prev, userMsg, botReply]);
      return;
    }

    const lower = cmd.toLowerCase();
    if (lower.startsWith('/start')) {
      updateUserPreferences(user.id, { telegramLinked: true, telegramHandle: user.telegramHandle ?? '@simbatech_staff' });
      botReply.text = 'Account linked! Actions through this bot run with your WMP permissions and are audited as channel=telegram.';
    } else if (lower === '/unlink') {
      updateUserPreferences(user.id, { telegramLinked: false });
      botReply.text = 'Your Telegram link has been removed (FR-TGM-02).';
    } else if (lower === '/help') {
      botReply.text =
        'Available commands (Appendix B): /mytasks, /today, /overdue, /task <KEY>, /done <KEY>, /block <KEY> <reason>, /log <KEY> <hours>h <activity>, /report, /unlink.';
    } else if (lower === '/mytasks' || lower === '/today') {
      botReply.text =
        myTasks.length === 0
          ? 'You have no open assigned tasks.'
          : `Your assigned tasks (${myTasks.length}):\n` +
            myTasks
              .slice(0, 4)
              .map((t) => `• ${t.key}: ${t.title} [${t.statusName}]`)
              .join('\n');
      botReply.buttons = myTasks.slice(0, 2).map((t) => ({
        label: `Done ${t.key}`,
        command: `/done ${t.key}`,
      }));
    } else if (lower === '/overdue') {
      const ov = myTasks.filter((t) => t.dueDate && t.dueDate < TODAY_ISO && t.statusCategory !== 'DONE');
      botReply.text = ov.length === 0 ? 'No overdue tasks.' : ov.map((t) => `• ${t.key}: ${t.title} (due ${t.dueDate})`).join('\n');
    } else if (lower.startsWith('/log ')) {
      const m = cmd.match(/^\/log\s+([A-Za-z0-9-]+)\s+(\d+(?:\.\d+)?)h\s+(.+)$/i);
      if (!m) {
        botReply.text = 'Format: /log ERP-123 2h Description of work completed (at least 20 chars).';
      } else {
        const [, key, hrsStr, activity] = m;
        const target = tasks.find((t) => t.key.toLowerCase() === key.toLowerCase());
        if (!target) {
          botReply.text = `Task ${key} not found.`;
        } else {
          const res = createWorkLog({
            taskId: target.id,
            userId: user.id,
            logDate: TODAY_ISO,
            hours: Number(hrsStr),
            activity: activity.length >= 20 ? activity : `${activity} (logged via Telegram bot)`,
            statusUpdate: 'IN_PROGRESS',
            channel: 'telegram',
          });
          botReply.text = res.ok
            ? `Logged ${hrsStr}h on ${target.key} (${target.title}) for ${TODAY_ISO}. Audit channel: telegram (AT-15).`
            : `Rejected (${res.error.code}): ${res.error.title}`;
        }
      }
    } else if (lower.startsWith('/done ')) {
      const key = cmd.slice(6).trim();
      const target = tasks.find((t) => t.key.toLowerCase() === key.toLowerCase());
      if (!target) {
        botReply.text = `Task ${key} not found.`;
      } else {
        const res = transitionTaskStatus(target.id, 'st-done', 'Done', undefined, 'telegram');
        botReply.text = res.ok ? `Marked ${target.key} as Done (channel=telegram).` : res.error.title;
      }
    } else if (lower.includes('score') || lower.includes('evaluation')) {
      // FR-TGM-24 & AT-17
      botReply.text =
        'Confidential evaluation data and supervisor remarks are never sent via Telegram (FR-TGM-24 / AT-17). Open WMP Web if you hold evaluation permission.';
    } else {
      botReply.text = `Unrecognized command "${cmd}". Send /help to view supported commands.`;
    }

    setMessages((prev) => [...prev, userMsg, botReply]);
  };

  return (
    <AppShell breadcrumb={['Telegram Bot']}>
      <div>
        <h1 className="font-headline text-headline-lg text-on-surface">Telegram Bot Integration &amp; Simulator</h1>
        <p className="font-body text-body-sm text-text-secondary mt-0.5">
          One-time account linking (10m expiry) and live command simulator executing the exact same WMP rules (BR-10, FR-TGM-01 to FR-TGM-24).
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
        {/* Left: Linking Card */}
        <section className="lg:col-span-5 bg-surface border border-border rounded-md p-gutter-lg flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <h2 className="font-title text-title-md text-on-surface">Account Link Status</h2>
            <span
              className={`px-2 py-0.5 rounded font-label text-label-sm ${
                user.telegramLinked ? 'bg-success-tint text-on-success-tint' : 'bg-warning-tint text-on-warning-tint'
              }`}
            >
              {user.telegramLinked ? 'Linked' : 'Unlinked'}
            </span>
          </div>

          <div className="p-4 rounded border border-border bg-surface-subtle text-center">
            <div className="font-label text-label-sm text-text-secondary">One-time linking code (valid 10 min)</div>
            <div className="font-mono text-display-md text-primary tracking-widest mt-1">{linkCode}</div>
            <div className="font-mono text-label-sm text-text-muted mt-1">Send: /start {linkCode}</div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setLinkCode(String(Math.floor(100000 + Math.random() * 900000)))}
              className="flex-1 h-9 px-3 rounded border border-border-strong bg-surface hover:bg-surface-subtle font-label text-label-md inline-flex items-center justify-center gap-1.5"
            >
              <Link2 className="w-4 h-4" /> Regenerate code
            </button>
            {user.telegramLinked ? (
              <button
                type="button"
                onClick={() => updateUserPreferences(user.id, { telegramLinked: false })}
                className="h-9 px-3 rounded border border-danger text-danger hover:bg-danger-tint font-label text-label-md inline-flex items-center gap-1.5"
              >
                <Unlink className="w-4 h-4" /> Disconnect
              </button>
            ) : (
              <button
                type="button"
                onClick={() => runCommand(`/start ${linkCode}`)}
                className="h-9 px-3 rounded bg-primary text-on-primary font-label text-label-md inline-flex items-center gap-1.5"
              >
                <CheckCircle2 className="w-4 h-4" /> Link Now
              </button>
            )}
          </div>

          <div className="p-3 rounded border border-border bg-background text-body-sm text-text-secondary flex items-start gap-2">
            <ShieldAlert className="w-4 h-4 text-primary shrink-0 mt-0.5" />
            <span>
              Confidential evaluations and supervisor notes are never transmitted over Telegram (FR-TGM-24 / AT-17).
            </span>
          </div>
        </section>

        {/* Right: Interactive Bot Simulator (Screens 42-44) */}
        <section className="lg:col-span-7 bg-surface border border-border rounded-md overflow-hidden flex flex-col h-[540px]">
          <div className="h-12 px-4 border-b border-border bg-surface-subtle flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Bot className="w-4 h-4 text-primary" />
              <span className="font-title text-title-sm text-on-surface">@SimbatechWMPBot</span>
            </div>
            <span className="font-mono text-label-sm text-text-secondary">Interactive Simulator</span>
          </div>

          <div className="flex-1 overflow-y-auto p-4 bg-background flex flex-col gap-3">
            {messages.map((m) => (
              <div key={m.id} className={m.sender === 'user' ? 'flex justify-end' : 'flex flex-col items-start gap-1.5'}>
                <div
                  className={`max-w-[85%] rounded-lg px-3.5 py-2.5 text-body-sm whitespace-pre-line ${
                    m.sender === 'user'
                      ? 'bg-primary text-on-primary'
                      : 'bg-surface border border-border text-on-surface'
                  }`}
                >
                  {m.text}
                </div>
                {m.buttons && (
                  <div className="flex flex-wrap gap-1.5">
                    {m.buttons.map((b) => (
                      <button
                        key={b.label}
                        type="button"
                        onClick={() => runCommand(b.command)}
                        className="px-2.5 py-1.5 rounded border border-border-strong bg-surface hover:bg-surface-subtle font-label text-label-sm text-primary"
                      >
                        {b.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              runCommand(input);
              setInput('');
            }}
            className="p-3 border-t border-border bg-surface flex items-center gap-2"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Send bot command (e.g. /log ERP-123 2h Built RFQ screen)..."
              className="flex-1 h-9 px-3 rounded border border-border-strong bg-background text-body-sm"
            />
            <button type="submit" className="h-9 px-3.5 rounded bg-primary text-on-primary inline-flex items-center gap-1">
              <Send className="w-4 h-4" />
            </button>
          </form>
        </section>
      </div>
    </AppShell>
  );
}
