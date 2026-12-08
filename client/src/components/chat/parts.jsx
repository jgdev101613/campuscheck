import { Users } from 'lucide-react';
import { usePresence } from '../../lib/chat.js';
import { Avatar } from '../ui.jsx';

export const OnlineDot = ({ className = '' }) => <span className={`absolute rounded-full bg-emerald-500 ring-2 ring-card ${className}`} />;

// Profile photo with an "active" dot when that person is online
export function PersonAvatar({ u, size = 44 }) {
  const on = usePresence().has(u?._id);
  return <div className="relative shrink-0"><Avatar src={u?.image} name={u?.fullName} size={size} />{on && <OnlineDot className="bottom-0 right-0 size-3" />}</div>;
}
export const GroupAvatar = ({ size = 44 }) => <span style={{ width: size, height: size }} className="grid shrink-0 place-items-center rounded-full bg-forest text-leaf"><Users size={size * 0.45} /></span>;

export const convTitle = (c, me) => (c.type === 'group' ? c.title : c.other?.fullName || 'Conversation');
export const ConvAvatar = ({ c, size }) => (c.type === 'group' ? <GroupAvatar size={size} /> : <PersonAvatar u={c.other} size={size} />);
export const roleLabel = (u) => (u.role === 'student' ? `Student${u.level ? ` · ${u.level}` : ''}` : u.role === 'employee' ? 'Employee' : 'Admin');
