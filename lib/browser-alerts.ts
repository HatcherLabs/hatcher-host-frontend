import { api } from '@/lib/api';

export async function alertAgentReply() {
  try {
    if (!document.hidden || typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
    const prefs = await api.getNotificationPreferences();
    if (!prefs.success || !prefs.data.browserAlerts || !document.hidden) return;
    // Do not put agent names, prompts or replies on a lock screen.
    const notification = new Notification('Hatcher', {
      body: 'Your agent replied. Open Hatcher to read the message.',
      tag: 'hatcher-agent-reply',
    });
    notification.onclick = () => { window.focus(); notification.close(); };
  } catch { /* A notification must never interrupt a reply. */ }
}
