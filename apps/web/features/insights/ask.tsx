'use client';

import { type Answer, askSchema, type InsightSettings } from '@liiv/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type FormEvent, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/field';
import { Notice } from '@/components/ui/notice';
import { LoadError } from '@/components/ui/panel';
import { Skeleton } from '@/components/ui/skeleton';
import { api, errorMessage } from '@/lib/api';
import { Sources, Writer } from './finding-list';
import { ANSWERS_KEY, SETTINGS_KEY, useAnswers, useInsightSettings } from './queries';

const EXAMPLES = [
  'How much did I sleep last week?',
  'Does my sleep relate to my focus time?',
  'Which day do I commit most?',
  'What changed this month?',
];

export function Ask() {
  const client = useQueryClient();
  const [question, setQuestion] = useState('');
  const [error, setError] = useState<string>();
  const ask = useMutation({
    mutationFn: (text: string) =>
      api<Answer>('/insights/questions', { method: 'POST', body: { question: text } }),
    onSuccess: async (answer) => {
      setQuestion('');
      // A first load still under way would otherwise replace the new answer with an older list.
      await client.cancelQueries({ queryKey: ANSWERS_KEY });
      client.setQueryData<Answer[]>(ANSWERS_KEY, (previous = []) => [answer, ...previous]);
      void client.invalidateQueries({ queryKey: ANSWERS_KEY });
    },
  });
  const send = (text: string) => {
    const result = askSchema.safeParse({ question: text });
    setError(result.success ? undefined : result.error.issues[0]?.message);
    if (result.success) ask.mutate(result.data.question);
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    send(question);
  };

  return (
    <div className="max-w-3xl space-y-6">
      <form noValidate onSubmit={submit} className="space-y-3">
        <TextField
          label="Ask about your records"
          value={question}
          maxLength={300}
          autoComplete="off"
          onChange={(event) => setQuestion(event.target.value)}
          error={error}
        />
        <div className="flex flex-wrap items-center gap-2">
          <Button type="submit" pending={ask.isPending}>
            Ask
          </Button>
          {EXAMPLES.map((example) => (
            <Button
              key={example}
              variant="ghost"
              size="sm"
              disabled={ask.isPending}
              onClick={() => send(example)}
            >
              {example}
            </Button>
          ))}
        </div>
      </form>
      {ask.isError && <Notice tone="danger">{errorMessage(ask.error)}</Notice>}
      <ModelSetting />
      <History />
    </div>
  );
}

function ModelSetting() {
  const client = useQueryClient();
  const settings = useInsightSettings();
  const save = useMutation({
    mutationFn: (useModel: boolean) =>
      api<InsightSettings>('/insights/settings', { method: 'PATCH', body: { useModel } }),
    onSuccess: (data) => client.setQueryData(SETTINGS_KEY, data),
    onError: (error) => toast.error(errorMessage(error)),
  });
  if (!settings.data) return null;
  const { model, useModel } = settings.data;
  if (!model) {
    return (
      <p className="text-xs text-muted">
        Answers follow fixed rules, so they cover totals, changes, weekdays and links between two
        habits. No AI is used and nothing leaves LiiV.
      </p>
    );
  }
  return (
    <label className="flex items-start gap-2.5 rounded-lg border bg-surface p-4">
      <input
        type="checkbox"
        className="mt-0.5 size-4 accent-accent"
        checked={save.isPending ? save.variables : useModel}
        disabled={save.isPending}
        onChange={(event) => save.mutate(event.target.checked)}
      />
      <span>
        Let the local model {model} word answers and weekly reports
        <span className="mt-0.5 block text-xs text-muted">
          It receives your question and results that LiiV calculated, not your full records. Answers
          with numbers that are not in those results are discarded.
        </span>
      </span>
    </label>
  );
}

function History() {
  const client = useQueryClient();
  const answers = useAnswers();
  const [confirming, setConfirming] = useState(false);
  const clear = useMutation({
    mutationFn: () => api('/insights/questions', { method: 'DELETE' }),
    onSuccess: () => {
      setConfirming(false);
      client.setQueryData<Answer[]>(ANSWERS_KEY, []);
    },
    onError: (error) => toast.error(errorMessage(error)),
  });
  if (answers.isPending) return <Skeleton className="h-32" />;
  if (answers.isError) {
    return (
      <LoadError message={errorMessage(answers.error)} onRetry={() => void answers.refetch()} />
    );
  }
  if (answers.data.length === 0) return null;
  return (
    <section aria-label="Answers" className="space-y-4">
      <ul className="space-y-4" aria-live="polite">
        {answers.data.map((answer) => (
          <li key={answer.id} className="rounded-lg border bg-surface p-4">
            <h2 className="font-medium break-words">{answer.question}</h2>
            <p className="mt-2 mb-3 break-words whitespace-pre-line">{answer.answer}</p>
            <Sources range={answer.range} sources={answer.sources} />
            <Writer {...answer} />
          </li>
        ))}
      </ul>
      {confirming ? (
        <div className="flex flex-wrap items-center gap-2">
          <p className="mr-2">Delete all your questions and answers?</p>
          <Button
            variant="danger"
            size="sm"
            pending={clear.isPending}
            onClick={() => clear.mutate()}
          >
            Delete all
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setConfirming(false)}>
            Cancel
          </Button>
        </div>
      ) : (
        <Button variant="ghost" size="sm" onClick={() => setConfirming(true)}>
          Clear history
        </Button>
      )}
    </section>
  );
}
