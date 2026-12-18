import { useSignals } from '@preact/signals-react/runtime';
import type { ErrorInfo, ReactNode } from 'react';
import { Component, Suspense, useLayoutEffect } from 'react';

import { noteError } from '../storage/errLog.ts';

import { errorContext } from './errorContext.ts';
import { pages } from './pageRegistry.ts';
import { isModuleLoadError, reloadOnce } from './pageReload.ts';
import { blankedNavigation } from './parityHook.ts';
import { navigation, scrollBack } from './router.ts';
import type { ViewName } from './routing.ts';
import { VIEW_NAMES } from './routing.ts';
import { UiEditScopeContext } from './uiEdit/scope.ts';

/**
 * The current screen, remounted on every `go` (legacy views were re-rendered
 * from scratch), loaded lazily and isolated by an error boundary.
 * @returns The page element.
 */
export function PageHost() {
  useSignals();
  const current = navigation.value;
  useLayoutEffect(() => {
    globalThis.scrollTo(0, 0);
    // Back on a list: where it was (Corban, 29/11).
    if (current.scroll) scrollBack(current.scroll);
  }, [current.id, current.scroll]);
  if (current.id === 0 || !isViewName(current.view)) return null;
  if (blankedNavigation.value === current.id) return null;
  const Page = pages[current.view];
  return (
    <PageBoundary key={current.id} view={current.view}>
      <UiEditScopeContext value="view">
        <Suspense fallback={null}>
          <Page arg={current.arg} from={current.from} />
        </Suspense>
      </UiEditScopeContext>
    </PageBoundary>
  );
}

interface PageBoundaryProps {
  view: string;
  children: ReactNode;
}

interface PageBoundaryState {
  /** What the page threw, `null` while it works. */
  error: Error | null;
  /** NavIn reloads itself: nothing to show meanwhile. */
  reloading: boolean;
}

/**
 * Keeps the chrome alive when a page throws while loading or rendering. A
 * page file that could not be fetched reloads NavIn once, back on the same
 * screen; otherwise the page says it failed and why, never an empty page.
 */
class PageBoundary extends Component<PageBoundaryProps, PageBoundaryState> {
  override state: PageBoundaryState = { error: null, reloading: false };

  static getDerivedStateFromError(error: unknown): Partial<PageBoundaryState> {
    return { error: error instanceof Error ? error : new Error(String(error)) };
  }

  override componentDidCatch(error: unknown, info: ErrorInfo): void {
    noteError(
      `page ${this.props.view}: ${error instanceof Error ? error.message : String(error)}`,
      info.componentStack?.split('\n', 2)[1]?.trim() ?? '',
      errorContext,
    );
    if (isModuleLoadError(error) && reloadOnce()) {
      this.setState({ reloading: true });
    }
  }

  override render(): ReactNode {
    const { error, reloading } = this.state;
    if (!error) return this.props.children;
    if (reloading) return null;
    return <PageFailed view={this.props.view} error={error} />;
  }
}

/**
 * A page that failed: what to do, then the error itself, to pass on.
 * @param props - Component props.
 * @param props.view - Screen name.
 * @param props.error - What it threw.
 * @returns The notice.
 */
export function PageFailed({ view, error }: { view: string; error: Error }) {
  return (
    <div className="empty-state page-failed" role="alert">
      ⚠️ Cet écran n’a pas pu s’ouvrir. Fermez NavIn puis rouvrez-le.
      <small data-no-hr>
        {view} : {error.message}
      </small>
    </div>
  );
}

function isViewName(view: string): view is ViewName {
  return (VIEW_NAMES as readonly string[]).includes(view);
}
