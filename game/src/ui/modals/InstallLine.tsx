import { install, useInstall } from '../../pwa/install';

/** The one place the game offers to be installed. */
export function InstallLine() {
  const { prompt, ios } = useInstall();
  if (prompt) {
    return (
      <button className="btn" onClick={install}>
        Install the game on this device
      </button>
    );
  }
  return ios ? <p className="note">To install: tap your browser’s Share button, then “Add to Home Screen”.</p> : null;
}
