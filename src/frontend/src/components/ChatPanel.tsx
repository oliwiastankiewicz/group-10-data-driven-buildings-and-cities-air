import { FormEvent, useState } from 'react';
import { ChatRequestError, sendChatMessage } from '../api/chat';
import type { UserRole } from '../api/contracts';

interface Message { author: 'You' | 'ShadePath'; text: string }

export function ChatPanel() {
  const [sessionId] = useState(() => crypto.randomUUID());
  const [role, setRole] = useState<UserRole>('citizen');
  const [draft, setDraft] = useState('');
  const [messages, setMessages] = useState<Message[]>([]);
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const send = async (event: FormEvent) => {
    event.preventDefault();
    const message = draft.trim();
    if (!message || pending) return;
    setError(null);
    setPending(message);
    try {
      const response = await sendChatMessage({ message, session_id: sessionId, user_role: role });
      setMessages((previous) => [...previous, { author: 'You', text: message }, { author: 'ShadePath', text: response.reply }]);
      setDraft('');
    } catch (failure) {
      setError(failure instanceof ChatRequestError ? failure.message : 'Your message could not be sent. Please try again.');
    } finally {
      setPending(null);
    }
  };

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div>
        <h2 className="text-[17px] font-semibold">ShadePath</h2>
        <p className="mt-2 text-xs leading-relaxed text-[#626b66]">Ask about outdoor comfort, cooler routes, or urban interventions. Current recommendations use illustrative data.</p>
      </div>
      <label className="flex flex-col gap-2 text-xs">
        Your perspective
        <select value={role} disabled={pending !== null} onChange={(event) => setRole(event.target.value as UserRole)}>
          <option value="citizen">Citizen</option>
          <option value="delivery_driver">Delivery driver</option>
          <option value="urban_planner">Urban planner</option>
        </select>
      </label>
      <div role="log" aria-label="Conversation" aria-live="polite" aria-relevant="additions" className="flex flex-col gap-4 break-words">
        {messages.length === 0 && !pending && <p className="text-xs leading-relaxed text-[#626b66]">What would you like to explore?</p>}
        {messages.map((message, index) => <div key={index} className="border-b border-[#dde1dd] pb-3">
          <strong className="text-xs">{message.author}</strong>
          <p className="mt-1 whitespace-pre-wrap text-[13px] leading-relaxed">{message.text}</p>
        </div>)}
        {pending && <div><strong className="text-xs">You</strong><p className="mt-1 whitespace-pre-wrap text-[13px] leading-relaxed">{pending}</p></div>}
      </div>
      {pending && <p role="status" className="text-xs text-[#626b66]">ShadePath is thinking…</p>}
      {error && <p role="alert" className="rounded border border-[#d6b7a8] bg-[#fff7f2] p-3 text-xs leading-relaxed">{error}</p>}
      <form onSubmit={send} className="flex flex-col gap-2">
        <label htmlFor="chat-message" className="text-xs font-medium">Message</label>
        <textarea id="chat-message" value={draft} maxLength={4000} rows={4} disabled={pending !== null}
          className="w-full resize-y rounded border border-[#d5dcd5] bg-white p-3 text-[13px] leading-relaxed [font:inherit]"
          onChange={(event) => setDraft(event.target.value)} aria-describedby="chat-help" />
        <p id="chat-help" className="text-xs text-[#626b66]">Up to 4,000 characters. Your conversation stays here while you explore the map.</p>
        <button type="submit" disabled={!draft.trim() || pending !== null} className="self-end">{pending ? 'Sending…' : 'Send'}</button>
      </form>
    </div>
  );
}
