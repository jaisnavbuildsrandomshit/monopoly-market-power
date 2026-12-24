import { Component, type ReactNode } from 'react';

// Something went wrong while drawing: show `instead` rather than an empty page. The game itself is saved after every move.

export class Rescue extends Component<{ children: ReactNode; instead: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.instead : this.props.children;
  }
}

/** The last resort, when the interface itself failed. */
export function Turbulence() {
  return (
    <div className="gl-notice" role="alert">
      <p>Turbulence! Something went wrong, but your game is saved: reload, then press Continue.</p>
      <button className="btn primary" onClick={() => location.reload()}>
        Reload
      </button>
    </div>
  );
}
