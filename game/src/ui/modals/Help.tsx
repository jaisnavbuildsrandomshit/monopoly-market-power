import { useGame } from '../../store/gameStore';
import { IconClose } from '../icons';

export function HelpPanel() {
  const openPanel = useGame((s) => s.openPanel);
  return (
    <aside className="side-panel help" aria-label="How to play">
      <header>
        <h3>How to play</h3>
        <button className="icon-btn" onClick={() => openPanel(null)} aria-label="Close">
          <IconClose />
        </button>
      </header>
      <ol className="steps">
        <li>
          <strong>The opening deal.</strong> Everybody starts with two firms of about equal worth. Turn it off in the game setup for a slower start.
        </li>
        <li>
          <strong>Roll and move.</strong> Doubles roll again; three doubles in a row send you to Antitrust Court.
        </li>
        <li>
          <strong>Buy firms or auction them.</strong> Decline a purchase and everyone submits one sealed bid. The winner pays the second-highest bid.
        </li>
        <li>
          <strong>Play your tricks.</strong> The cards above the buttons are yours, one a turn: cut a rival’s power, take over a firm, pick your next roll. Payday brings another, or two if you are last. A good lawyer stops the next trick aimed at whoever holds one, and nobody forgets who played what.
        </li>
        <li>
          <strong>Use your signature skill.</strong> Every character has one big move, from round 2 on: the gold medal next to your cards. Zara flies twice, Ruby lifts a card, Brick triples his rents, Vik builds anywhere at half price, Odile takes half of a rival’s rents, and Lucien taxes everybody. Then it recharges for a few rounds. Your rivals use theirs on you.
        </li>
        <li>
          <strong>Market structure sets prices.</strong> While any firm in an industry is unowned, rent stays at the competitive price. Split an industry with rivals and you are an oligopoly: collude or compete. Own all of it and you are a monopoly.
        </li>
        <li>
          <strong>Monopolies set their price</strong> on a live demand curve. Profit from the wider market peaks where marginal revenue equals marginal cost; pricing higher squeezes rivals but loses profit and builds regulatory heat.
        </li>
        <li>
          <strong>Build plants</strong> on monopolies to raise rent. Each plant has upkeep at payday, and after the third, returns diminish.
        </li>
        <li>
          <strong>Payday</strong> at Opening Bell: $200 wage plus economic profit, minus upkeep. Open markets earn zero economic profit.
        </li>
        <li>
          <strong>Grow early.</strong> With opening firms and table events, use one expansion in rounds 2–4. Plants add 15% to developed rents. Two different visitors in a round earn you $35. Every third round, supply three industries for $60.
        </li>
        <li>
          <strong>Watch the Market Wheel.</strong> It spins every round and changes one thing for everybody, from double rents to business grants. Whoever runs away with the lead gets a bounty on their head.
        </li>
        <li>
          <strong>Mind the regulator</strong> (full rules only). At 100 heat you are fined, sent to court and put under a consent decree.
        </li>
        <li>
          <strong>Win</strong> by being the last firm standing, or the richest when the last round ends. In that round every rent is doubled.
        </li>
      </ol>
      <p className="note">You sit at your own side of the table. Move the mouse or drag to look around, scroll or pinch to lean in, R looks back at the board and V stands you up over the table. Grab the dice, shake them and throw them, or just press Roll dice.</p>
      <p className="note">Keys: Space rolls or ends your turn (and hurries your rivals along), B buys, A sends to auction, Esc closes a panel, C opens the codex.</p>
    </aside>
  );
}
