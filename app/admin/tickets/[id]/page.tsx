'use client';

import { Find, matches } from '@/components/admin/Insights';
import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { motion } from 'framer-motion';
import {
  ArrowLeft,
  Clock,
  MessageSquare,
  CheckCircle2,
  XCircle,
  Send,
  AlertCircle,
} from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { shortenAddress, timeAgo } from '@/lib/utils';


interface AdminTicket {
  id: string;
  subject: string;
  category: string;
  priority: string;
  status: string;
  userUsername: string;
  userEmail: string;
  userWallet: string | null;
  agentName: string | null;
  messages: Array<{ role: string; content: string; timestamp: string }>;
  createdAt: string;
  updatedAt: string;
}

const statusColors: Record<string, string> = {
  open: 'text-amber-400 bg-amber-500/10 border-amber-500/20',
  in_progress: 'text-blue-400 bg-blue-500/10 border-blue-500/20',
  resolved: 'text-green-400 bg-green-500/10 border-green-500/20',
};

export default function AdminTicketDetailPage() {
  const params = useParams();
  const ticketId = params.id as string;
  const { isAuthenticated, isLoading: authLoading, user } = useAuth();
  const isAdmin = user?.isAdmin ?? false;

  const [ticket, setTicket] = useState<AdminTicket | null>(null);
  const [query,setQuery]=useState('');
  const [statusError,setStatusError]=useState('');
  const [changing,setChanging]=useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');
  const [replying, setReplying] = useState(false);

  useEffect(() => {
    if (!isAuthenticated || !isAdmin || !ticketId) return;
    let cancelled=false;
    setLoading(true);
    setError(null);
    setTicket(null);
    api.adminGetTickets(ticketId).then((res) => {
      if(cancelled)return;
      setLoading(false);
      if (res.success) {
        const t = (res.data.tickets ?? []).find((t: AdminTicket) => t.id === ticketId);
        if (t) setTicket(t);
        else setError('Ticket not found');
      } else {
        setError(res.error);
      }
    });
    return ()=>{cancelled=true};
  }, [isAuthenticated, isAdmin, ticketId]);

  async function handleReply() {
    if (!replyText.trim() || !ticketId) return;
    setReplying(true);
    const res = await api.adminReplyTicket(ticketId, replyText.trim());
    setReplying(false);
    if (res.success) {
      setReplyText('');
      // Refresh
      const refresh = await api.adminGetTickets(ticketId);
      if (refresh.success) {
        const t = (refresh.data.tickets ?? []).find((t: AdminTicket) => t.id === ticketId);
        if (t) setTicket(t);
      }
    } else {
      alert(`Reply failed: ${res.error}`);
    }
  }

  async function handleStatusChange(status: string) {
    if (!ticketId) return;
    setStatusError('');
    setChanging(true);
    const res = await api.adminUpdateTicketStatus(ticketId, status);
    setChanging(false);
    if (!res.success) setStatusError(res.error);
    else if (ticket) {
      setTicket(current=>current?{...current,status}:current);
    }
  }

  if (authLoading || (isAuthenticated && isAdmin && loading)) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <div className="w-10 h-10 rounded-full border-2 border-[var(--color-accent)] border-t-transparent animate-spin" />
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <div className="text-center">
          <AlertCircle size={40} className="mx-auto text-red-400 mb-4" />
          <p className="text-[var(--text-primary)] font-bold mb-2">Access Denied</p>
        </div>
      </div>
    );
  }

  if (error || !ticket) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center px-4">
        <div className="text-center max-w-md">
          <AlertCircle size={40} className="mx-auto text-red-400 mb-4" />
          <h1 className="break-words text-xl font-bold text-[var(--text-primary)] mb-2">Ticket Not Found</h1>
          <p className="text-sm text-[var(--text-secondary)] mb-6">{error ?? 'Could not load this ticket.'}</p>
          <Link href="/admin?tab=tickets" className="btn-primary px-6 py-2.5 text-sm">All tickets</Link>
        </div>
      </div>
    );
  }

  return (
    <motion.div
      className="min-h-screen p-4 sm:p-6 lg:p-10"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.3 }}
    >
      <div className="max-w-3xl mx-auto space-y-6">
        <Link href="/admin?tab=tickets" className="inline-flex items-center gap-2 text-sm text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors">
          <ArrowLeft size={16} />
          All tickets
        </Link>

        {/* Header */}
        <div className="card glass-noise p-6">
          <div className="flex flex-col sm:flex-row items-start justify-between gap-4 mb-4">
            <div className="flex-1 min-w-0">
              <h1 className="break-words text-xl font-bold text-[var(--text-primary)] mb-2">{ticket.subject}</h1>
              <div className="flex items-center gap-3 text-xs text-[var(--text-muted)] flex-wrap">
                <span className="font-medium">{ticket.userUsername}</span>
                <span className="text-[var(--text-muted)] ml-1">({ticket.userEmail})</span>
                <span>&middot;</span>
                <span className="capitalize">{ticket.category.replace('_', ' ')}</span>
                <span>&middot;</span>
                <span className="capitalize">{ticket.priority} priority</span>
                {ticket.agentName && (
                  <>
                    <span>&middot;</span>
                    <span>Agent: {ticket.agentName}</span>
                  </>
                )}
                <span>&middot;</span>
                <span>{timeAgo(ticket.createdAt)}</span>
              </div>
            </div>
            <select
              aria-label="Ticket status"
              disabled={changing}
              value={ticket.status}
              onChange={(e) => handleStatusChange(e.target.value)}
              className={`text-xs font-semibold px-3 py-1.5 rounded-full border capitalize cursor-pointer ${statusColors[ticket.status] ?? statusColors.open}`}
              style={{ background: 'transparent' }}
            >
              <option value="open">Open</option>
              <option value="in_progress">In Progress</option>
              <option value="resolved">Resolved</option>
            </select>
          </div>
        </div>

        {statusError&&<p role="alert" className="text-sm text-red-400">{statusError}</p>}
        <div>
        <h2 className="text-sm font-semibold">Conversation · {ticket.status==='resolved'?'Resolved':ticket.messages.at(-1)?.role==='user'?'Awaiting reply':'Last update from support'}</h2>
        <Find label="Find a message" value={query} change={setQuery} count={ticket.messages.filter(m=>matches(query,m.content,m.role)).length} total={ticket.messages.length}/>
        </div>
        <div className="space-y-3">
          {ticket.messages.filter(m=>matches(query,m.content,m.role)).map((msg, i) => (
            <motion.div
              key={msg.timestamp+i}
              className={`card glass-noise p-5 ${msg.role === 'admin' ? 'border-l-2 border-l-[var(--color-accent)]' : ''}`}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.05 }}
            >
              <div className="flex items-center gap-2 mb-2">
                <span className={`text-xs font-semibold ${msg.role === 'admin' ? 'text-[var(--color-accent)]' : 'text-[var(--text-muted)]'}`}>
                  {msg.role === 'admin' ? 'Admin' : 'User'}
                </span>
                <span className="text-[10px] text-[var(--text-muted)]">{timeAgo(msg.timestamp)}</span>
              </div>
              <p className="text-sm text-[var(--text-secondary)] leading-relaxed whitespace-pre-wrap">{msg.content}</p>
            </motion.div>
          ))}
        </div>

        {/* Reply form */}
        {ticket.status !== 'resolved' && (
          <div className="card glass-noise p-5">
            <div className="flex items-center gap-2 mb-3">
              <MessageSquare size={16} className="text-[var(--color-accent)]" />
              <span className="text-sm font-semibold text-[var(--text-primary)]">Admin Reply</span>
            </div>
            <textarea
              value={replyText}
              onChange={(e) => setReplyText(e.target.value)}
              placeholder="Type your reply to the user..."
              rows={3}
              className="w-full bg-[var(--bg-elevated)] border border-[var(--border-default)] rounded-xl px-4 py-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--color-accent)]/50 focus:ring-1 focus:ring-[var(--color-accent)]/20 transition-colors resize-y mb-3"
            />
            <div className="flex justify-end">
              <button
                onClick={handleReply}
                disabled={!replyText.trim() || replying}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold text-white bg-[var(--color-accent)] hover:bg-[#0891b2] transition-colors disabled:opacity-50"
              >
                {replying ? (
                  <div className="w-4 h-4 rounded-full border-2 border-white/80 border-t-transparent animate-spin" />
                ) : (
                  <Send size={14} />
                )}
                Send Reply
              </button>
            </div>
          </div>
        )}
      </div>
    </motion.div>
  );
}
