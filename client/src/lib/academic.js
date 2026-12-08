// Academic system helpers. Kinder to JHS default to quarters; SHS and College to semesters (admin can change this).
export const systemOf = (u, s) => (!u || !s ? null : u.role === 'employee' ? s.employeeSystem : u.role === 'student' ? s.levelSystems?.[u.level] || 'semester' : null);
export const currentOf = (u, s) => { const k = systemOf(u, s); return k ? s.current?.[k] || '' : ''; };
export const isStale = (u, s) => { const c = currentOf(u, s); return !!c && u.status === 'verified' && u.semester !== c; };
export const systemName = (k) => (k === 'quarter' ? 'Quarter' : 'Semester');
