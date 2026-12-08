import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { MessagesSquare, ShieldAlert } from 'lucide-react';
import { isAdmin, useMe } from '../lib/api.js';
import { Chips } from '../components/ui.jsx';
import ConversationList from '../components/chat/ConversationList.jsx';
import ChatView from '../components/chat/ChatView.jsx';
import Monitor from '../components/chat/Monitor.jsx';

export default function Messages() {
  const { data: me } = useMe(), sup = me.role === 'superadmin';
  const [tab, setTab] = useState(sup ? 'monitor' : 'chats');
  const [sp, setSp] = useSearchParams(), active = sp.get('c');
  const open = (id) => setSp(id ? { c: id } : {});

  return (
    <div className="mx-auto flex h-[calc(100dvh-14rem)] min-h-[26rem] max-w-6xl flex-col gap-3 lg:h-[calc(100dvh-5rem)]">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
        <h1 className="font-display text-4xl font-bold text-head sm:text-5xl">Messages</h1>
        {isAdmin(me) && !sup && !active && <Chips value={tab} onChange={setTab} options={[['chats', 'My chats'], ['monitor', 'All conversations']]} />}
      </div>
      <p className="flex shrink-0 items-start gap-2 rounded-2xl bg-amber-100 px-3 py-2 text-xs font-medium leading-snug text-amber-900">
        <ShieldAlert size={16} className="mt-px shrink-0" />
        {sup || (isAdmin(me) && tab === 'monitor') ? 'You are viewing every conversation, including deleted and edited messages. Handle this information responsibly.' : 'Messages are not private. Admins and the superadmin can read every conversation, private or group, including messages that were deleted.'}
      </p>

      {tab === 'monitor' ? <div className="min-h-0 flex-1"><Monitor /></div> : (
        <div className="grid min-h-0 flex-1 gap-3 lg:grid-cols-[22rem_1fr]">
          <div className={`min-h-0 ${active ? 'hidden lg:block' : ''}`}><ConversationList me={me} activeId={active} onOpen={open} /></div>
          <div className={`min-h-0 ${active ? '' : 'hidden lg:block'}`}>
            {active ? <ChatView key={active} id={active} me={me} onBack={() => open(null)} /> : (
              <div className="grid h-full place-items-center rounded-3xl border border-dashed border-sage bg-card/60 p-6 text-center"><div><MessagesSquare className="mx-auto text-faint" size={44} /><p className="mt-3 font-display text-3xl font-bold text-head">Pick a conversation</p><p className="text-sm text-faint">Or start a new one with the New button.</p></div></div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
