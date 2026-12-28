import React from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { X } from 'lucide-react';

import { cn } from '@/lib/utils';
import type { RibbonCloth } from './bookCloth';

/**
 * Talea's dialog: a sheet of paper with a cloth head. Title and one line of
 * subtitle sit on the cloth, everything else on the paper. Focus trap, Escape
 * and a tap outside come from Radix.
 */
export const PaperSheet: React.FC<{
  open: boolean;
  onClose: () => void;
  cloth: RibbonCloth;
  title: string;
  subtitle?: React.ReactNode;
  wide?: boolean;
  /** Blocks every way out while something is being saved. */
  busy?: boolean;
  children: React.ReactNode;
}> = ({ open, onClose, cloth, title, subtitle, wide, busy, children }) => {
  const contentRef = React.useRef<HTMLDivElement>(null);
  return (
    <DialogPrimitive.Root open={open} onOpenChange={(next) => { if (!next && !busy) onClose(); }}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fin-scrim">
          <DialogPrimitive.Content
            ref={contentRef}
            className={cn('fin', wide && 'fin-wide')}
            data-cloth={cloth}
            aria-describedby={undefined}
            onOpenAutoFocus={(event) => { event.preventDefault(); contentRef.current?.focus({ preventScroll: true }); }}
          >
            <div className="fin-cloth">
              <DialogPrimitive.Close className="fin-close" aria-label="Schließen" data-talea-android-back disabled={busy}>
                <X className="h-5 w-5" aria-hidden />
              </DialogPrimitive.Close>
              <DialogPrimitive.Title className="fin-title pr-10">{title}</DialogPrimitive.Title>
              {subtitle ? <p className="mt-2 pr-8 text-[15.5px] leading-snug">{subtitle}</p> : null}
            </div>
            <div className="fin-body">{children}</div>
          </DialogPrimitive.Content>
        </DialogPrimitive.Overlay>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
};

/** A treasure on its round of coloured paper; it lands with a small bounce. */
export const TreasureRound: React.FC<{ imageUrl?: string | null; emoji: string; cloth: RibbonCloth; size?: 'md' | 'sm' }> = ({ imageUrl, emoji, cloth, size = 'md' }) => (
  <div className={cn('fin-treasure', size === 'sm' && 'fin-treasure-sm')} data-cloth={cloth}>
    {imageUrl ? <img src={imageUrl} alt="" /> : <span className={size === 'sm' ? 'text-5xl' : 'text-6xl'} aria-hidden>{emoji}</span>}
  </div>
);
