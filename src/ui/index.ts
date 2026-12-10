import './styles.css';
import QRCode from 'qrcode';
import {
  CHAT_MAX,
  HAIRS,
  type Hair,
  NAME_MAX,
  SHIRT_COLORS,
  SHORTS_COLORS,
  SHOP,
  type Boat,
  type ItemId,
  type LeaderRow,
  type Look,
  type UI,
  type UIHandlers,
  type Wardrobe,
} from '../contracts';
import { isMuted, setMuted } from '../sound';

const HAIR_NAMES: Record<Hair, string> = { corto: 'Corto', largo: 'Largo', monos: 'Moños', rizado: 'Rizado' };

/** Each one travels as a chat message and the character acts it out. */
const REACTIONS = [
  ['😂', 'Reír'],
  ['😍', 'Enamorarse'],
  ['😮', 'Sorprenderse'],
  ['😢', 'Llorar'],
  ['💃', 'Bailar'],
] as const;
const VOTE_URL = 'https://supabase.com/builderday/city/manta/p/playa-manta';
import { drawFishIcon, drawShopItem } from './shop-art';

export type { UI } from '../contracts';

type LabelEntry = {
  root: HTMLDivElement;
  nameEl: HTMLSpanElement;
  bubbleEl: HTMLDivElement;
  bubbleTimer: ReturnType<typeof setTimeout> | null;
};

function createEl<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  attrs?: Record<string, string>,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (attrs) {
    for (const [key, value] of Object.entries(attrs)) {
      node.setAttribute(key, value);
    }
  }
  return node;
}

function setText(node: HTMLElement, text: string): void {
  node.textContent = text;
}

function buildColorSwatches(
  name: string,
  colors: readonly string[],
  selected: string,
  onChange: (color: string) => void,
): HTMLFieldSetElement {
  const field = createEl('fieldset', 'pm-dialog__swatches');
  field.setAttribute('role', 'radiogroup');
  for (const color of colors) {
    const label = createEl('label', 'pm-swatch');
    const input = createEl('input') as HTMLInputElement;
    input.type = 'radio';
    input.name = name;
    input.value = color;
    input.checked = color === selected;
    const chip = createEl('span', 'pm-swatch__chip');
    chip.style.backgroundColor = color;
    input.addEventListener('change', () => {
      if (input.checked) onChange(color);
    });
    label.append(input, chip);
    field.append(label);
  }
  return field;
}

async function qrDataUrl(url: string, width: number): Promise<string> {
  return QRCode.toDataURL(url, {
    width,
    margin: 2,
    color: { dark: '#1a1a1a', light: '#ffffff' },
    errorCorrectionLevel: 'M',
  });
}

