'use client';

import { useEffect, useState } from 'react';
import { useAuthUser } from '@/firebase/auth/use-auth-user';
import { useFamily } from '@/hooks/use-family';
import { ensureOwner, setActive, type Member } from '@/lib/family';
import { ModuleGuard } from './module-guard';

const PICKED = 'veedu-picked'; // set once per session after someone picks their profile

/**
 * Wraps the signed-in app. Makes sure the owner profile exists, and — only when the family has more
 * than one profile — asks "Who's using?" once per session (a shared-tablet "who are you" step).
 */
export function FamilyGate({ children }: { children: React.ReactNode }) {
  const { user } = useAuthUser();
  const { members } = useFamily();
  const [picked, setPicked] = useState(true);

  useEffect(() => {
    ensureOwner(user?.displayName?.split(' ')[0] ?? 'You');
  }, [user]);

  useEffect(() => {
    try {
      setPicked(sessionStorage.getItem(PICKED) === '1');
    } catch {
      setPicked(true);
    }
  }, []);

  if (members.length > 1 && !picked) {
    return (
      <WhoUsing
        members={members}
        onPick={(id) => {
          setActive(id);
          try {
            sessionStorage.setItem(PICKED, '1');
          } catch {
            /* ignore */
          }
          setPicked(true);
        }}
      />
    );
  }
  // Past the "who's using?" step: every route is checked against the active profile's access.
  return <ModuleGuard>{children}</ModuleGuard>;
}

function WhoUsing({ members, onPick }: { members: Member[]; onPick: (id: string) => void }) {
  return (
    <main className="min-h-screen bg-background text-foreground">
      <div className="mx-auto max-w-md px-4 pb-10 pt-[max(2.5rem,env(safe-area-inset-top))]">
        <header className="mb-6 text-center">
          <h1 className="text-[1.75rem] font-bold tracking-tight">Who&apos;s using?</h1>
          <p className="mt-1 text-sm text-muted-foreground">யார் பயன்படுத்துகிறீர்கள்?</p>
        </header>
        <div className="grid grid-cols-2 gap-4">
          {members.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => onPick(m.id)}
              className="flex flex-col items-center gap-3 rounded-3xl bg-card p-5 transition-transform active:scale-[0.97]"
            >
              <span className="flex h-[72px] w-[72px] items-center justify-center rounded-full bg-tint text-4xl">{m.emoji}</span>
              <span className="text-lg font-semibold leading-tight">{m.name}</span>
            </button>
          ))}
        </div>
      </div>
    </main>
  );
}
