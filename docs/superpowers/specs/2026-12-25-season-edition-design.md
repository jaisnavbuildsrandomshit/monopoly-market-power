# The season edition: design

Date: 2026-12-25. The owner said: "This is the base. Take it as far as you can. You can change anything and everything", and left
the choices to us. Work happens on `claude/season`; nothing goes to the live page before the owner has tried a preview and said yes.

## What for

A person who opens the page on a phone or a computer should be laughing within a minute, understand what to do without reading,
have a real chance to win until the last round, learn microeconomics by getting it wrong, and want another game tomorrow.
The look stays: clean, smooth, slightly cartoonish realism in a casino above a city. It stays a browser game and a board game.

## What we measured in the casino edition (thousands of computer games)

| | Quick, 4 seats | Standard, 4 seats | Long, 4 seats |
|---|---|---|---|
| games with a bankruptcy | 60 % | 94 % | 99 % |
| the person at the table goes bankrupt | 19 % | 47 % | 63 % |
| and then watches (typical / worst tenth) | 57 s / 141 s | 116 s / 275 s | 140 s / 390 s |
| whoever is last at half time wins | 10.5 % | 4.6 % | 5.0 % |
| leader at half time wins | 48 % | 62 % | 65 % |
| runner-up within 10 % at the end | 15 % | 6 % | 3 % |

- Playing only with the gold button wins 2.8 % of Quick games (an even share is 25 %); adding "expand" and "build" makes it 10 %.
  Plants decide games, and nothing tells a newcomer so.
- Trades (10 points of win chance each) and big rents move a game. Most cards move nothing (60 to 95 % change the odds by less than a
  point), and so do most spins of the wheel, for 29 seconds of screen time a game. "Nothing happens" costs 31 seconds a game.
- Phones: the chips at the top cover the rival's face, hints collide with the dealer's tip, the board is small and dark.
- Rivals look into your eyes only 15 to 43 % of the time while the game waits for you.
- Rules: a set completed through a bankruptcy is never announced; a swap can announce a monopoly that does not exist; a malformed message
  from a guest can throw inside the host's rules.

## The pillars

1. **Standoffs.** Every third round (2, 5, 8, 11) the bell rings and the whole table plays one short game of secret choice from game theory:
   first anybody may promise something, then all choose at once, then the cards are turned over together. Eight of them. Rivals keep or break
   their word in character, and the table remembers. Frame: `engine/standoffs.ts`.
2. **A fair fight to the end.** Nobody sits out a short game; the lead changes hands; a newcomer following the gold button has a decent game.
   Cards, wheel and skills do something you notice, or they go.
3. **Career, tonight's table, results as a show.** A chain of short nights with goals and stars that also teaches the game; one shared table a day with
   an odd house rule and a result to share; the last minute of a game as a show with awards and what you learned.
4. **Phones first.** Faces free, board readable, thumbs in reach, portrait and landscape.
5. **Music and sound worth having on.** An adaptive lounge score made in code, better effects, distinct voices, a clean mix.
6. **People who feel alive.** Eye contact, banter with each other, grudges and friendships that show, no clipping, no popping.
7. **Fast and robust.** Smooth on an average phone, instant on the second visit, online tables that survive lost connections.

## Targets

| | today | wanted |
|---|---|---|
| person knocked out, Quick / Standard | 19 % / 47 % | under 3 % / under 10 % |
| last at half time wins, Quick / Standard | 10.5 % / 4.6 % | at least 15 % / 12 % |
| leader at half time wins, Quick / Standard | 48 % / 62 % | at most 45 % / 50 % |
| runner-up within 10 %, Quick | 15 % | at least 25 % |
| gold button only wins, Quick | 2.8 % | at least 12 % |
| each character's share of wins | 22 to 29 % | 20 to 30 % |
| a Quick game for a person | 6 to 8 min | 6 to 8 min |
| Low and Medium against the comic edition | 1.2 / 1.1 times slower | not slower |

## How it is built

Two builders work side by side, each on their own branch and in their own working copy, one work package after the other; the lead reviews
and merges. `rules` owns the rules, the modes, the dialogs that belong to them, and online play. `stage` owns the scene, the camera, the HUD and its
styles, sound, people and speed. Every package ends with everything green, so the branch could be released after each one.

Save games, profiles and settings from today keep working. Online rooms get a new prefix because the state changes. All art, sound and words are our own.