export function createUI(root: HTMLElement, opts: { tv: boolean; url: string }): UI {
  root.replaceChildren();

  const labelsLayer = createEl('div', 'pm-labels');
  const labelCache = new Map<string, LabelEntry>();

  const connectionBar = createEl('div', 'pm-connection pm-paper');
  connectionBar.hidden = true;

  const partyEl = createEl('div', 'pm-party pm-wood pm-title');
  partyEl.hidden = true;
  let partyTimer: ReturnType<typeof setTimeout> | null = null;

  const toastsEl = createEl('div', 'pm-toasts');
  toastsEl.setAttribute('aria-live', 'polite');
  toastsEl.setAttribute('aria-relevant', 'additions');

  function pushToast(text: string): void {
    const items = [...toastsEl.children];
    while (items.length >= 3) {
      items.shift()?.remove();
    }
    const el = createEl('div', 'pm-toast pm-wood');
    setText(el, text);
    toastsEl.append(el);
    window.setTimeout(() => {
      el.remove();
    }, 3200);
  }

  let entryPanel: HTMLDivElement | null = null;
  let nameInput: HTMLInputElement | null = null;
  let entryErrorEl: HTMLParagraphElement | null = null;
  let submitBtn: HTMLButtonElement | null = null;
  let voteAsked = false;
  let hairButtons: HTMLButtonElement[] = [];
  const showHair = (): void =>
    hairButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(HAIRS[i] === entryLook.hair)));
  let entryResolve: ((v: { name: string; look: Look }) => void) | null = null;
  let entryLook: Look = {
    shirt: SHIRT_COLORS[0],
    shorts: SHORTS_COLORS[0],
    top: 'plain',
    hat: 'toquilla',
  };

  let hud: HTMLDivElement | null = null;
  let tvPanel: HTMLDivElement | null = null;
  let handlers: UIHandlers | null = null;

  let boatProgressFill: HTMLDivElement | null = null;
  let boatMeta: HTMLParagraphElement | null = null;
  let tvBoatProgressFill: HTMLDivElement | null = null;
  let tvBoatMeta: HTMLParagraphElement | null = null;

  let onlineEl: HTMLSpanElement | null = null;
  let onlineHint: HTMLParagraphElement | null = null;
  let tvOnlineEl: HTMLSpanElement | null = null;

  let leadersList: HTMLUListElement | null = null;
  let tvLeadersList: HTMLUListElement | null = null;
  let leadersSelfId: string | null = null;

  let chatInput: HTMLInputElement | null = null;
  let lastChatSent = 0;

  let qrBackdrop: HTMLDivElement | null = null;
  let shopBackdrop: HTMLDivElement | null = null;
  let shopGridEl: HTMLDivElement | null = null;
  let shopBalanceRow: HTMLDivElement | null = null;
  let shopSwatchesWrap: HTMLDivElement | null = null;
  let shopColorHint: HTMLParagraphElement | null = null;
  let shopBtn: HTMLButtonElement | null = null;
  let shopKeyHandler: ((e: KeyboardEvent) => void) | null = null;
  let wardrobe: Wardrobe = {
    tunas: 0,
    owned: [],
    look: { ...entryLook },
  };
  const buyPending = new Set<ItemId>();

  function formatAtunCount(n: number): string {
    return n === 1 ? '1 atún' : `${n} atunes`;
  }

  function updateShopBtnLabel(): void {
    if (!shopBtn) return;
    setText(shopBtn, `Tienda · ${wardrobe.tunas}`);
  }

  function applyLook(look: Look): void {
    wardrobe = { ...wardrobe, look: { ...look } };
    handlers?.onLook(wardrobe.look);
  }

  function mountBase(): void {
    root.append(labelsLayer, connectionBar, partyEl, toastsEl);
  }

  function buildEntry(): void {
    if (opts.tv) return;

    entryPanel = createEl('div', 'pm-entry pm-paper pm-interactive');
    const title = createEl('h1', 'pm-entry__title pm-title');
    setText(title, 'Playa Manta');
    const tagline = createEl('p', 'pm-entry__tagline');
    setText(tagline, 'La capital mundial del atún, en vivo');

    const nameLabel = createEl('label', 'pm-entry__label');
    setText(nameLabel, 'Tu nombre');
    const nameId = 'pm-entry-name';
    nameLabel.setAttribute('for', nameId);

    nameInput = createEl('input', 'pm-entry__input') as HTMLInputElement;
    nameInput.id = nameId;
    nameInput.type = 'text';
    nameInput.autocomplete = 'off';
    nameInput.maxLength = NAME_MAX;
    nameInput.placeholder = 'Ej. Marina';

    const shirtLegend = createEl('p', 'pm-entry__label');
    setText(shirtLegend, 'Color de camisa');
    const shirtField = buildColorSwatches('pm-shirt-entry', SHIRT_COLORS, entryLook.shirt, (c) => {
      entryLook = { ...entryLook, shirt: c };
    });
    shirtField.className = 'pm-entry__swatches';

    const hairLegend = createEl('p', 'pm-entry__label');
    setText(hairLegend, 'Peinado');
    const hairField = createEl('div', 'pm-hair');
    hairField.setAttribute('role', 'group');
    hairField.setAttribute('aria-label', 'Peinado');
    hairButtons = HAIRS.map((hair) => {
      const button = createEl('button', 'pm-btn');
      button.type = 'button';
      setText(button, HAIR_NAMES[hair]);
      button.addEventListener('click', () => {
        entryLook = { ...entryLook, hair };
        showHair();
      });
      return button;
    });
    hairField.append(...hairButtons);

    entryErrorEl = createEl('p', 'pm-entry__error');

    submitBtn = createEl('button', 'pm-btn pm-btn--coral pm-entry__submit pm-interactive');
    submitBtn.type = 'button';
    setText(submitBtn, 'Entrar a la playa');
    submitBtn.addEventListener('click', () => trySubmitEntry());

    nameInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        trySubmitEntry();
      }
    });

    entryPanel.append(
      title,
      tagline,
      nameLabel,
      nameInput,
      shirtLegend,
      shirtField,
      hairLegend,
      hairField,
      entryErrorEl,
      submitBtn,
    );
    root.append(entryPanel);
  }

  function trySubmitEntry(): void {
    if (!nameInput || !entryResolve) return;
    const raw = nameInput.value.trim();
    if (raw.length < 1) {
      if (entryErrorEl) setText(entryErrorEl, 'Escribe un nombre para entrar.');
      return;
    }
    const name = raw.slice(0, NAME_MAX);
    if (entryErrorEl) setText(entryErrorEl, '');
    const resolve = entryResolve;
    entryResolve = null;
    resolve({ name, look: { ...entryLook } });
  }

  function renderLeaderRows(list: HTMLUListElement, rows: LeaderRow[], limit: number, selfId: string | null): void {
    list.replaceChildren();
    const slice = rows.slice(0, limit);
    slice.forEach((row, index) => {
      const li = createEl('li', 'pm-leaders__row');
      if (selfId && row.id === selfId) li.classList.add('pm-leaders__row--self');
      const rank = createEl('span');
      setText(rank, String(index + 1));
      const chip = createEl('span', 'pm-leaders__chip');
      chip.style.backgroundColor = row.shirt;
      const name = createEl('span');
      setText(name, row.name);
      const tunas = createEl('span');
      setText(tunas, String(row.tunas));
      li.append(rank, chip, name, tunas);
      list.append(li);
    });
  }

  function buildHud(): void {
    hud = createEl('div', 'pm-hud');
    hud.hidden = true;

    const topLeft = createEl('div', 'pm-hud__top-left');
    const boatSign = createEl('div', 'pm-boat-sign pm-wood');
    const boatTitle = createEl('h2', 'pm-boat-sign__title pm-title');
    setText(boatTitle, 'Lancha de la playa');
    const progress = createEl('div', 'pm-progress');
    boatProgressFill = createEl('div', 'pm-progress__fill');
    progress.append(boatProgressFill);
    boatMeta = createEl('p', 'pm-boat-sign__meta');
    boatSign.append(boatTitle, progress, boatMeta);
    const soundBtn = createEl('button', 'pm-btn pm-sound');
    soundBtn.type = 'button';
    const showSound = (): void => {
      setText(soundBtn, isMuted() ? 'Sonido: no' : 'Sonido: sí');
      soundBtn.setAttribute('aria-pressed', String(!isMuted()));
    };
    showSound();
    soundBtn.addEventListener('click', () => {
      setMuted(!isMuted());
      showSound();
    });
    topLeft.append(boatSign, soundBtn);

    const topRight = createEl('div', 'pm-hud__top-right pm-interactive');
    const onlinePaper = createEl('div', 'pm-online pm-paper');
    onlineEl = createEl('span');
    onlineHint = createEl('p', 'pm-online__hint');
    onlineHint.hidden = true;
    onlinePaper.append(onlineEl, onlineHint);

    const leadersPanel = createEl('div', 'pm-leaders pm-paper');
    const leadersToggle = createEl('button', 'pm-btn pm-leaders-toggle pm-interactive');
    leadersToggle.type = 'button';
    setText(leadersToggle, 'Pesca del día');
    leadersToggle.addEventListener('click', () => {
      leadersPanel.classList.toggle('pm-leaders--open');
    });

    const leadersTitle = createEl('h2', 'pm-leaders__title pm-title');
    setText(leadersTitle, 'Pesca del día');
    leadersList = createEl('ul', 'pm-leaders__list');
    leadersPanel.append(leadersToggle, leadersTitle, leadersList);
    topRight.append(onlinePaper, leadersPanel);

    const bottom = createEl('div', 'pm-hud__bottom pm-interactive');
    const chatBar = createEl('div', 'pm-chat-bar');
    chatInput = createEl('input', 'pm-chat-bar__input') as HTMLInputElement;
    chatInput.type = 'text';
    chatInput.maxLength = CHAT_MAX;
    chatInput.placeholder = 'Escribe, o pregúntale a Capi…';
    const sendBtn = createEl('button', 'pm-btn pm-btn--teal');
    sendBtn.type = 'button';
    setText(sendBtn, 'Enviar');

    const sendChat = (): void => {
      if (!chatInput || !handlers) return;
      const now = Date.now();
      if (now - lastChatSent < 1000) return;
      const text = chatInput.value.trim();
      if (!text) return;
      lastChatSent = now;
      chatInput.value = '';
      handlers.onChat(text.slice(0, CHAT_MAX));
    };

    chatInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        sendChat();
      }
    });
    sendBtn.addEventListener('click', sendChat);

    chatBar.append(chatInput, sendBtn);

    const actions = createEl('div', 'pm-actions');
    const waveBtn = createEl('button', 'pm-btn');
    waveBtn.type = 'button';
    setText(waveBtn, '¡Ola!');
    waveBtn.addEventListener('click', () => handlers?.onWave());

    const qrBtn = createEl('button', 'pm-btn');
    qrBtn.type = 'button';
    setText(qrBtn, 'QR');
    qrBtn.addEventListener('click', () => openQrDialog());

    shopBtn = createEl('button', 'pm-btn pm-btn--shop');
    shopBtn.type = 'button';
    updateShopBtnLabel();
    shopBtn.addEventListener('click', () => openShopDialog());

    const voteLink = createEl('a', 'pm-btn pm-vote');
    voteLink.href = VOTE_URL;
    voteLink.target = '_blank';
    voteLink.rel = 'noopener';
    setText(voteLink, 'Votar');

    actions.append(waveBtn, qrBtn, shopBtn, voteLink);
    const reactions = createEl('div', 'pm-reactions');
    for (const [emoji, label] of REACTIONS) {
      const button = createEl('button', 'pm-btn');
      button.type = 'button';
      button.setAttribute('aria-label', label);
      setText(button, emoji);
      button.addEventListener('click', () => handlers?.onChat(emoji));
      reactions.append(button);
    }
    bottom.append(reactions, chatBar, actions);

    hud.append(topLeft, topRight, bottom);
    root.append(hud);
  }

  function buildTv(): void {
    tvPanel = createEl('div', 'pm-tv');
    tvPanel.hidden = true;

    const boatSign = createEl('div', 'pm-tv__boat pm-boat-sign pm-wood');
    const boatTitle = createEl('h2', 'pm-boat-sign__title pm-title');
    setText(boatTitle, 'Lancha de la playa');
    const progress = createEl('div', 'pm-progress');
    tvBoatProgressFill = createEl('div', 'pm-progress__fill');
    progress.append(tvBoatProgressFill);
    tvBoatMeta = createEl('p', 'pm-boat-sign__meta');
    boatSign.append(boatTitle, progress, tvBoatMeta);

    const leaders = createEl('div', 'pm-tv__leaders pm-leaders pm-paper');
    const leadersTitle = createEl('h2', 'pm-leaders__title pm-title');
    setText(leadersTitle, 'Pesca del día');
    tvLeadersList = createEl('ul', 'pm-leaders__list');
    leaders.append(leadersTitle, tvLeadersList);

    const side = createEl('div', 'pm-tv__side');
    const onlinePaper = createEl('div', 'pm-tv__online pm-paper');
    tvOnlineEl = createEl('span');
    onlinePaper.append(tvOnlineEl);
    const qrWrap = createEl('div', 'pm-tv__qr-wrap');
    const qrImg = createEl('img', '', { alt: 'Código QR para entrar a la playa' });
    const qrCaption = createEl('p', 'pm-tv__qr-caption pm-title');
    setText(qrCaption, 'Escanea y entra a la playa');
    qrWrap.append(qrImg);
    side.append(onlinePaper, qrWrap, qrCaption);

    void qrDataUrl(opts.url, 512).then((src) => {
      qrImg.setAttribute('src', src);
    });

    tvPanel.append(boatSign, leaders, side);
    root.append(tvPanel);
  }

  function openQrDialog(): void {
    if (qrBackdrop) closeQrDialog();
    qrBackdrop = createEl('div', 'pm-dialog-backdrop pm-interactive');
    qrBackdrop.setAttribute('role', 'presentation');
    const dialog = createEl('div', 'pm-dialog pm-paper', {
      role: 'dialog',
      'aria-modal': 'true',
      'aria-labelledby': 'pm-qr-title',
    });
    const title = createEl('h2', 'pm-dialog__title pm-title');
    title.id = 'pm-qr-title';
    setText(title, 'Invitar a la playa');
    const qrBox = createEl('div', 'pm-dialog__qr');
    const img = createEl('img', '', { alt: 'Código QR' });
    qrBox.append(img);
    void qrDataUrl(opts.url, 280).then((src) => img.setAttribute('src', src));

    const actions = createEl('div', 'pm-dialog__actions');
    const copyBtn = createEl('button', 'pm-btn pm-btn--teal');
    copyBtn.type = 'button';
    setText(copyBtn, 'Copiar enlace');
    copyBtn.addEventListener('click', () => {
      void navigator.clipboard.writeText(opts.url);
      pushToast('Enlace copiado');
    });
    const closeBtn = createEl('button', 'pm-btn');
    closeBtn.type = 'button';
    setText(closeBtn, 'Cerrar');
    closeBtn.addEventListener('click', () => closeQrDialog());
    actions.append(copyBtn, closeBtn);

    dialog.append(title, qrBox, actions);
    qrBackdrop.append(dialog);
    qrBackdrop.addEventListener('click', (e) => {
      if (e.target === qrBackdrop) closeQrDialog();
    });
    root.append(qrBackdrop);
    closeBtn.focus();
  }

  function closeQrDialog(): void {
    qrBackdrop?.remove();
    qrBackdrop = null;
  }

  function itemWorn(id: ItemId, slot: 'top' | 'hat', look: Look): boolean {
    return slot === 'top' ? look.top === id : look.hat === id;
  }

  function buildShopGrid(): void {
    if (!shopGridEl) return;
    shopGridEl.replaceChildren();
    const look = wardrobe.look;
    for (const item of SHOP) {
      const card = createEl('article', 'pm-shop-card');
      if (itemWorn(item.id, item.slot, look)) card.classList.add('pm-shop-card--worn');

      const preview = createEl('canvas', 'pm-shop-card__art');
      preview.width = 24;
      preview.height = 24;
      drawShopItem(preview, item.id);

      const name = createEl('p', 'pm-shop-card__name');
      setText(name, item.name);

      const action = createEl('button', 'pm-btn pm-btn--shop-action');
      action.type = 'button';
      const owned = wardrobe.owned.includes(item.id);
      const worn = itemWorn(item.id, item.slot, look);
      const pending = buyPending.has(item.id);

      if (worn) {
        setText(action, 'Quitar');
        action.classList.add('pm-btn--supabase');
        action.addEventListener('click', () => {
          const next: Look = { ...wardrobe.look };
          if (item.slot === 'top') next.top = 'plain';
          else next.hat = 'toquilla';
          applyLook(next);
          refreshShopDialog();
        });
      } else if (owned) {
        setText(action, 'Poner');
        action.addEventListener('click', () => {
          const next: Look = { ...wardrobe.look };
          if (item.slot === 'top') next.top = item.id as Look['top'];
          else next.hat = item.id as Look['hat'];
          applyLook(next);
          refreshShopDialog();
        });
      } else if (wardrobe.tunas >= item.price) {
        setText(action, `Comprar · ${formatAtunCount(item.price)}`);
        action.classList.add('pm-btn--supabase');
        action.disabled = pending;
        action.addEventListener('click', () => {
          if (!handlers || buyPending.has(item.id)) return;
          buyPending.add(item.id);
          action.disabled = true;
          handlers.onBuy(item.id);
        });
      } else {
        const missing = item.price - wardrobe.tunas;
        setText(action, `Te faltan ${missing}`);
        action.disabled = true;
      }

      card.append(preview, name, action);
      shopGridEl.append(card);
    }
  }

  function buildShopSwatches(): void {
    if (!shopSwatchesWrap) return;
    shopSwatchesWrap.replaceChildren();
    const look = wardrobe.look;

    const shirtTitle = createEl('p', 'pm-dialog__section-title');
    setText(shirtTitle, 'Camisa');
    const shirtField = buildColorSwatches('pm-shirt-shop', SHIRT_COLORS, look.shirt, (c) => {
      applyLook({ ...wardrobe.look, shirt: c });
      refreshShopDialog();
    });

    const shortsTitle = createEl('p', 'pm-dialog__section-title');
    setText(shortsTitle, 'Pantalón');
    const shortsField = buildColorSwatches('pm-shorts-shop', SHORTS_COLORS, look.shorts, (c) => {
      applyLook({ ...wardrobe.look, shorts: c });
      refreshShopDialog();
    });

    shopSwatchesWrap.append(shirtTitle, shirtField, shortsTitle, shortsField);
  }

  function refreshShopDialog(): void {
    if (shopBalanceRow) {
      const fish = shopBalanceRow.querySelector('canvas');
      const label = shopBalanceRow.querySelector('.pm-shop-balance__text');
      if (label) setText(label as HTMLElement, `Tienes ${formatAtunCount(wardrobe.tunas)}`);
      if (fish instanceof HTMLCanvasElement) drawFishIcon(fish);
    }
    buildShopGrid();
    buildShopSwatches();
    if (shopColorHint) {
      shopColorHint.hidden = wardrobe.look.top === 'plain';
    }
    updateShopBtnLabel();
  }

  function openShopDialog(): void {
    if (shopBackdrop) closeShopDialog();
    shopBackdrop = createEl('div', 'pm-dialog-backdrop pm-interactive');
    const dialog = createEl('div', 'pm-dialog pm-dialog--shop', {
      role: 'dialog',
      'aria-modal': 'true',
      'aria-labelledby': 'pm-shop-title',
    });

    const header = createEl('header', 'pm-shop-header');
    const title = createEl('h2', 'pm-shop-header__title pm-title');
    title.id = 'pm-shop-title';
    setText(title, 'Tienda Supabase');
    const tagline = createEl('p', 'pm-shop-header__tagline');
    setText(tagline, 'Paga con los atunes que pescas');
    shopBalanceRow = createEl('div', 'pm-shop-balance');
    const fishCanvas = createEl('canvas', 'pm-shop-balance__fish');
    fishCanvas.width = 12;
    fishCanvas.height = 10;
    drawFishIcon(fishCanvas);
    const balanceText = createEl('span', 'pm-shop-balance__text pm-title');
    shopBalanceRow.append(fishCanvas, balanceText);
    header.append(title, tagline, shopBalanceRow);

    const scroll = createEl('div', 'pm-dialog__scroll');

    shopGridEl = createEl('div', 'pm-shop-grid');
    scroll.append(shopGridEl);

    const freeSection = createEl('section', 'pm-shop-free');
    const freeTitle = createEl('h3', 'pm-dialog__section-title pm-shop-free__title');
    setText(freeTitle, 'Colores gratis');
    shopSwatchesWrap = createEl('div', 'pm-shop-free__swatches');
    shopColorHint = createEl('p', 'pm-shop-hint');
    setText(shopColorHint, 'El color de camisa se ve con la camisa normal');
    shopColorHint.hidden = wardrobe.look.top === 'plain';
    freeSection.append(freeTitle, shopSwatchesWrap, shopColorHint);
    scroll.append(freeSection);

    const footer = createEl('div', 'pm-dialog__footer');
    const closeBtn = createEl('button', 'pm-btn pm-btn--shop-close');
    closeBtn.type = 'button';
    setText(closeBtn, 'Cerrar');
    closeBtn.addEventListener('click', () => closeShopDialog());
    footer.append(closeBtn);

    dialog.append(header, scroll, footer);
    shopBackdrop.append(dialog);
    shopBackdrop.addEventListener('click', (e) => {
      if (e.target === shopBackdrop) closeShopDialog();
    });
    shopKeyHandler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeShopDialog();
    };
    window.addEventListener('keydown', shopKeyHandler);
    root.append(shopBackdrop);
    refreshShopDialog();
    closeBtn.focus();
  }

  function closeShopDialog(): void {
    if (shopKeyHandler) {
      window.removeEventListener('keydown', shopKeyHandler);
      shopKeyHandler = null;
    }
    shopBackdrop?.remove();
    shopBackdrop = null;
    shopGridEl = null;
    shopBalanceRow = null;
    shopSwatchesWrap = null;
    shopColorHint = null;
  }

  function updateBoatUi(boat: Boat): void {
    const pct = boat.goal > 0 ? Math.min(100, (boat.count / boat.goal) * 100) : 0;
    const meta = `${boat.count}/${boat.goal} · ${boat.parties} ${boat.parties === 1 ? 'fiesta' : 'fiestas'}`;
    if (boatProgressFill) boatProgressFill.style.width = `${pct}%`;
    if (boatMeta) setText(boatMeta, meta);
    if (tvBoatProgressFill) tvBoatProgressFill.style.width = `${pct}%`;
    if (tvBoatMeta) setText(tvBoatMeta, meta);
  }

  function formatOnline(count: number): string {
    if (count === 1) return '1 persona en la playa';
    return `${count} personas en la playa`;
  }

  function updateOnlineUi(count: number): void {
    const text = formatOnline(count);
    if (onlineEl) setText(onlineEl, text);
    if (tvOnlineEl) setText(tvOnlineEl, text);
    if (onlineHint) {
      if (count === 1 && !opts.tv) {
        onlineHint.hidden = false;
        setText(onlineHint, 'Eres el primero en llegar, invita a alguien con el QR');
      } else {
        onlineHint.hidden = true;
      }
    }
  }

  mountBase();
  buildEntry();
  buildHud();
  if (opts.tv) buildTv();

  const ui: UI = {
    askEntry(defaults) {
      entryLook = { ...defaults.look };

      if (opts.tv) {
        return Promise.resolve({
          name: defaults.name.slice(0, NAME_MAX) || 'Visitante',
          look: { ...defaults.look },
        });
      }

      if (nameInput) {
        nameInput.value = defaults.name.slice(0, NAME_MAX);
        const shirtRadio = entryPanel?.querySelector<HTMLInputElement>(
          `input[name="pm-shirt-entry"][value="${CSS.escape(entryLook.shirt)}"]`,
        );
        if (shirtRadio) shirtRadio.checked = true;
        showHair();
      }

      return new Promise<{ name: string; look: Look }>((resolve) => {
        document.documentElement.classList.add('pm-landing');
        entryResolve = resolve;
      });
    },

    setEntering(busy, error) {
      if (!submitBtn || !nameInput || !entryPanel) return;
      submitBtn.disabled = busy;
      nameInput.disabled = busy;
      for (const input of entryPanel.querySelectorAll('input')) {
        (input as HTMLInputElement).disabled = busy;
      }
      setText(submitBtn, busy ? 'Entrando…' : 'Entrar a la playa');
      if (entryErrorEl) setText(entryErrorEl, error ?? '');
    },

    showGame(h: UIHandlers) {
      handlers = h;
      document.documentElement.classList.remove('pm-landing');
      window.scrollTo(0, 0);
      entryPanel?.remove();
      entryPanel = null;

      if (opts.tv && tvPanel) {
        tvPanel.hidden = false;
        hud?.remove();
        hud = null;
      } else if (hud) {
        hud.hidden = false;
      }
    },

    setOnline(count) {
      updateOnlineUi(count);
    },

    setWardrobe(w) {
      if (opts.tv) return;
      wardrobe = {
        tunas: w.tunas,
        owned: [...w.owned],
        look: { ...w.look },
      };
      buyPending.clear();
      updateShopBtnLabel();
      if (shopBackdrop) refreshShopDialog();
    },

    setBoat(boat) {
      updateBoatUi(boat);
    },

    setLeaders(rows, selfId) {
      leadersSelfId = selfId;
      if (leadersList) renderLeaderRows(leadersList, rows, 5, selfId);
      if (tvLeadersList) renderLeaderRows(tvLeadersList, rows, 10, selfId);
    },

    setConnection(state) {
      if (state === 'ok') {
        connectionBar.hidden = true;
        return;
      }
      connectionBar.hidden = false;
      setText(
        connectionBar,
        state === 'error'
          ? 'No pudimos conectar con la playa, reintentando…'
          : 'Conectando con la playa…',
      );
    },

    toast: pushToast,

    askVote() {
      if (voteAsked) return;
      voteAsked = true;
      const card = createEl('div', 'pm-ask pm-paper');
      card.setAttribute('role', 'dialog');
      card.setAttribute('aria-label', 'Votar por Playa Manta');
      const words = createEl('p');
      setText(words, '¿Te está gustando Playa Manta? Tu voto nos ayuda a llegar a la final.');
      const vote = createEl('a', 'pm-btn pm-vote');
      vote.href = VOTE_URL;
      vote.target = '_blank';
      vote.rel = 'noopener';
      setText(vote, 'Votar');
      const later = createEl('button', 'pm-btn');
      later.type = 'button';
      setText(later, 'Seguir jugando');
      for (const button of [vote, later]) button.addEventListener('click', () => card.remove());
      card.append(words, vote, later);
      root.append(card);
    },

    partyBanner() {
      setText(partyEl, '¡Fiesta del puerto! Entre todos llenaron la lancha');
      partyEl.hidden = false;
      if (partyTimer) clearTimeout(partyTimer);
      partyTimer = setTimeout(() => {
        partyEl.hidden = true;
        partyTimer = null;
      }, 6000);
    },

    label(id, name, pos, self) {
      let entry = labelCache.get(id);
      if (!entry) {
        const rootLabel = createEl('div', 'pm-label');
        const nameEl = createEl('span', 'pm-label__name');
        const bubbleEl = createEl('div', 'pm-label__bubble');
        bubbleEl.hidden = true;
        rootLabel.append(bubbleEl, nameEl);
        labelsLayer.append(rootLabel);
        entry = { root: rootLabel, nameEl, bubbleEl, bubbleTimer: null };
        labelCache.set(id, entry);
      }
      if (self) entry.root.classList.add('pm-label--self');
      else entry.root.classList.remove('pm-label--self');

      if (!pos.visible) {
        entry.root.style.visibility = 'hidden';
        return;
      }
      entry.root.style.visibility = 'visible';
      setText(entry.nameEl, name);
      let x = Math.round(pos.x);
      let y = Math.round(pos.y);
      if (!entry.bubbleEl.hidden) {
        // Keep what people say inside the screen.
        const half = Math.max(entry.root.offsetWidth, entry.bubbleEl.offsetWidth) / 2 + 6;
        x = Math.round(Math.min(Math.max(x, half), window.innerWidth - half));
        // On phones the panels at the top take the whole width, so stay below them.
        const above = entry.root.offsetHeight - Math.min(0, entry.bubbleEl.offsetTop);
        y = Math.max(y, above + (window.innerWidth < 600 ? 118 : 8));
      }
      entry.root.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -100%)`;
    },

    bubble(id, text) {
      let entry = labelCache.get(id);
      if (!entry) return;
      setText(entry.bubbleEl, text);
      entry.bubbleEl.hidden = false;
      if (entry.bubbleTimer) clearTimeout(entry.bubbleTimer);
      entry.bubbleTimer = setTimeout(() => {
        entry.bubbleEl.hidden = true;
        entry.bubbleTimer = null;
      }, Math.max(5000, text.length * 75));
    },

    removeLabel(id) {
      const entry = labelCache.get(id);
      if (!entry) return;
      if (entry.bubbleTimer) clearTimeout(entry.bubbleTimer);
      entry.root.remove();
      labelCache.delete(id);
    },
  };

  return ui;
}