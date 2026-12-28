import { useState } from 'react';
import { useAppState } from '../data/store';
import { canUseShareMenu, cardSubject, closedCard, isHintPaused, saveNotNow, shareMenuStatus } from '../lib/shareMenu';

export interface ShareMenuOffer {
  /** They've made a key, but the Shortcut has never used it. */
  isUnfinished: boolean;
  /** Show the board's card. */
  showCard: boolean;
  /** Show the hint in the post sheet. */
  showHint: boolean;
  /** They said "Not now" since opening the app, so no other card takes its place. */
  declined: boolean;
  /** Closes the card for good and pauses the hint, whichever it was tapped on. */
  notNow: () => void;
}

/** Whether to offer the Shortcut, on the board and in the post sheet (docs/design/shortcut-card.md). */
export function useShareMenuOffer(): ShareMenuOffer {
  const { currentMemberId, postingKey } = useAppState();
  const [closed, setClosed] = useState(() => closedCard(currentMemberId));
  const [declined, setDeclined] = useState(false);

  const status = shareMenuStatus(postingKey);
  const subject = cardSubject(postingKey);
  const isOffered = canUseShareMenu() && (status === 'not-started' || status === 'unfinished');

  return {
    isUnfinished: status === 'unfinished',
    showCard: isOffered && closed !== subject,
    showHint: isOffered && !declined && !isHintPaused(currentMemberId),
    declined,
    notNow() {
      saveNotNow(currentMemberId, subject);
      setClosed(subject);
      setDeclined(true);
    },
  };
}
