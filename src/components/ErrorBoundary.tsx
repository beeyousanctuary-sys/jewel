import { Component, type ErrorInfo, type ReactNode } from 'react';

type Props = { children: ReactNode };
type State = { error: Error | null };

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('JWLR render error', error, info.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <main className="mx-auto flex min-h-screen w-full max-w-xl items-center px-5 py-16 text-[#F8F6F0]">
        <div className="w-full rounded-2xl border border-zinc-800 bg-zinc-950/80 p-6">
          <p className="text-[10px] uppercase tracking-[.2em] text-amber-200/80">Atelier interrupted</p>
          <h1 className="mt-2 font-serif text-4xl text-stone-100">This screen could not be shown.</h1>
          <p className="mt-3 text-sm leading-6 text-stone-400">Reload the studio. Saved pieces stay in this browser. If it keeps happening, clear the session from the menu after the page recovers.</p>
          <button type="button" onClick={() => window.location.reload()} className="mt-6 rounded bg-gradient-to-r from-[#8C6D32] via-[#C8A252] to-[#8C6D32] px-5 py-3 text-[10px] font-semibold uppercase tracking-[.16em] text-[#181614]">Reload studio</button>
        </div>
      </main>
    );
  }
}
