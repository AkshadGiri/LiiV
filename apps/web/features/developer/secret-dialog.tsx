'use client';

import { Dialog } from 'radix-ui';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';
import { CopyButton } from './copy-button';

/** Shows a new secret. The server never sends it again, so this cannot be opened twice. */
export function SecretDialog({
  secret,
  title,
  description,
  warning,
  copyLabel,
  action,
  onClose,
}: {
  secret: string | null;
  title: string;
  description: string;
  warning: string;
  copyLabel: string;
  action?: ReactNode;
  onClose: () => void;
}) {
  return (
    <Dialog.Root open={secret !== null} onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/60 data-[state=open]:animate-fade" />
        <Dialog.Content
          // A stray click must not lose the only copy.
          onInteractOutside={(event) => event.preventDefault()}
          className="fixed top-1/2 left-1/2 z-50 w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 space-y-4 rounded-lg border bg-surface p-5 shadow-popover data-[state=open]:animate-pop sm:p-6"
        >
          <Dialog.Title className="text-base font-semibold">{title}</Dialog.Title>
          <Dialog.Description className="text-muted">{description}</Dialog.Description>
          <div className="flex items-center gap-3 rounded-md border bg-surface-muted p-3">
            <code className="min-w-0 flex-1 text-xs break-all" data-testid="new-secret">
              {secret}
            </code>
            {secret && <CopyButton text={secret} label={copyLabel} />}
          </div>
          <Notice tone="warning">{warning}</Notice>
          <div className="flex justify-end gap-2">
            {action}
            <Button onClick={onClose}>I saved it</Button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
