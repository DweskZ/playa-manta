/** Rock, paper, scissors: the panel where a player picks a hand. */
export const HANDS = {
  piedra: { icon: '✊', name: 'Piedra', beats: 'tijera' },
  papel: { icon: '✋', name: 'Papel', beats: 'piedra' },
  tijera: { icon: '✌️', name: 'Tijera', beats: 'papel' },
} as const;
export type Hand = keyof typeof HANDS;
const ALL = Object.keys(HANDS) as Hand[];

export const isHand = (value: unknown): value is Hand => typeof value === 'string' && Object.hasOwn(HANDS, value);
export const randomHand = (): Hand => ALL[Math.floor(Math.random() * ALL.length)]!;

export function createDuelPanel(root: HTMLElement) {
  const panel = document.createElement('div');
  panel.className = 'pm-duel pm-paper';
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', 'Piedra, papel o tijera');
  panel.hidden = true;
  const title = document.createElement('p');
  title.className = 'pm-duel__title';
  const hands = document.createElement('div');
  hands.className = 'pm-duel__hands';
  const cancel = document.createElement('button');
  cancel.type = 'button';
  cancel.className = 'pm-btn';
  cancel.textContent = 'Ahora no';
  panel.append(title, hands, cancel);
  root.append(panel);

  let finish: (hand: Hand | null) => void = () => {};
  for (const hand of ALL) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'pm-btn';
    const icon = document.createElement('span');
    icon.className = 'pm-duel__icon';
    icon.textContent = HANDS[hand].icon;
    button.append(icon, HANDS[hand].name);
    button.addEventListener('click', () => finish(hand));
    hands.append(button);
  }
  cancel.addEventListener('click', () => finish(null));
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !panel.hidden) finish(null);
  });

  return {
    /** Resolves with the hand, or null when the player declines or time runs out. */
    ask(text: string, seconds: number): Promise<Hand | null> {
      finish(null);
      title.textContent = text;
      panel.hidden = false;
      return new Promise((resolve) => {
        const timer = window.setTimeout(() => finish(null), seconds * 1000);
        finish = (hand) => {
          clearTimeout(timer);
          finish = () => {};
          panel.hidden = true;
          resolve(hand);
        };
      });
    },
  };
}
