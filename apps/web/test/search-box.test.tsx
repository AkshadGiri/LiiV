import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { SearchBox } from '../components/layout/search-box';

describe('SearchBox keyboard shortcut', () => {
  it.each([
    ['Control', { ctrlKey: true }],
    ['Command', { metaKey: true }],
  ])('focuses and selects the search input with %s+K', (_modifier, modifier) => {
    render(<SearchBox />);
    const input = screen.getByRole('searchbox', { name: 'Search activities' });
    input.focus();
    fireEvent.change(input, { target: { value: 'existing search' } });
    input.blur();

    fireEvent.keyDown(window, { key: 'k', ...modifier });

    expect(input).toHaveFocus();
    expect(input).toHaveProperty('selectionStart', 0);
    expect(input).toHaveProperty('selectionEnd', 'existing search'.length);
  });

  it('does not trigger while a dialog is open', () => {
    render(
      <>
        <SearchBox />
        <div role="dialog">
          <button type="button">Dialog action</button>
        </div>
      </>,
    );
    const dialogButton = screen.getByRole('button', { name: 'Dialog action' });
    dialogButton.focus();

    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });

    expect(dialogButton).toHaveFocus();
  });

  it('does not intercept an ordinary k keypress', () => {
    render(<SearchBox />);
    const input = screen.getByRole('searchbox', { name: 'Search activities' });

    fireEvent.keyDown(window, { key: 'k' });

    expect(input).not.toHaveFocus();
  });

  it('announces the shortcut to assistive technology', () => {
    render(<SearchBox />);

    expect(screen.getByRole('searchbox', { name: 'Search activities' })).toHaveAttribute(
      'aria-keyshortcuts',
      'Control+K Meta+K',
    );
  });
});
