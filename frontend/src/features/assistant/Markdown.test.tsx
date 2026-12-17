import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Markdown } from './Markdown';

describe('Markdown do assistente', () => {
  it('formata negrito, listas e links http(s)', () => {
    render(<Markdown text={'**Pronto!**\n\n- um\n- dois\n\n[docs](https://example.com)'} />);
    expect(screen.getByText('Pronto!').tagName).toBe('STRONG');
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    const link = screen.getByRole('link', { name: 'docs' });
    expect(link).toHaveAttribute('href', 'https://example.com');
    expect(link).toHaveAttribute('rel', expect.stringContaining('noopener'));
  });

  it('não cria links perigosos nem interpreta HTML', () => {
    const { container } = render(
      <Markdown
        text={
          '[clique](javascript:alert(1)) <img src=x onerror=alert(1)> ![x](https://evil.test/a.png)'
        }
      />,
    );
    expect(screen.queryByRole('link', { name: 'clique' })).toBeNull();
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('script')).toBeNull();
    expect(container.textContent).toContain('<img src=x onerror=alert(1)>');
  });
});
