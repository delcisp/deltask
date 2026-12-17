import { act, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ThemeProvider, useTheme } from './ThemeContext';

function Probe() {
  const { resolved, setPreference } = useTheme();
  return (
    <>
      <span>tema: {resolved}</span>
      <button onClick={() => setPreference('DARK')}>escuro</button>
    </>
  );
}

describe('ThemeProvider', () => {
  it('aplica a classe dark no documento e guarda a preferência', () => {
    render(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>,
    );
    expect(screen.getByText('tema: light')).toBeInTheDocument();
    act(() => screen.getByText('escuro').click());
    expect(document.documentElement).toHaveClass('dark');
    expect(localStorage.getItem('deltask.theme')).toBe('DARK');
  });
});
