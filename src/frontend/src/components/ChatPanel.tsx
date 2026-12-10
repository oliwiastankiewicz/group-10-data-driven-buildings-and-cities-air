import { FormEvent, lazy, Suspense, useState } from 'react';
import { ChatRequestError, sendChatMessage } from '../api/chat';
import type { UserRole } from '../api/contracts';
import { OfflineForm } from './OfflineForm';

interface Message { author: 'You' | 'ShadePath'; text: string }
const ChatMarkdown = lazy(() => import('./ChatMarkdown'));

export function ChatPanel() {
  const [sessionId] = useState(() => crypto.randomUUID());
  const [role, setRole] = useState<UserRole>('citizen');
  const [draft, setDraft] = useState('');
  const [messages, setMessages] = useState<Message[]>([]);
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const [view, setView] = useState<'chat' | 'form'>('chat');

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
      setUnavailable(failure instanceof ChatRequestError && failure.unavailable);
    } finally {
      setPending(null);
    }
  };

  return (
    <div className="shade-chat">
      <header className="shade-chat__hero">
        <div className="shade-chat__hero-top">
          <span className="shade-chat__mark" aria-hidden="true"><span /></span>
          <span className="shade-chat__eyebrow">Outdoor comfort companion</span>
        </div>
        <h2>ShadePath</h2>
        <p>Ask about cooler routes, comfortable hours, or places that could use more shade.</p>
        <span className="shade-chat__dataset">Torino model · 8 July 2026</span>
      </header>

      <div role="group" aria-label="How to ask" className="shade-chat__switch">
        <button type="button" aria-pressed={view === 'chat'} onClick={() => setView('chat')}>Chat</button>
        <button type="button" aria-pressed={view === 'form'} onClick={() => setView('form')}>Quick form</button>
      </div>

      {view === 'form' ? <OfflineForm /> : <div className="shade-chat__content">
        <label className="shade-chat__role">Your perspective
          <select value={role} disabled={pending !== null} onChange={(event) => setRole(event.target.value as UserRole)}>
            <option value="citizen">Citizen</option>
            <option value="delivery_driver">Delivery driver</option>
            <option value="urban_planner">Urban planner</option>
          </select>
        </label>

        <div role="log" aria-label="Conversation" aria-live="polite" aria-relevant="additions" className="shade-chat__transcript">
          {messages.length === 0 && !pending && <div className="shade-chat__empty">
            <div className="shade-chat__empty-title"><span className="shade-chat__empty-icon" aria-hidden="true">✳</span><strong>Start exploring</strong></div>
            <p>What would you like to explore?</p>
          </div>}
          {messages.map((message, index) => <div key={index} className={`shade-chat__message ${message.author === 'You' ? 'shade-chat__message--user' : 'shade-chat__message--assistant'}`}>
            <strong>{message.author}</strong>
            {message.author === 'You' ? <p>{message.text}</p> : <Suspense fallback={<p>Formatting reply…</p>}><ChatMarkdown>{message.text}</ChatMarkdown></Suspense>}
          </div>)}
          {pending && <div className="shade-chat__message shade-chat__message--user"><strong>You</strong><p>{pending}</p></div>}
        </div>

        {pending && <p role="status" className="shade-chat__thinking"><span aria-hidden="true" />ShadePath is thinking…</p>}
        {error && <div role="alert" className="shade-chat__error">
          {error}
          {unavailable && <> <button type="button" onClick={() => setView('form')}>Use the quick form instead</button></>}
        </div>}

        <form onSubmit={send} className="shade-chat__composer">
          <label htmlFor="chat-message">Message</label>
          <textarea id="chat-message" value={draft} maxLength={4000} rows={3} disabled={pending !== null}
            placeholder="Ask ShadePath anything about the city…"
            onChange={(event) => setDraft(event.target.value)} aria-describedby="chat-help" />
          <div className="shade-chat__composer-footer">
            <p id="chat-help">Up to 4,000 characters. Your conversation stays here while you explore the map.</p>
            <button type="submit" disabled={!draft.trim() || pending !== null}>{pending ? 'Sending…' : 'Send'}<span aria-hidden="true">↗</span></button>
          </div>
        </form>
      </div>}
    </div>
  );
}
