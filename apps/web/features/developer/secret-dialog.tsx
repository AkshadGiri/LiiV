'use client';

import type { NewApiKey } from '@liiv/shared';
import { Dialog } from 'radix-ui';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';
import { CopyButton } from './copy-button';

/** Shows a new secret. The server stores only its hash, so this cannot be opened again. */
export function SecretDialog({
  created,
  onClose,
  onTry,
}: {
  created: NewApiKey | null;
  onClose: () => void;
  onTry: () => void;
}) {
  return (
    <Dialog.Root open={created !== null} onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/50" />
        <Dialog.Content
          // A stray click must not lose the only copy.
          onInteractOutside={(event) => event.preventDefault()}
          className="fixed top-1/2 left-1/2 z-50 w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 space-y-4 rounded-lg border bg-surface p-5 shadow-xl"
        >
          <Dialog.Title className="text-base font-semibold">Save your API key</Dialog.Title>
          <Dialog.Description className="text-muted">
            This is the key for “{created?.name}”. Store it in a password manager or your app&apos;s
            secret settings.
          </Dialog.Description>
          <div className="flex items-center gap-3 rounded-md border bg-surface-muted p-3">
            <code className="min-w-0 flex-1 text-xs break-all" data-testid="api-key-secret">
              {created?.secret}
            </code>
            {created && <CopyButton text={created.secret} label="Copy API key" />}
          </div>
          <Notice tone="warning">
            LiiV shows this key only once. If you lose it, rotate the key to get a new one.
          </Notice>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={onTry}>
              Try it in the explorer
            </Button>
            <Button onClick={onClose}>I saved it</Button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
