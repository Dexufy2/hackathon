import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Banner } from '@components/Banner/Banner';
import { Button } from '@components/ui/button';
import { strings } from './story';

// Catches anything the game throws while loading or drawing (Phaser failing to load, no WebGL or canvas, a scene error)
// and shows one plain line instead, so the rest of the app carries on.

interface GameBoundaryProps { children: ReactNode; onBack: () => void }

export class GameBoundary extends Component<GameBoundaryProps, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Policy World failed', error, info.componentStack);
  }

  render(): ReactNode {
    if (!this.state.failed) return this.props.children;
    const words = strings('en');
    return <Banner tone="blocked" title={words['load.error']} actions={<Button onClick={this.props.onBack}>{words['pause.back']}</Button>} />;
  }
}
